-- Main roadmap step 11: marketing — BOGO + free-shipping coupons,
-- product bundles, loyalty points, abandoned-cart snapshots.
--
-- WHAT THIS ADDS
--   1. coupons gains two new discount_type values ('bogo',
--      'free_shipping') plus the BOGO rule columns. Existing
--      'fixed'/'percent' behaviour is untouched: validate_coupon
--      (phase 9) is NOT modified, and its contract — return the taka
--      discount, raise 'invalid_coupon' / 'min_order:<n>' — is
--      preserved exactly by the new validate_coupon_v2, which
--      Checkout uses for ALL coupon types (falling back to
--      validate_coupon when this migration has not been applied).
--   2. bundles / bundle_items: admin-defined product sets sold at one
--      bundle price. The discount is QUOTED server-side by
--      bundle_discount_for() from live product prices; Checkout
--      stores it on orders.bundle_discount (see the honesty note in
--      section 3 — that stored value is the one client-trusted number
--      in this step).
--   3. Loyalty points: an append-only ledger (loyalty_transactions,
--      same pattern as the reseller wallet in phase 7), points earned
--      on delivered/completed orders, redeemed at checkout. ALL
--      redemption money math is re-done server-side by a BEFORE
--      INSERT trigger on orders (section 5): the client sends the
--      points it wants to use, the trigger clamps them to the real
--      balance and config, recomputes orders.loyalty_discount and
--      corrects orders.total by the difference. A lying client gains
--      nothing.
--   4. cart_snapshots: one server-side cart row per logged-in user,
--      written by the storefront (debounced) so the admin can see
--      abandoned carts (>24h untouched, items inside) and send an
--      in-app notification nudge. Email/SMS recovery is step 7
--      (Resend) and is deliberately NOT part of this migration.
--
-- CONFIG: every loyalty number lives in site_settings (created in
-- phase 8), seeded below with ON CONFLICT DO NOTHING — the defaults
-- are starting values the admin edits in Admin → Marketing, never a
-- promised programme:
--   loyalty_enabled          'true'
--   loyalty_taka_per_point   '100'  (earn 1 point per ৳100 of order total)
--   loyalty_point_value_taka '1'    (1 point = ৳1 when redeeming)
--   loyalty_min_redeem_points '50'  (smallest redemption allowed)
--
-- HONESTY: no seeded bundles, no seeded coupons, no backfilled
-- points. Every promotion exists only because an admin created it.

-- ---------------------------------------------------------------------
-- 1. Coupons: BOGO + free-shipping types
-- ---------------------------------------------------------------------
ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS buy_quantity INTEGER;
ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS get_quantity INTEGER;
ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS bogo_discount_percent NUMERIC NOT NULL DEFAULT 100;
ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS applies_to TEXT NOT NULL DEFAULT 'all';
ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS applies_ref TEXT;

-- Widen the discount_type CHECK. The original constraint was created
-- inline by the phase-9 foundation, so drop ANY check constraint on
-- coupons that mentions discount_type (name-proof), then add ours.
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE rel.relname = 'coupons'
      AND nsp.nspname = 'public'
      AND con.contype = 'c'
      AND pg_get_constraintdef(con.oid) LIKE '%discount_type%'
  LOOP
    EXECUTE format('ALTER TABLE public.coupons DROP CONSTRAINT %I', r.conname);
  END LOOP;
END;
$$;

ALTER TABLE public.coupons
  ADD CONSTRAINT coupons_discount_type_check
  CHECK (discount_type IN ('fixed', 'percent', 'bogo', 'free_shipping'));

ALTER TABLE public.coupons
  DROP CONSTRAINT IF EXISTS coupons_applies_to_check;
ALTER TABLE public.coupons
  ADD CONSTRAINT coupons_applies_to_check
  CHECK (applies_to IN ('all', 'product', 'category'));

