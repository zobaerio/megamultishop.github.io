-- =====================================================================
-- Step 16 — Enterprise / P2: gift cards, wholesale price tiers,
-- reminder subscriptions, POS order source, display-currency config.
--
-- Money safety (the P13 / step-11 rule): every taka value that reaches
-- an order is (re)computed server-side. Gift-card redemption is
-- clamped by a BEFORE INSERT trigger on orders and posted by AFTER
-- triggers — a client can request an amount, never decide it. The
-- gift-card ledger is append-only; balances change only through the
-- SECURITY DEFINER functions/triggers in this file.
--
-- Gift cards are MANUAL-payment instruments: a purchased card stays
-- 'pending_payment' with balance 0 until an admin verifies the
-- bKash/Nagad/bank payment and activates it. Nothing auto-activates.
--
-- Subscriptions are REMINDER-ONLY by design: this shop has no card on
-- file (COD/manual payments), so a subscription never charges or
-- orders anything — it stores a preference and produces an in-app
-- notification on the due date. The UI says exactly that.
--
-- Multi-currency is DISPLAY-ONLY: rates are admin-entered site_settings
-- (fx_*_bdt), never fetched; checkout always bills in BDT.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Gift cards
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.gift_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  buyer_user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  recipient_name TEXT,
  recipient_phone TEXT,
  message TEXT,
  initial_value NUMERIC NOT NULL CHECK (initial_value > 0),
  balance NUMERIC NOT NULL DEFAULT 0 CHECK (balance >= 0),
  status TEXT NOT NULL DEFAULT 'pending_payment'
    CHECK (status IN ('pending_payment', 'active', 'deactivated')),
  payment_method TEXT,
  payment_txn_id TEXT,
  payment_sender_number TEXT,
  activated_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS gift_cards_buyer_idx
  ON public.gift_cards (buyer_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS gift_cards_status_idx
  ON public.gift_cards (status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.gift_card_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  gift_card_id UUID NOT NULL REFERENCES public.gift_cards(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('issue', 'redeem', 'refund')),
  amount NUMERIC NOT NULL,
  balance_after NUMERIC NOT NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  created_by UUID,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS gift_card_tx_card_idx
  ON public.gift_card_transactions (gift_card_id, created_at DESC);
CREATE INDEX IF NOT EXISTS gift_card_tx_order_idx
  ON public.gift_card_transactions (order_id)
  WHERE order_id IS NOT NULL;

ALTER TABLE public.gift_cards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gift_card_transactions ENABLE ROW LEVEL SECURITY;

-- Buyers can see the cards they bought; admins see everything. There
-- are deliberately NO user insert/update/delete policies: all writes
-- go through the SECURITY DEFINER functions and order triggers below.
DROP POLICY IF EXISTS gift_cards_buyer_select ON public.gift_cards;
CREATE POLICY gift_cards_buyer_select ON public.gift_cards
  FOR SELECT USING (auth.uid() = buyer_user_id);

DROP POLICY IF EXISTS gift_cards_admin_all ON public.gift_cards;
CREATE POLICY gift_cards_admin_all ON public.gift_cards
  FOR ALL USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS gift_card_tx_buyer_select ON public.gift_card_transactions;
CREATE POLICY gift_card_tx_buyer_select ON public.gift_card_transactions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.gift_cards gc
      WHERE gc.id = gift_card_id AND gc.buyer_user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS gift_card_tx_admin_select ON public.gift_card_transactions;
CREATE POLICY gift_card_tx_admin_select ON public.gift_card_transactions
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

-- Append-only ledger (same shape as the loyalty ledger, step 11).
CREATE OR REPLACE FUNCTION public.block_gift_card_ledger_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'gift_card_transactions is append-only';
END;
$$;

DROP TRIGGER IF EXISTS trg_gift_card_tx_no_update ON public.gift_card_transactions;
CREATE TRIGGER trg_gift_card_tx_no_update
BEFORE UPDATE ON public.gift_card_transactions
FOR EACH ROW EXECUTE FUNCTION public.block_gift_card_ledger_mutation();

DROP TRIGGER IF EXISTS trg_gift_card_tx_no_delete ON public.gift_card_transactions;
CREATE TRIGGER trg_gift_card_tx_no_delete
BEFORE DELETE ON public.gift_card_transactions
FOR EACH ROW EXECUTE FUNCTION public.block_gift_card_ledger_mutation();

DROP TRIGGER IF EXISTS trg_gift_cards_updated_at ON public.gift_cards;
CREATE TRIGGER trg_gift_cards_updated_at
BEFORE UPDATE ON public.gift_cards
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- ---------------------------------------------------------------------
-- 2. Config (admin-editable; seeded only when absent)
-- ---------------------------------------------------------------------
INSERT INTO public.site_settings (key, value) VALUES
  ('gift_card_min_amount', '100'),
  ('gift_card_max_amount', '50000'),
  ('gift_card_validity_days', '365')
ON CONFLICT (key) DO NOTHING;
-- fx_usd_bdt / fx_eur_bdt / fx_inr_bdt are intentionally NOT seeded:
-- an absent/empty rate means "currency not offered". The admin enters
-- real rates in Admin → Enterprise before any conversion is shown.

-- ---------------------------------------------------------------------
-- 3. Helpers + RPCs
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.gift_card_setting_num(p_key TEXT, p_default NUMERIC)
RETURNS NUMERIC
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v NUMERIC;
BEGIN
  SELECT NULLIF(value, '')::NUMERIC INTO v
  FROM public.site_settings WHERE key = p_key;
  RETURN COALESCE(v, p_default);
EXCEPTION WHEN OTHERS THEN
  RETURN p_default;
END;
$$;

-- Unambiguous alphabet (no 0/O/1/I/L) for human-typed codes.
CREATE OR REPLACE FUNCTION public.generate_gift_card_code()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_alphabet TEXT := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_code TEXT;
  i INTEGER;
BEGIN
  LOOP
    v_code := 'MMS-';
    FOR i IN 1..12 LOOP
      v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::INTEGER, 1);
      IF i IN (4, 8) THEN v_code := v_code || '-'; END IF;
    END LOOP;
    EXIT WHEN NOT EXISTS (SELECT 1 FROM public.gift_cards WHERE code = v_code);
  END LOOP;
  RETURN v_code;
END;
$$;

-- A logged-in customer buys a card. Payment is manual (bKash / Nagad /
-- bank send-money), so the card is created as pending_payment with a
-- zero balance; an admin activates it after verifying the payment —
-- the exact discipline the shop already uses for prepaid orders.
CREATE OR REPLACE FUNCTION public.purchase_gift_card(
  p_amount NUMERIC,
  p_recipient_name TEXT,
  p_recipient_phone TEXT,
  p_message TEXT,
  p_payment_method TEXT,
  p_txn_id TEXT,
  p_sender_number TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_min NUMERIC := public.gift_card_setting_num('gift_card_min_amount', 100);
  v_max NUMERIC := public.gift_card_setting_num('gift_card_max_amount', 50000);
  v_code TEXT;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'login_required';
  END IF;
  IF p_amount IS NULL OR p_amount < v_min OR p_amount > v_max THEN
    RAISE EXCEPTION 'amount_out_of_range:%:%', v_min::INTEGER, v_max::INTEGER;
  END IF;
  IF p_payment_method NOT IN ('bkash', 'nagad', 'bank') THEN
    RAISE EXCEPTION 'payment_method_required';
  END IF;
  IF COALESCE(length(trim(p_txn_id)), 0) < 6 THEN
    RAISE EXCEPTION 'txn_required';
  END IF;
  IF p_payment_method IN ('bkash', 'nagad')
     AND COALESCE(p_sender_number, '') !~ '^01[0-9]{9}$' THEN
    RAISE EXCEPTION 'sender_required';
  END IF;

  v_code := public.generate_gift_card_code();
  INSERT INTO public.gift_cards (
    code, buyer_user_id, recipient_name, recipient_phone, message,
    initial_value, balance, status,
    payment_method, payment_txn_id, payment_sender_number, created_by
  ) VALUES (
    v_code, v_uid,
    NULLIF(trim(COALESCE(p_recipient_name, '')), ''),
    NULLIF(trim(COALESCE(p_recipient_phone, '')), ''),
    NULLIF(trim(COALESCE(p_message, '')), ''),
    p_amount, 0, 'pending_payment',
    p_payment_method, trim(p_txn_id),
    NULLIF(trim(COALESCE(p_sender_number, '')), ''), v_uid
  );
  RETURN v_code;
END;
$$;

-- Bearer quote by exact code (like validate_coupon, which is also
-- public): knowing the code IS the credential. Returns no card data
-- beyond status/balance/expiry.
CREATE OR REPLACE FUNCTION public.gift_card_quote(p_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_card public.gift_cards%ROWTYPE;
BEGIN
  SELECT * INTO v_card FROM public.gift_cards
  WHERE code = upper(trim(COALESCE(p_code, '')));
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'invalid');
  END IF;
  IF v_card.status = 'pending_payment' THEN
    RETURN jsonb_build_object('status', 'pending', 'balance', 0);
  END IF;
  IF v_card.status = 'deactivated' THEN
    RETURN jsonb_build_object('status', 'deactivated', 'balance', 0);
  END IF;
  IF v_card.expires_at IS NOT NULL AND v_card.expires_at <= now() THEN
    RETURN jsonb_build_object('status', 'expired', 'balance', 0,
                              'expires_at', v_card.expires_at);
  END IF;
  RETURN jsonb_build_object('status', 'active',
                            'balance', v_card.balance,
                            'expires_at', v_card.expires_at);
END;
$$;

-- Admin: payment verified → activate a purchased card. Posts the
-- opening 'issue' ledger row in the same transaction.
CREATE OR REPLACE FUNCTION public.admin_activate_gift_card(p_card_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_card public.gift_cards%ROWTYPE;
  v_days INTEGER := public.gift_card_setting_num('gift_card_validity_days', 365)::INTEGER;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'admin only';
  END IF;
  SELECT * INTO v_card FROM public.gift_cards WHERE id = p_card_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'card_not_found'; END IF;
  IF v_card.status <> 'pending_payment' THEN
    RAISE EXCEPTION 'card_not_pending';
  END IF;
  UPDATE public.gift_cards
  SET status = 'active',
      balance = initial_value,
      activated_at = now(),
      expires_at = CASE WHEN v_days > 0
                        THEN now() + (v_days || ' days')::INTERVAL
                        ELSE NULL END
  WHERE id = p_card_id;
  INSERT INTO public.gift_card_transactions
    (gift_card_id, type, amount, balance_after, created_by, note)
  VALUES (p_card_id, 'issue', v_card.initial_value, v_card.initial_value,
          auth.uid(), 'পেমেন্ট ভেরিফাই করে কার্ড চালু করা হয়েছে');
END;
$$;

-- Admin: issue a card directly (e.g. sold at the counter for cash).
-- Active immediately; the 'issue' ledger row records who created it.
CREATE OR REPLACE FUNCTION public.admin_issue_gift_card(
  p_amount NUMERIC,
  p_recipient_name TEXT,
  p_recipient_phone TEXT,
  p_message TEXT
)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_min NUMERIC := public.gift_card_setting_num('gift_card_min_amount', 100);
  v_max NUMERIC := public.gift_card_setting_num('gift_card_max_amount', 50000);
  v_days INTEGER := public.gift_card_setting_num('gift_card_validity_days', 365)::INTEGER;
  v_code TEXT;
  v_id UUID;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'admin only';
  END IF;
  IF p_amount IS NULL OR p_amount < v_min OR p_amount > v_max THEN
    RAISE EXCEPTION 'amount_out_of_range:%:%', v_min::INTEGER, v_max::INTEGER;
  END IF;
  v_code := public.generate_gift_card_code();
  INSERT INTO public.gift_cards (
    code, recipient_name, recipient_phone, message,
    initial_value, balance, status, activated_at, expires_at, created_by
  ) VALUES (
    v_code,
    NULLIF(trim(COALESCE(p_recipient_name, '')), ''),
    NULLIF(trim(COALESCE(p_recipient_phone, '')), ''),
    NULLIF(trim(COALESCE(p_message, '')), ''),
    p_amount, p_amount, 'active', now(),
    CASE WHEN v_days > 0 THEN now() + (v_days || ' days')::INTERVAL ELSE NULL END,
    auth.uid()
  ) RETURNING id INTO v_id;
  INSERT INTO public.gift_card_transactions
    (gift_card_id, type, amount, balance_after, created_by, note)
  VALUES (v_id, 'issue', p_amount, p_amount, auth.uid(),
          'অ্যাডমিন সরাসরি ইস্যু করেছেন');
  RETURN v_code;
END;
$$;

REVOKE ALL ON FUNCTION public.purchase_gift_card(NUMERIC, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.purchase_gift_card(NUMERIC, TEXT, TEXT, TEXT, TEXT, TEXT, TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.gift_card_quote(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.gift_card_quote(TEXT) TO anon, authenticated;
REVOKE ALL ON FUNCTION public.admin_activate_gift_card(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_activate_gift_card(UUID) TO authenticated;
REVOKE ALL ON FUNCTION public.admin_issue_gift_card(NUMERIC, TEXT, TEXT, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.admin_issue_gift_card(NUMERIC, TEXT, TEXT, TEXT) TO authenticated;
REVOKE ALL ON FUNCTION public.generate_gift_card_code() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.gift_card_setting_num(TEXT, NUMERIC) FROM PUBLIC;

-- ---------------------------------------------------------------------
-- 4. Orders: source flag + gift-card redemption (server-clamped)
-- ---------------------------------------------------------------------
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS source TEXT NOT NULL DEFAULT 'online';
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS gift_card_code TEXT;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS gift_card_amount NUMERIC NOT NULL DEFAULT 0;

-- BEFORE INSERT: never trust the client's gift-card numbers (the
-- loyalty clamp pattern, step 11). The claimed amount is clamped to
-- the card's real balance and to what is actually left to pay after
-- coupon + bundle + loyalty discounts; orders.total is corrected by
-- the difference. An invalid / inactive / expired code redeems 0 and
-- is cleared from the row.
CREATE OR REPLACE FUNCTION public.clamp_gift_card_redemption()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_claimed NUMERIC := COALESCE(NEW.gift_card_amount, 0);
  v_amount NUMERIC := 0;
  v_card public.gift_cards%ROWTYPE;
  v_cap NUMERIC;
BEGIN
  IF NEW.gift_card_code IS NOT NULL OR v_claimed <> 0 THEN
    IF NEW.gift_card_code IS NOT NULL AND v_claimed > 0 THEN
      SELECT * INTO v_card FROM public.gift_cards
      WHERE code = upper(trim(NEW.gift_card_code));
      IF FOUND
         AND v_card.status = 'active'
         AND (v_card.expires_at IS NULL OR v_card.expires_at > now()) THEN
        v_cap := GREATEST(
          COALESCE(NEW.subtotal, 0)
          - COALESCE(NEW.discount, 0)
          - COALESCE(NEW.bundle_discount, 0)
          - COALESCE(NEW.loyalty_discount, 0)
          + COALESCE(NEW.delivery_charge, 0), 0);
        v_amount := GREATEST(LEAST(v_claimed, v_card.balance, v_cap), 0);
      END IF;
    END IF;
    NEW.total := COALESCE(NEW.total, 0) + (v_claimed - v_amount);
    NEW.gift_card_amount := v_amount;
    NEW.gift_card_code := CASE WHEN v_amount > 0
                               THEN upper(trim(NEW.gift_card_code))
                               ELSE NULL END;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_clamp_gift_card_redemption ON public.orders;
CREATE TRIGGER trg_clamp_gift_card_redemption
BEFORE INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.clamp_gift_card_redemption();

-- AFTER INSERT: debit the card for the (already clamped) amount, in
-- the same transaction as the order.
CREATE OR REPLACE FUNCTION public.post_gift_card_redemption()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance NUMERIC;
BEGIN
  IF COALESCE(NEW.gift_card_amount, 0) > 0 AND NEW.gift_card_code IS NOT NULL THEN
    UPDATE public.gift_cards
    SET balance = balance - NEW.gift_card_amount
    WHERE code = NEW.gift_card_code
    RETURNING balance INTO v_balance;
    IF FOUND THEN
      INSERT INTO public.gift_card_transactions
        (gift_card_id, type, amount, balance_after, order_id, note)
      SELECT id, 'redeem', -NEW.gift_card_amount, v_balance, NEW.id,
             'চেকআউটে ব্যবহার' ||
               CASE WHEN NEW.tracking_id IS NOT NULL
                    THEN ' (ট্র্যাকিং: ' || NEW.tracking_id || ')' ELSE '' END
      FROM public.gift_cards WHERE code = NEW.gift_card_code;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_post_gift_card_redemption ON public.orders;
CREATE TRIGGER trg_post_gift_card_redemption
AFTER INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.post_gift_card_redemption();

-- AFTER UPDATE OF order_status: hand the money back when an order
-- that used a card is cancelled/returned/refunded, and re-debit if
-- such an order is reactivated. Exception-wrapped (the review-request
-- safety shape): gift cards can NEVER block fulfilment. The ledger is
-- the double-posting guard via the order's net outstanding redemption.
CREATE OR REPLACE FUNCTION public.gift_card_handle_order_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_card public.gift_cards%ROWTYPE;
  v_redeemed NUMERIC;
  v_refunded NUMERIC;
  v_outstanding NUMERIC;
  v_amount NUMERIC;
BEGIN
  BEGIN
    IF NEW.gift_card_code IS NULL
       OR COALESCE(NEW.gift_card_amount, 0) <= 0 THEN
      RETURN NEW;
    END IF;

    SELECT * INTO v_card FROM public.gift_cards WHERE code = NEW.gift_card_code;
    IF NOT FOUND THEN RETURN NEW; END IF;

    SELECT COALESCE(SUM(-amount), 0) INTO v_redeemed
    FROM public.gift_card_transactions
    WHERE order_id = NEW.id AND type = 'redeem';
    SELECT COALESCE(SUM(amount), 0) INTO v_refunded
    FROM public.gift_card_transactions
    WHERE order_id = NEW.id AND type = 'refund';
    v_outstanding := v_redeemed - v_refunded;

    IF NEW.order_status IN ('cancelled', 'returned', 'refunded')
       AND v_outstanding > 0 THEN
      UPDATE public.gift_cards
      SET balance = balance + v_outstanding
      WHERE id = v_card.id
      RETURNING balance INTO v_card.balance;
      INSERT INTO public.gift_card_transactions
        (gift_card_id, type, amount, balance_after, order_id, note)
      VALUES (v_card.id, 'refund', v_outstanding, v_card.balance, NEW.id,
              'অর্ডার ' || NEW.order_status || ' — গিফট কার্ডে ফেরত');
    ELSIF NEW.order_status NOT IN ('cancelled', 'returned', 'refunded')
          AND COALESCE(OLD.order_status, '') IN ('cancelled', 'returned', 'refunded')
          AND v_outstanding = 0 AND v_refunded > 0 THEN
      -- Reactivation: take back what the refund returned, up to the
      -- amount this order originally redeemed and the card's balance.
      v_amount := LEAST(v_refunded, NEW.gift_card_amount,
                        GREATEST(v_card.balance, 0));
      IF v_amount > 0 THEN
        UPDATE public.gift_cards
        SET balance = balance - v_amount
        WHERE id = v_card.id
        RETURNING balance INTO v_card.balance;
        INSERT INTO public.gift_card_transactions
          (gift_card_id, type, amount, balance_after, order_id, note)
        VALUES (v_card.id, 'redeem', -v_amount, v_card.balance, NEW.id,
                'অর্ডার পুনরায় চালু — গিফট কার্ড পুনরায় ব্যবহার');
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_gift_card_on_order_status ON public.orders;
CREATE TRIGGER trg_gift_card_on_order_status
AFTER UPDATE OF order_status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.gift_card_handle_order_status();

-- ---------------------------------------------------------------------
-- 5. Wholesale: quantity price tiers per product
--    JSONB array of {"min_qty": 10, "unit_price": 450}. Validated and
--    normalised in the client libs; the cart/checkout math always
--    derives from the live product row, never from a stored cart copy.
-- ---------------------------------------------------------------------
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS price_tiers JSONB;

-- ---------------------------------------------------------------------
-- 6. Reminder subscriptions (record-keeping only — NO auto-charge,
--    NO auto-order; see the header note)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.product_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  selected_size TEXT,
  interval_days INTEGER NOT NULL
    CHECK (interval_days IN (7, 15, 30, 60, 90)),
  status TEXT NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'paused', 'cancelled')),
  next_reminder_date DATE NOT NULL,
  last_reminded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS product_subscriptions_user_idx
  ON public.product_subscriptions (user_id, status);
CREATE INDEX IF NOT EXISTS product_subscriptions_due_idx
  ON public.product_subscriptions (next_reminder_date)
  WHERE status = 'active';

ALTER TABLE public.product_subscriptions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS product_subscriptions_own_all ON public.product_subscriptions;
CREATE POLICY product_subscriptions_own_all ON public.product_subscriptions
  FOR ALL USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS product_subscriptions_admin_select ON public.product_subscriptions;
CREATE POLICY product_subscriptions_admin_select ON public.product_subscriptions
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

DROP TRIGGER IF EXISTS trg_product_subscriptions_updated_at ON public.product_subscriptions;
CREATE TRIGGER trg_product_subscriptions_updated_at
BEFORE UPDATE ON public.product_subscriptions
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Fires the signed-in user's due reminders: one in-app notification
-- per due subscription, then the next date rolls forward by whole
-- intervals (so a long absence produces ONE reminder, not a backlog).
-- Called by the client on sign-in / account visit. Creates NO order
-- and charges NOTHING — the notification links to the product, where
-- the customer may reorder manually.
CREATE OR REPLACE FUNCTION public.process_my_subscription_reminders()
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_count INTEGER := 0;
  r RECORD;
BEGIN
  IF v_uid IS NULL THEN RETURN 0; END IF;
  FOR r IN
    SELECT s.*, p.name AS product_name, p.slug AS product_slug
    FROM public.product_subscriptions s
    JOIN public.products p ON p.id = s.product_id
    WHERE s.user_id = v_uid
      AND s.status = 'active'
      AND s.next_reminder_date <= CURRENT_DATE
  LOOP
    INSERT INTO public.notifications (user_id, title, message, type, link)
    VALUES (
      v_uid,
      '🔔 সাবস্ক্রিপশন রিমাইন্ডার',
      r.product_name || ' — আবার অর্ডার করার সময় হয়েছে। এটি শুধু একটি রিমাইন্ডার: কোনো অটো-চার্জ হয়নি এবং কোনো অর্ডার তৈরি হয়নি। চাইলে পণ্যের পেজ থেকে নিজে অর্ডার করুন।',
      'subscription',
      '/product/' || r.product_slug
    );
    UPDATE public.product_subscriptions
    SET last_reminded_at = now(),
        next_reminder_date = r.next_reminder_date
          + (r.interval_days * ((CURRENT_DATE - r.next_reminder_date) / r.interval_days + 1))
    WHERE id = r.id;
    v_count := v_count + 1;
  END LOOP;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.process_my_subscription_reminders() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.process_my_subscription_reminders() TO authenticated;
