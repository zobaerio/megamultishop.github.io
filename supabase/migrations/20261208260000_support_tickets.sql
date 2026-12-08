-- Reseller programme phase 10: notifications deepening + support tickets.
--
-- NOTIFICATIONS — what already existed before this phase:
--   * public.notifications (id, user_id, title, message, type, link,
--     is_read, created_at) with own-row RLS — created in migration
--     20260812080006. This phase REUSES it; no parallel table.
--   * Producers: review_reseller_application (phase 2 — approval /
--     rejection / suspension / deactivation already notify, type
--     'reseller', verified in 20261208180000) and notify_review_request
--     (review ask on delivery, type 'order').
--   * Consumer: DashboardNotifications (customer dashboard — list,
--     unread highlighting, mark-all-read). This phase also mounts it
--     in the reseller dashboard.
--
-- WHAT THIS MIGRATION ADDS
--   1. review_withdrawal (phase 8) replaced with a version whose ONLY
--      change is an exception-wrapped notifications insert in each of
--      the approve / reject / paid branches — the money logic is
--      byte-identical to 20261208240000 (the function body below was
--      generated from that file, with the three inserts added). A
--      notification failure can therefore never block a withdrawal
--      decision.
--   2. wallet_handle_order_status (phase 7) replaced the same way:
--      one exception-wrapped notification after an actual profit_credit
--      insert and one after an actual profit_reversal insert. Zero-profit
--      orders still leave no ledger row and now also no notification.
--   3. public.support_tickets — ONE table for every user (customers and
--      resellers); reseller tickets are simply category = 'reseller'.
--      Threading decision: NO ticket_messages table. Spec section 17
--      asks for category + description + statuses + admin replies; it
--      never demands a threaded conversation, so the conservative
--      single admin_reply field (plus replied_at) is enough. If real
--      back-and-forth is ever needed, a messages table can be added
--      later without changing this table.
--      Statuses: open -> answered (admin replied) -> closed.
--   4. A trigger on support_tickets that notifies the ticket owner
--      when an admin reply lands (type 'support'; link points at the
--      reseller dashboard for reseller tickets, the customer dashboard
--      support section otherwise) — again exception-wrapped.
--
-- RLS on support_tickets: users SELECT/INSERT only their own rows
-- (no user UPDATE — customers cannot edit or reopen a ticket; status
-- changes are admin actions). Admins (has_role 'admin', the same check
-- the phase 2/5/7/8 policies use) can SELECT/UPDATE/DELETE all rows.