-- ---------------------------------------------------------------------
-- 2. validate_coupon_v2 — one validator for every coupon type.
--    Same lookup/expiry/min-order semantics and the same exception
--    strings as validate_coupon (phase 9). Returns a JSONB quote:
--      { kind, discount, delivery_discount }
--    'discount' is the taka amount off the SUBTOTAL (percent/fixed/
--    bogo); 'delivery_discount' is the amount off the delivery charge
--    (free_shipping only, capped at the charge passed in). BOGO is
--    priced from the cart lines in _items:
--      [{ product_id, category, unit_price, quantity }]
--    Eligible units (per applies_to/applies_ref) are expanded,
--    sorted cheapest-first; every full (buy+get) group makes `get`
--    cheapest units discounted by bogo_discount_percent (100 = free).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_coupon_v2(
  _code TEXT,
  _subtotal NUMERIC,
  _delivery_charge NUMERIC DEFAULT 0,
  _items JSONB DEFAULT '[]'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c public.coupons%ROWTYPE;
  v_discount NUMERIC := 0;
  v_buy INTEGER;
  v_get INTEGER;
  v_unit_sum NUMERIC := 0;
BEGIN
  SELECT * INTO c FROM public.coupons WHERE upper(code) = upper(trim(_code)) LIMIT 1;
  IF NOT FOUND OR NOT c.is_active OR (c.expires_at IS NOT NULL AND c.expires_at < now()) THEN
    RAISE EXCEPTION 'invalid_coupon';
  END IF;
  IF _subtotal < c.min_order THEN
    RAISE EXCEPTION 'min_order:%', c.min_order::bigint;
  END IF;

  IF c.discount_type = 'percent' THEN
    v_discount := LEAST(_subtotal, floor(_subtotal * c.value / 100));
  ELSIF c.discount_type = 'fixed' THEN
    v_discount := LEAST(c.value, _subtotal);
  ELSIF c.discount_type = 'free_shipping' THEN
    RETURN jsonb_build_object(
      'kind', 'free_shipping',
      'discount', 0,
      'delivery_discount', GREATEST(COALESCE(_delivery_charge, 0), 0)
    );
  ELSIF c.discount_type = 'bogo' THEN
    v_buy := GREATEST(COALESCE(c.buy_quantity, 1), 1);
    v_get := GREATEST(COALESCE(c.get_quantity, 1), 1);
    WITH eligible AS (
      SELECT (it->>'unit_price')::numeric AS unit_price,
             GREATEST((it->>'quantity')::integer, 0) AS qty
      FROM jsonb_array_elements(COALESCE(_items, '[]'::jsonb)) AS it
      WHERE c.applies_to = 'all'
         OR (c.applies_to = 'product' AND it->>'product_id' = c.applies_ref)
         OR (c.applies_to = 'category' AND it->>'category' = c.applies_ref)
    ),
    units AS (
      SELECT unit_price FROM eligible, generate_series(1, qty)
    ),
    ranked AS (
      SELECT unit_price,
             row_number() OVER (ORDER BY unit_price ASC) AS rn,
             count(*) OVER () AS total_units
      FROM units
    )
    SELECT COALESCE(SUM(unit_price), 0) INTO v_unit_sum
    FROM ranked
    WHERE rn <= (total_units / (v_buy + v_get)) * v_get;

    v_discount := LEAST(_subtotal,
      floor(v_unit_sum * COALESCE(c.bogo_discount_percent, 100) / 100));
  END IF;

  RETURN jsonb_build_object(
    'kind', c.discount_type,
    'discount', v_discount,
    'delivery_discount', 0
  );
END;
$$;

-- ---------------------------------------------------------------------
-- 3. Bundles
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.bundles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  bundle_price NUMERIC NOT NULL CHECK (bundle_price >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.bundle_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  bundle_id UUID NOT NULL REFERENCES public.bundles(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK (quantity > 0),
  UNIQUE (bundle_id, product_id)
);

CREATE INDEX IF NOT EXISTS bundle_items_bundle_idx
  ON public.bundle_items (bundle_id);

ALTER TABLE public.bundles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bundle_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS bundles_public_select ON public.bundles;
CREATE POLICY bundles_public_select ON public.bundles
  FOR SELECT USING (is_active = true);
DROP POLICY IF EXISTS bundles_admin_all ON public.bundles;
CREATE POLICY bundles_admin_all ON public.bundles
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS bundle_items_public_select ON public.bundle_items;
CREATE POLICY bundle_items_public_select ON public.bundle_items
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM public.bundles b
            WHERE b.id = bundle_id AND b.is_active = true)
  );
