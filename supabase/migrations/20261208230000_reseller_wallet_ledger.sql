-- Reseller programme phase 7: wallet ledger.
--
-- One immutable, append-only ledger per reseller becomes the source of
-- truth for reseller-order profit money. Every entry is a signed amount
-- plus the running balance after it (balance_after), so the full money
-- trail can be audited row by row and the current balance is both
-- SUM(amount) and the latest row's balance_after — they must always
-- agree.
--
-- BACKFILL DECISION (deliberate): the ledger starts EMPTY for every
-- existing reseller. Historical earnings live in reseller_commissions /
-- reseller_credits and payouts in reseller_withdrawals; those tables are
-- NOT copied into the ledger and are NOT deleted. Money is never moved
-- between systems silently. The dashboard adds the ledger balance on top
-- of the legacy available balance, so at go-live nothing changes
-- numerically (ledger = 0) and every taka credited from then on flows
-- through the ledger. If the owner later wants legacy money folded in,
-- that is a separate, explicitly approved backfill of admin_credit rows.
--
-- Writers: rows are created ONLY by SECURITY DEFINER triggers/functions
-- (this phase: the order-status trigger below). Admin credits/debits and
-- the withdrawal hold/release/paid entries arrive with the admin centre
-- (phase 11) and the withdrawal flow rework (phase 8) as SECURITY
-- DEFINER functions of their own. There are deliberately NO insert /
-- update / delete policies for resellers, and an immutability trigger
-- rejects UPDATE/DELETE outright — corrections happen as reversal rows,
-- never by editing history.

CREATE TABLE IF NOT EXISTS public.reseller_wallet_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reseller_id UUID NOT NULL,
  type TEXT NOT NULL CHECK (type IN (
    'profit_credit',      -- reseller-order profit, order delivered/completed (+)
    'profit_reversal',    -- that profit taken back: order cancelled/returned/refunded (-)
    'admin_credit',       -- manual credit by admin (+)
    'admin_debit',        -- manual debit/adjustment by admin (-)
    'withdrawal_hold',    -- withdrawal requested: funds held (-)
    'withdrawal_release', -- withdrawal rejected/cancelled: hold released (+)
    'withdrawal_paid'     -- withdrawal paid out (informational; hold already deducted)
  )),
  amount NUMERIC NOT NULL,        -- signed: credits positive, debits negative
  balance_after NUMERIC NOT NULL, -- reseller's running balance right after this row
  reference_type TEXT CHECK (reference_type IN ('order', 'withdrawal', 'admin')),
  reference_id UUID,              -- orders.id / reseller_withdrawals.id / NULL for admin rows
  note TEXT,
  created_by UUID,                -- admin who caused the row; NULL for system triggers
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS reseller_wallet_txns_reseller_idx
  ON public.reseller_wallet_transactions (reseller_id, created_at DESC);

-- The credit/reversal guards look rows up by the order they belong to.
CREATE INDEX IF NOT EXISTS reseller_wallet_txns_order_ref_idx
  ON public.reseller_wallet_transactions (reference_id)
  WHERE reference_type = 'order';

ALTER TABLE public.reseller_wallet_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Resellers can view own wallet transactions" ON public.reseller_wallet_transactions;
CREATE POLICY "Resellers can view own wallet transactions" ON public.reseller_wallet_transactions
  FOR SELECT USING (auth.uid() = reseller_id);

DROP POLICY IF EXISTS "Admins can view all wallet transactions" ON public.reseller_wallet_transactions;
CREATE POLICY "Admins can view all wallet transactions" ON public.reseller_wallet_transactions
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

-- Append-only enforcement: even a caller who somehow gains table write
-- privileges cannot rewrite history. Reversals are new rows, not edits.
CREATE OR REPLACE FUNCTION public.block_wallet_ledger_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'reseller_wallet_transactions is append-only; post a reversal row instead';
END;
$$;

DROP TRIGGER IF EXISTS trg_wallet_ledger_no_update ON public.reseller_wallet_transactions;
CREATE TRIGGER trg_wallet_ledger_no_update
BEFORE UPDATE ON public.reseller_wallet_transactions
FOR EACH ROW EXECUTE FUNCTION public.block_wallet_ledger_mutation();

DROP TRIGGER IF EXISTS trg_wallet_ledger_no_delete ON public.reseller_wallet_transactions;
CREATE TRIGGER trg_wallet_ledger_no_delete
BEFORE DELETE ON public.reseller_wallet_transactions
FOR EACH ROW EXECUTE FUNCTION public.block_wallet_ledger_mutation();