-- ---------------------------------------------------------------------
-- 1. Support tickets
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.support_tickets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  category TEXT NOT NULL DEFAULT 'general'
    CHECK (category IN ('general', 'order', 'payment', 'product', 'reseller', 'other')),
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'answered', 'closed')),
  admin_reply TEXT,
  replied_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS support_tickets_user_idx
  ON public.support_tickets (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS support_tickets_status_idx
  ON public.support_tickets (status, created_at DESC);

ALTER TABLE public.support_tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own tickets" ON public.support_tickets;
CREATE POLICY "Users can view own tickets" ON public.support_tickets
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can create own tickets" ON public.support_tickets;
CREATE POLICY "Users can create own tickets" ON public.support_tickets
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can view all tickets" ON public.support_tickets;
CREATE POLICY "Admins can view all tickets" ON public.support_tickets
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins can update tickets" ON public.support_tickets;
CREATE POLICY "Admins can update tickets" ON public.support_tickets
  FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "Admins can delete tickets" ON public.support_tickets;
CREATE POLICY "Admins can delete tickets" ON public.support_tickets
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

DROP TRIGGER IF EXISTS update_support_tickets_updated_at ON public.support_tickets;
CREATE TRIGGER update_support_tickets_updated_at
  BEFORE UPDATE ON public.support_tickets
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Notify the owner when an admin reply is saved (reply text actually
-- changed and the ticket is not closed). Exception-wrapped like every
-- other notification producer.
CREATE OR REPLACE FUNCTION public.notify_support_ticket_reply()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.admin_reply IS NOT NULL
     AND btrim(NEW.admin_reply) <> ''
     AND NEW.admin_reply IS DISTINCT FROM OLD.admin_reply
     AND NEW.status <> 'closed' THEN
    BEGIN
      INSERT INTO public.notifications (user_id, title, message, type, link)
      VALUES (
        NEW.user_id,
        '💬 আপনার সাপোর্ট টিকিটের উত্তর এসেছে',
        'বিষয়: ' || NEW.subject,
        'support',
        CASE WHEN NEW.category = 'reseller' THEN '/reseller' ELSE '/dashboard/support' END
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_notify_support_ticket_reply ON public.support_tickets;
CREATE TRIGGER trg_notify_support_ticket_reply
AFTER UPDATE OF admin_reply ON public.support_tickets
FOR EACH ROW EXECUTE FUNCTION public.notify_support_ticket_reply();

-- ---------------------------------------------------------------------
-- 2. review_withdrawal — phase 8 body + notification inserts
--    (see header note 1; money logic unchanged)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.review_withdrawal(
  p_withdrawal_id UUID,
  p_action TEXT,
  p_reason TEXT DEFAULT NULL,
  p_transaction_id TEXT DEFAULT NULL
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_w public.reseller_withdrawals%ROWTYPE;
  v_balance NUMERIC;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'admin only';
  END IF;

  SELECT * INTO v_w FROM public.reseller_withdrawals WHERE id = p_withdrawal_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'withdrawal not found';
  END IF;

  IF p_action = 'approve' THEN
    IF v_w.status <> 'pending' THEN
      RAISE EXCEPTION 'শুধুমাত্র pending উত্তোলন অনুমোদন করা যায় (বর্তমান অবস্থা: %)', v_w.status;
    END IF;
    -- No ledger movement: the request-time hold already reserves it.
    UPDATE public.reseller_withdrawals
    SET status = 'approved'
    WHERE id = v_w.id;

    -- Phase 10: notify the reseller. Exception-wrapped so a notification
    -- failure can never block the withdrawal decision.
    BEGIN
      INSERT INTO public.notifications (user_id, title, message, type, link)
      VALUES (
        v_w.reseller_id,
        '✅ উত্তোলনের আবেদন অনুমোদিত হয়েছে',
        'আপনার ৳' || v_w.amount || ' উত্তোলনের আবেদনটি অনুমোদিত হয়েছে। টাকা পাঠানো হলে আবার জানানো হবে।',
        'wallet',
        '/reseller'
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
    RETURN 'approved';

  ELSIF p_action = 'reject' THEN
    IF v_w.status NOT IN ('pending', 'approved') THEN
      RAISE EXCEPTION 'এই উত্তোলন আর বাতিল করা যায় না (বর্তমান অবস্থা: %)', v_w.status;
    END IF;
    IF p_reason IS NULL OR length(trim(p_reason)) = 0 THEN
      RAISE EXCEPTION 'বাতিলের কারণ আবশ্যক';
    END IF;
    UPDATE public.reseller_withdrawals
    SET status = 'rejected',
        rejection_reason = trim(p_reason),
        processed_at = now()
    WHERE id = v_w.id;

    -- Return the hold in full — exactly once (status guard above makes
    -- a second reject impossible; the NOT EXISTS is belt-and-braces).
    IF v_w.has_ledger_hold AND NOT EXISTS (
      SELECT 1 FROM public.reseller_wallet_transactions
      WHERE reference_type = 'withdrawal' AND reference_id = v_w.id
        AND type = 'withdrawal_release'
    ) THEN
      SELECT COALESCE(SUM(amount), 0) INTO v_balance
      FROM public.reseller_wallet_transactions
      WHERE reseller_id = v_w.reseller_id;
      INSERT INTO public.reseller_wallet_transactions
        (reseller_id, type, amount, balance_after, reference_type, reference_id, note, created_by)
      VALUES
        (v_w.reseller_id, 'withdrawal_release', v_w.amount, v_balance + v_w.amount,
         'withdrawal', v_w.id,
         'উত্তোলন বাতিল — হোল্ড ফেরত। কারণ: ' || trim(p_reason),
         auth.uid());
    END IF;
    -- Phase 10: notify the reseller (exception-wrapped, see approve).
    BEGIN
      INSERT INTO public.notifications (user_id, title, message, type, link)
      VALUES (
        v_w.reseller_id,
        '❌ উত্তোলনের আবেদন বাতিল হয়েছে',
        'আপনার ৳' || v_w.amount || ' উত্তোলনের আবেদনটি বাতিল হয়েছে। কারণ: ' || trim(p_reason),
        'wallet',
        '/reseller'
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
    RETURN 'rejected';

  ELSIF p_action = 'paid' THEN
    IF v_w.status <> 'approved' THEN
      RAISE EXCEPTION 'শুধুমাত্র approved উত্তোলন paid করা যায় (বর্তমান অবস্থা: %)', v_w.status;
    END IF;
    IF p_transaction_id IS NULL OR length(trim(p_transaction_id)) = 0 THEN
      RAISE EXCEPTION 'TrxID আবশ্যক — টাকা পাঠানোর পর ট্রান্সাকশন আইডি দিন';
    END IF;
    UPDATE public.reseller_withdrawals
    SET status = 'paid',
        transaction_id = trim(p_transaction_id),
        processed_at = now()
    WHERE id = v_w.id;

    -- Amount-0 audit marker: the hold already deducted the gross
    -- amount, so paying out must not deduct again. The ledger still
    -- tells the whole story, and the fee (gross − net) simply stays
    -- with the shop — it is never released back to the reseller.
    IF v_w.has_ledger_hold AND NOT EXISTS (
      SELECT 1 FROM public.reseller_wallet_transactions
      WHERE reference_type = 'withdrawal' AND reference_id = v_w.id
        AND type = 'withdrawal_paid'
    ) THEN
      SELECT COALESCE(SUM(amount), 0) INTO v_balance
      FROM public.reseller_wallet_transactions
      WHERE reseller_id = v_w.reseller_id;
      INSERT INTO public.reseller_wallet_transactions
        (reseller_id, type, amount, balance_after, reference_type, reference_id, note, created_by)
      VALUES
        (v_w.reseller_id, 'withdrawal_paid', 0, v_balance,
         'withdrawal', v_w.id,
         'উত্তোলন পরিশোধিত — প্রাপ্য ৳' || v_w.net_amount ||
           CASE WHEN v_w.fee_amount > 0 THEN ' (ফি ৳' || v_w.fee_amount || ')' ELSE '' END ||
           ' • TrxID: ' || trim(p_transaction_id),
         auth.uid());
    END IF;
    -- Phase 10: notify the reseller (exception-wrapped, see approve).
    BEGIN
      INSERT INTO public.notifications (user_id, title, message, type, link)
      VALUES (
        v_w.reseller_id,
        '💰 উত্তোলন পরিশোধ করা হয়েছে',
        'আপনার উত্তোলনের প্রাপ্য ৳' || v_w.net_amount || ' পাঠানো হয়েছে। TrxID: ' || trim(p_transaction_id),
        'wallet',
        '/reseller'
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
    RETURN 'paid';
  END IF;

  RAISE EXCEPTION 'unknown action: %', p_action;
END;
$$;

-- ---------------------------------------------------------------------
-- 3. wallet_handle_order_status — phase 7 body + notification inserts
--    (see header note 2; ledger logic unchanged)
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

      -- Phase 10: tell the reseller their profit landed. Exception-wrapped:
      -- a notification failure must never block fulfilment or the ledger.
      BEGIN
        INSERT INTO public.notifications (user_id, title, message, type, link)
        VALUES (
          NEW.reseller_id,
          '💰 ওয়ালেটে লাভ জমা হয়েছে',
          'অর্ডার ডেলিভারি সম্পন্ন — আপনার ওয়ালেটে ৳' || v_profit || ' লাভ জমা হয়েছে।' ||
            CASE WHEN NEW.tracking_id IS NOT NULL
                 THEN ' (ট্র্যাকিং: ' || NEW.tracking_id || ')' ELSE '' END,
          'wallet',
          '/reseller'
        );
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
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

    -- Phase 10: tell the reseller the profit was taken back (same
    -- exception-wrapped rule as the credit notification above).
    BEGIN
      INSERT INTO public.notifications (user_id, title, message, type, link)
      VALUES (
        NEW.reseller_id,
        '↩️ ওয়ালেট থেকে লাভ ফেরত নেওয়া হয়েছে',
        'অর্ডার ' || NEW.order_status || ' হওয়ায় ৳' || v_net || ' লাভ ওয়ালেট থেকে ফেরত নেওয়া হয়েছে।' ||
          CASE WHEN NEW.tracking_id IS NOT NULL
               THEN ' (ট্র্যাকিং: ' || NEW.tracking_id || ')' ELSE '' END,
        'wallet',
        '/reseller'
      );
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_wallet_on_order_status ON public.orders;
CREATE TRIGGER trg_wallet_on_order_status
AFTER UPDATE OF order_status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.wallet_handle_order_status();