DROP POLICY IF EXISTS bundle_items_admin_all ON public.bundle_items;
CREATE POLICY bundle_items_admin_all ON public.bundle_items
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP TRIGGER IF EXISTS trg_bundles_updated_at ON public.bundles;
CREATE TRIGGER trg_bundles_updated_at
BEFORE UPDATE ON public.bundles
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Server-side bundle quote: how much the cart saves by buying the
-- bundle's full set at bundle_price instead of the components'
-- current selling prices. _items = [{ product_id, quantity }] (the
-- shopper's cart). Returns 0 when the bundle is inactive or the cart
-- does not hold the full set. One set only — quantities beyond the
-- required set price normally.
--
-- HONESTY NOTE: orders.bundle_discount (section 5) stores the value
-- Checkout got from this quote. The quote itself is computed from
-- live prices here, but the stored order column is written by the
-- client — the same trust shape phase 13 flagged for
-- order_items.reseller_profit. An admin can always audit an order:
-- its items are the bundle components at full price and the bundle's
-- price is public config. A deferred server-side recheck (once all
-- order_items have landed) is the follow-up if abuse ever appears.
CREATE OR REPLACE FUNCTION public.bundle_discount_for(
  _bundle_id UUID,
  _items JSONB DEFAULT '[]'::jsonb
)
RETURNS NUMERIC
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  b public.bundles%ROWTYPE;
  v_regular NUMERIC := 0;
  v_missing INTEGER := 0;
  r RECORD;
BEGIN
  SELECT * INTO b FROM public.bundles WHERE id = _bundle_id AND is_active = true;
  IF NOT FOUND THEN
    RETURN 0;
  END IF;

  FOR r IN
    SELECT bi.product_id, bi.quantity AS need,
           COALESCE(p.discount_price, p.price) AS unit_price,
           COALESCE((SELECT SUM((it->>'quantity')::integer)
                     FROM jsonb_array_elements(COALESCE(_items, '[]'::jsonb)) AS it
                     WHERE it->>'product_id' = bi.product_id::text), 0) AS have
    FROM public.bundle_items bi
    JOIN public.products p ON p.id = bi.product_id
    WHERE bi.bundle_id = _bundle_id
  LOOP
    IF r.have < r.need THEN
      v_missing := v_missing + 1;
    END IF;
    v_regular := v_regular + r.unit_price * r.need;
  END LOOP;

  IF v_missing > 0 OR v_regular = 0 THEN
    RETURN 0;
  END IF;

  RETURN GREATEST(0, v_regular - b.bundle_price);
END;
$$;

-- ---------------------------------------------------------------------
-- 4. Loyalty: config, ledger, balances
-- ---------------------------------------------------------------------
INSERT INTO public.site_settings (key, value) VALUES
  ('loyalty_enabled', 'true'),
  ('loyalty_taka_per_point', '100'),
  ('loyalty_point_value_taka', '1'),
  ('loyalty_min_redeem_points', '50')
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.loyalty_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL,
  type TEXT NOT NULL CHECK (type IN (
    'earn',            -- order delivered/completed (+)
    'earn_reversal',   -- that earn taken back: order undone (-)
    'redeem',          -- points spent at checkout (-)
    'redeem_reversal', -- redeemed order undone: points returned (+)
    'admin_credit',    -- manual credit by admin (+)
    'admin_debit'      -- manual debit/adjustment by admin (-)
  )),
  points INTEGER NOT NULL,        -- signed: credits positive, debits negative
  balance_after INTEGER NOT NULL, -- running balance right after this row
  reference_type TEXT CHECK (reference_type IN ('order', 'admin')),
  reference_id UUID,              -- orders.id / NULL for admin rows
  note TEXT,
  created_by UUID,                -- admin who caused the row; NULL for system triggers
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS loyalty_txns_user_idx
  ON public.loyalty_transactions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS loyalty_txns_order_ref_idx
  ON public.loyalty_transactions (reference_id)
  WHERE reference_type = 'order';

ALTER TABLE public.loyalty_transactions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own loyalty transactions" ON public.loyalty_transactions;
CREATE POLICY "Users can view own loyalty transactions" ON public.loyalty_transactions
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Admins can view all loyalty transactions" ON public.loyalty_transactions;
CREATE POLICY "Admins can view all loyalty transactions" ON public.loyalty_transactions
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

-- Append-only, exactly like the reseller wallet: no user insert /
-- update / delete policies exist; history is corrected by reversals.
CREATE OR REPLACE FUNCTION public.block_loyalty_ledger_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  RAISE EXCEPTION 'loyalty_transactions is append-only; post a reversal row instead';
END;
$$;

DROP TRIGGER IF EXISTS trg_loyalty_ledger_no_update ON public.loyalty_transactions;
CREATE TRIGGER trg_loyalty_ledger_no_update
BEFORE UPDATE ON public.loyalty_transactions
FOR EACH ROW EXECUTE FUNCTION public.block_loyalty_ledger_mutation();

DROP TRIGGER IF EXISTS trg_loyalty_ledger_no_delete ON public.loyalty_transactions;
CREATE TRIGGER trg_loyalty_ledger_no_delete
BEFORE DELETE ON public.loyalty_transactions
FOR EACH ROW EXECUTE FUNCTION public.block_loyalty_ledger_mutation();

CREATE OR REPLACE VIEW public.loyalty_balances
WITH (security_invoker = true) AS
SELECT
  user_id,
  COALESCE(SUM(points), 0)::INTEGER AS balance,
  COUNT(*) AS transaction_count,
  MAX(created_at) AS last_transaction_at
FROM public.loyalty_transactions
GROUP BY user_id;

-- Internal helpers (not a public API — used by the triggers/RPCs).
CREATE OR REPLACE FUNCTION public.loyalty_setting_num(p_key TEXT, p_default NUMERIC)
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

CREATE OR REPLACE FUNCTION public.loyalty_balance_of(p_user UUID)
RETURNS INTEGER
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(SUM(points), 0)::INTEGER
  FROM public.loyalty_transactions
  WHERE user_id = p_user;
$$;

CREATE OR REPLACE FUNCTION public.loyalty_is_enabled()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v TEXT;
BEGIN
  SELECT value INTO v FROM public.site_settings WHERE key = 'loyalty_enabled';
  RETURN COALESCE(lower(v) = 'true', true);
EXCEPTION WHEN OTHERS THEN
  RETURN true;
END;
$$;

-- Checkout quote: what a redemption of p_points is worth RIGHT NOW,
-- clamped to the caller's real balance and the configured minimum.
-- Read-only — the actual debit happens in the order triggers below,
-- which re-run the same clamp (section 5), so a stale or forged
-- quote cannot create money.
CREATE OR REPLACE FUNCTION public.loyalty_redeem_quote(p_points INTEGER)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_balance INTEGER := 0;
  v_value NUMERIC;
  v_min INTEGER;
  v_points INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'লগইন করা নেই — আবার লগইন করুন';
  END IF;
  IF NOT public.loyalty_is_enabled() THEN
    RETURN jsonb_build_object('points', 0, 'discount', 0, 'balance', 0, 'enabled', false);
  END IF;

  v_balance := public.loyalty_balance_of(v_uid);
  v_value := public.loyalty_setting_num('loyalty_point_value_taka', 1);
  v_min := public.loyalty_setting_num('loyalty_min_redeem_points', 50)::INTEGER;

  v_points := LEAST(GREATEST(COALESCE(p_points, 0), 0), GREATEST(v_balance, 0));
  IF v_points < v_min THEN
    v_points := 0;
  END IF;

  RETURN jsonb_build_object(
    'points', v_points,
    'discount', v_points * v_value,
    'balance', v_balance,
    'min_points', v_min,
    'point_value', v_value,
    'enabled', true
  );
END;
$$;

-- ---------------------------------------------------------------------
-- 5. Orders: loyalty + bundle columns, server-side redemption clamp
-- ---------------------------------------------------------------------
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS loyalty_points_redeemed INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS loyalty_discount NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS bundle_id UUID;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS bundle_discount NUMERIC NOT NULL DEFAULT 0;

-- BEFORE INSERT: never trust the client's loyalty numbers. The
-- client sends how many points it wants to spend (and the discount
-- it quoted); this trigger clamps the points to the real ledger
-- balance and the admin config, recomputes loyalty_discount, and
-- corrects orders.total by the difference between the claimed and
-- the real discount. Guests (user_id NULL) cannot redeem at all.
CREATE OR REPLACE FUNCTION public.clamp_loyalty_redemption()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_claimed_discount NUMERIC := COALESCE(NEW.loyalty_discount, 0);
  v_points INTEGER := 0;
  v_discount NUMERIC := 0;
  v_value NUMERIC;
  v_min INTEGER;
  v_balance INTEGER;
  v_cap NUMERIC;
BEGIN
  IF COALESCE(NEW.loyalty_points_redeemed, 0) > 0 OR v_claimed_discount <> 0 THEN
    IF NEW.user_id IS NOT NULL AND public.loyalty_is_enabled() THEN
      v_value := public.loyalty_setting_num('loyalty_point_value_taka', 1);
      v_min := public.loyalty_setting_num('loyalty_min_redeem_points', 50)::INTEGER;
      v_balance := public.loyalty_balance_of(NEW.user_id);

      v_points := LEAST(GREATEST(NEW.loyalty_points_redeemed, 0), GREATEST(v_balance, 0));
      IF v_points < v_min THEN
        v_points := 0;
      END IF;

      v_discount := v_points * v_value;
      -- A redemption can never exceed what is left of the bill after
      -- the coupon and bundle discounts; shrink the points to match.
      v_cap := GREATEST(COALESCE(NEW.subtotal, 0)
                        - COALESCE(NEW.discount, 0)
                        - COALESCE(NEW.bundle_discount, 0), 0);
      IF v_discount > v_cap THEN
        v_discount := v_cap;
        v_points := CASE WHEN v_value > 0
                         THEN floor(v_discount / v_value)::INTEGER
                         ELSE 0 END;
        v_discount := v_points * v_value;
      END IF;
    END IF;

    NEW.total := COALESCE(NEW.total, 0) + (v_claimed_discount - v_discount);
    NEW.loyalty_discount := v_discount;
    NEW.loyalty_points_redeemed := v_points;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_clamp_loyalty_redemption ON public.orders;
CREATE TRIGGER trg_clamp_loyalty_redemption
BEFORE INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.clamp_loyalty_redemption();

-- AFTER INSERT: post the redeem debit for the (already clamped)
-- points. Runs in the same transaction as the order insert, so the
-- debit can never exist without its order.
CREATE OR REPLACE FUNCTION public.post_loyalty_redemption()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance INTEGER;
BEGIN
  IF COALESCE(NEW.loyalty_points_redeemed, 0) > 0 AND NEW.user_id IS NOT NULL THEN
    v_balance := public.loyalty_balance_of(NEW.user_id);
    INSERT INTO public.loyalty_transactions
      (user_id, type, points, balance_after, reference_type, reference_id, note)
    VALUES (
      NEW.user_id,
      'redeem',
      -NEW.loyalty_points_redeemed,
      v_balance - NEW.loyalty_points_redeemed,
      'order',
      NEW.id,
      'চেকআউটে পয়েন্ট ব্যবহার' ||
        CASE WHEN NEW.tracking_id IS NOT NULL
             THEN ' (ট্র্যাকিং: ' || NEW.tracking_id || ')' ELSE '' END
    );
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_post_loyalty_redemption ON public.orders;
CREATE TRIGGER trg_post_loyalty_redemption
AFTER INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.post_loyalty_redemption();

-- AFTER UPDATE OF order_status: earn on first delivery, reverse on
-- undo — the reseller-wallet rules (phase 7) applied to points, with
-- the review-request safety shape (phase: 20261208210000): the whole
-- body is exception-wrapped so loyalty can NEVER block fulfilment.
-- Earn base is the order total actually paid. The ledger is the
-- double-credit guard, via each order's net earn / net redeem.
CREATE OR REPLACE FUNCTION public.loyalty_handle_order_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_earn_net INTEGER;
  v_redeem_net INTEGER;
  v_points INTEGER;
  v_balance INTEGER;
  v_divisor NUMERIC;
BEGIN
  BEGIN
    IF NEW.user_id IS NULL OR NOT public.loyalty_is_enabled() THEN
      RETURN NEW;
    END IF;
    -- Reseller-placed orders (phase 6) are counter sales for offline
    -- customers — they never earn or return customer loyalty points.
    IF NEW.reseller_id IS NOT NULL THEN
      RETURN NEW;
    END IF;

    SELECT COALESCE(SUM(points), 0)::INTEGER INTO v_earn_net
    FROM public.loyalty_transactions
    WHERE reference_type = 'order' AND reference_id = NEW.id
      AND type IN ('earn', 'earn_reversal');

    SELECT COALESCE(SUM(points), 0)::INTEGER INTO v_redeem_net
    FROM public.loyalty_transactions
    WHERE reference_type = 'order' AND reference_id = NEW.id
      AND type IN ('redeem', 'redeem_reversal');

    -- Earn: first arrival at delivered/completed, net earn still 0.
    IF NEW.order_status IN ('delivered', 'completed')
       AND COALESCE(OLD.order_status, '') NOT IN ('delivered', 'completed')
       AND v_earn_net = 0 THEN
      v_divisor := public.loyalty_setting_num('loyalty_taka_per_point', 100);
      IF v_divisor > 0 THEN
        v_points := floor(COALESCE(NEW.total, 0) / v_divisor)::INTEGER;
        IF v_points > 0 THEN
          v_balance := public.loyalty_balance_of(NEW.user_id);
          INSERT INTO public.loyalty_transactions
            (user_id, type, points, balance_after, reference_type, reference_id, note)
          VALUES (
            NEW.user_id, 'earn', v_points, v_balance + v_points,
            'order', NEW.id,
            'অর্ডার ডেলিভারি — পয়েন্ট অর্জন' ||
              CASE WHEN NEW.tracking_id IS NOT NULL
                   THEN ' (ট্র্যাকিং: ' || NEW.tracking_id || ')' ELSE '' END
          );
        END IF;
      END IF;
    END IF;

    -- Undo: take back an outstanding earn, hand back an outstanding
    -- redemption (redeem rows are negative, so the net is < 0).
    IF NEW.order_status IN ('cancelled', 'returned', 'refunded') THEN
      IF v_earn_net > 0 THEN
        v_balance := public.loyalty_balance_of(NEW.user_id);
        INSERT INTO public.loyalty_transactions
          (user_id, type, points, balance_after, reference_type, reference_id, note)
        VALUES (
          NEW.user_id, 'earn_reversal', -v_earn_net, v_balance - v_earn_net,
          'order', NEW.id,
          'অর্ডার ' || NEW.order_status || ' — অর্জিত পয়েন্ট ফেরত' ||
            CASE WHEN NEW.tracking_id IS NOT NULL
                 THEN ' (ট্র্যাকিং: ' || NEW.tracking_id || ')' ELSE '' END
        );
      END IF;
      IF v_redeem_net < 0 THEN
        v_balance := public.loyalty_balance_of(NEW.user_id);
        INSERT INTO public.loyalty_transactions
          (user_id, type, points, balance_after, reference_type, reference_id, note)
        VALUES (
          NEW.user_id, 'redeem_reversal', -v_redeem_net, v_balance - v_redeem_net,
          'order', NEW.id,
          'অর্ডার ' || NEW.order_status || ' — ব্যবহৃত পয়েন্ট ফেরত' ||
            CASE WHEN NEW.tracking_id IS NOT NULL
                 THEN ' (ট্র্যাকিং: ' || NEW.tracking_id || ')' ELSE '' END
        );
      END IF;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    -- Never let a loyalty problem block an order status change.
    NULL;
  END;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_loyalty_on_order_status ON public.orders;
CREATE TRIGGER trg_loyalty_on_order_status
AFTER UPDATE OF order_status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.loyalty_handle_order_status();

-- ---------------------------------------------------------------------
-- 6. Cart snapshots (abandoned-cart recovery, in-app half)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.cart_snapshots (
  user_id UUID PRIMARY KEY,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  subtotal NUMERIC NOT NULL DEFAULT 0,
  item_count INTEGER NOT NULL DEFAULT 0,
  nudge_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.cart_snapshots ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cart_snapshots_own_select ON public.cart_snapshots;
CREATE POLICY cart_snapshots_own_select ON public.cart_snapshots
  FOR SELECT USING (auth.uid() = user_id);
DROP POLICY IF EXISTS cart_snapshots_own_insert ON public.cart_snapshots;
CREATE POLICY cart_snapshots_own_insert ON public.cart_snapshots
  FOR INSERT WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS cart_snapshots_own_update ON public.cart_snapshots;
CREATE POLICY cart_snapshots_own_update ON public.cart_snapshots
  FOR UPDATE USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
DROP POLICY IF EXISTS cart_snapshots_own_delete ON public.cart_snapshots;
CREATE POLICY cart_snapshots_own_delete ON public.cart_snapshots
  FOR DELETE USING (auth.uid() = user_id);
DROP POLICY IF EXISTS cart_snapshots_admin_select ON public.cart_snapshots;
CREATE POLICY cart_snapshots_admin_select ON public.cart_snapshots
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));
-- The admin nudge flow marks nudge_sent_at after inserting the
-- notification; no other admin writes are allowed on snapshots.
DROP POLICY IF EXISTS cart_snapshots_admin_update ON public.cart_snapshots;
CREATE POLICY cart_snapshots_admin_update ON public.cart_snapshots
  FOR UPDATE USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP TRIGGER IF EXISTS trg_cart_snapshots_updated_at ON public.cart_snapshots;
CREATE TRIGGER trg_cart_snapshots_updated_at
BEFORE UPDATE ON public.cart_snapshots
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