-- Current balance per reseller = SUM(amount). security_invoker so the
-- view honours the table's RLS (a plain view would bypass it and leak
-- every reseller's balance to anyone able to select the view).
CREATE OR REPLACE VIEW public.reseller_wallet_balances
WITH (security_invoker = true) AS
SELECT
  reseller_id,
  COALESCE(SUM(amount), 0) AS balance,
  COUNT(*) AS transaction_count,
  MAX(created_at) AS last_transaction_at
FROM public.reseller_wallet_transactions
GROUP BY reseller_id;

-- ---------------------------------------------------------------------
-- Profit credit / reversal, driven by order status.
--
-- Credit rule: when a reseller order (orders.reseller_id NOT NULL) first
-- reaches delivered/completed, post ONE profit_credit whose amount is
-- SUM(order_items.reseller_profit) for the order (phase 6). Profit is
-- therefore withdrawable only after delivery — never at placement.
--
-- Reversal rule: if an order that has an unreversed profit_credit later
-- becomes cancelled/returned/refunded, post a profit_reversal of the
-- exact credited amount (negative). "Refunded" as a payment-only state
-- is not in this list: order_status refunded means the sale was undone.
--
-- Double-credit guard: the ledger itself is the guard, via the order's
-- NET outstanding credit (credits minus reversals for that order). A
-- credit is posted only when the net is 0 — so delivered -> completed
-- never double-credits, and if a credited order is reversed and an
-- admin later re-delivers it, it is credited exactly once more. A
-- reversal is posted only when the net is positive, for exactly that
-- net amount, so repeated status writes cannot double-reverse.
--
-- balance_after is computed inside the trigger as the reseller's ledger
-- SUM plus the new amount. Two fulfilment updates for the same reseller
-- landing in the same instant could interleave; at this shop's volume
-- that is acceptable, and SUM(amount) via the view above stays correct
-- regardless — balance_after is a convenience snapshot, SUM is truth.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.wallet_handle_order_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_profit NUMERIC;
  v_net NUMERIC;
  v_balance NUMERIC;
BEGIN
  IF NEW.reseller_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Net outstanding credited profit for this order (credits are positive,
  -- reversals negative). 0 = nothing credited right now.
  SELECT COALESCE(SUM(amount), 0) INTO v_net
  FROM public.reseller_wallet_transactions
  WHERE reference_type = 'order'
    AND reference_id = NEW.id
    AND type IN ('profit_credit', 'profit_reversal');

  -- Credit on first arrival at delivered/completed.
  IF NEW.order_status IN ('delivered', 'completed')
     AND COALESCE(OLD.order_status, '') NOT IN ('delivered', 'completed')
     AND v_net = 0 THEN
    SELECT COALESCE(SUM(reseller_profit), 0) INTO v_profit
    FROM public.order_items
    WHERE order_id = NEW.id;

    -- Zero-profit orders leave no ledger noise (and nothing to reverse).
    IF v_profit <> 0 THEN
      SELECT COALESCE(SUM(amount), 0) INTO v_balance
      FROM public.reseller_wallet_transactions
      WHERE reseller_id = NEW.reseller_id;

      INSERT INTO public.reseller_wallet_transactions
        (reseller_id, type, amount, balance_after, reference_type, reference_id, note)
      VALUES (
        NEW.reseller_id,
        'profit_credit',
        v_profit,
        v_balance + v_profit,
        'order',
        NEW.id,
        'অর্ডারের লাভ — ডেলিভারি সম্পন্ন' ||
          CASE WHEN NEW.tracking_id IS NOT NULL
               THEN ' (ট্র্যাকিং: ' || NEW.tracking_id || ')' ELSE '' END
      );
    END IF;
  END IF;

  -- Reversal when a credited order is undone.
  IF NEW.order_status IN ('cancelled', 'returned', 'refunded')
     AND v_net > 0 THEN
    SELECT COALESCE(SUM(amount), 0) INTO v_balance
    FROM public.reseller_wallet_transactions
    WHERE reseller_id = NEW.reseller_id;

    INSERT INTO public.reseller_wallet_transactions
      (reseller_id, type, amount, balance_after, reference_type, reference_id, note)
    VALUES (
      NEW.reseller_id,
      'profit_reversal',
      -v_net,
      v_balance - v_net,
      'order',
      NEW.id,
      'অর্ডারের লাভ ফেরত — অর্ডার ' || NEW.order_status ||
        CASE WHEN NEW.tracking_id IS NOT NULL
             THEN ' (ট্র্যাকিং: ' || NEW.tracking_id || ')' ELSE '' END
    );
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_wallet_on_order_status ON public.orders;
CREATE TRIGGER trg_wallet_on_order_status
AFTER UPDATE OF order_status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.wallet_handle_order_status();
