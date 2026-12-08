-- Reseller programme phase 9: marketing tools — reseller coupons.
-- (Section 0 added at apply time: coupons table + validate_coupon did not exist live.)
--
-- WHAT THIS ADDS
--   1. coupons gains reseller_id / max_uses / used_count. Admin coupons
--      keep reseller_id NULL and behave exactly as before.
--   2. orders gains coupon_code. Until now Checkout recorded only the
--      discount AMOUNT on an order, never WHICH coupon produced it, so
--      per-coupon usage counting was impossible. Checkout now writes
--      the code too (one line, same insert). MIGRATION + CHECKOUT
--      CHANGE MUST GO LIVE TOGETHER: the insert names the new column.
--   3. create_reseller_coupon / set_reseller_coupon_active /
--      get_my_reseller_coupons RPCs (SECURITY DEFINER — the reseller
--      UI never touches the coupons table directly, so nothing here
--      depends on the coupons table's existing RLS policies).
--   4. handle_reseller_commission() is replaced with a version that
--      keeps the original referral logic byte-for-byte in behaviour
--      and adds coupon bookkeeping around it (see FUNDING MODEL).
--
-- CHECKOUT COMPATIBILITY (validate_coupon)
--   Checkout validates coupons ONLY through the live-DB RPC
--   validate_coupon(_code, _subtotal) -> discount amount. Its body is
--   not in this repo (it predates the migration history), but its
--   contract is visible in Checkout.tsx: it looks the code up in the
--   coupons table, honours is_active / expires_at / min_order (raising
--   "min_order:<n>" when the subtotal is too low) and returns the taka
--   discount. A reseller coupon is an ordinary coupons row with
--   discount_type = 'percent', so validate_coupon prices it with NO
--   checkout change — the only Checkout change in this phase is
--   recording orders.coupon_code.
--
-- FUNDING MODEL — the discount comes out of the reseller's margin.
--   When an order (a) carries a referral_code that earns reseller R a
--   commission AND (b) used a coupon OWNED BY R, the coupon discount
--   (orders.discount) is subtracted from R's commission, floored at 0:
--       commission = GREATEST(0, total * 10% - discount)
--   Note the base is already net: orders.total = subtotal - discount +
--   delivery, so the flat 10% had already shrunk a little; subtracting
--   the full discount is the deliberate, documented rule — the reseller
--   funds their own coupon, the shop never does. If the coupon belongs
--   to a DIFFERENT reseller than the referral earner, the earner's
--   commission is untouched (they didn't fund it) but the usage still
--   counts against the coupon. Reseller-PLACED orders (phase 6) do not
--   accept coupons anywhere in the UI today, so the wallet-profit path
--   (phase 7) is unaffected by this phase.
--
-- USAGE COUNTING + max_uses ENFORCEMENT
--   The commission trigger fires on EVERY order insert, so it counts a
--   use whenever an order records a reseller coupon's code — referral
--   or not (a customer may type the code manually). validate_coupon
--   cannot count uses (see above), so max_uses is enforced by
--   auto-deactivation: the moment used_count reaches max_uses the
--   trigger sets is_active = false, and validate_coupon then rejects
--   the code like any inactive coupon. Two orders placed in the same
--   instant could both slip past the cap before either trigger runs —
--   an accepted, documented race at this shop's volume; sequential use
--   is capped exactly.
--
-- CONFIG: the percent cap lives in site_settings (created in phase 8)
--   under 'reseller_coupon_max_percent', default 10 — admin-editable,
--   never hardcoded in the UI. The RPC reads it live on every call.


-- ---------------------------------------------------------------------
-- 0. FOUNDATION (main-agent addition at apply time): the live DB had
--    NO coupons table and NO validate_coupon function at all — the
--    whole coupon feature (admin CouponsTab + checkout coupon field)
--    has been silently broken since the Lovable move, the same gap
--    class as site_settings in phase 8. Create both per the exact
--    contract visible in CouponsTab.tsx and Checkout.tsx.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  discount_type TEXT NOT NULL DEFAULT 'fixed' CHECK (discount_type IN ('fixed', 'percent')),
  value NUMERIC NOT NULL,
  min_order NUMERIC NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.coupons ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS coupons_admin_all ON public.coupons;
CREATE POLICY coupons_admin_all ON public.coupons
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.validate_coupon(_code TEXT, _subtotal NUMERIC)
RETURNS NUMERIC
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  c public.coupons%ROWTYPE;
BEGIN
  SELECT * INTO c FROM public.coupons WHERE upper(code) = upper(trim(_code)) LIMIT 1;
  IF NOT FOUND OR NOT c.is_active OR (c.expires_at IS NOT NULL AND c.expires_at < now()) THEN
    RAISE EXCEPTION 'invalid_coupon';
  END IF;
  IF _subtotal < c.min_order THEN
    RAISE EXCEPTION 'min_order:%', c.min_order::bigint;
  END IF;
  IF c.discount_type = 'percent' THEN
    RETURN LEAST(_subtotal, floor(_subtotal * c.value / 100));
  END IF;
  RETURN LEAST(c.value, _subtotal);
END;
$$;

-- ---------------------------------------------------------------------
-- 1. coupons / orders extensions (all idempotent)
-- ---------------------------------------------------------------------
ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS reseller_id UUID;
ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS max_uses INTEGER;
ALTER TABLE public.coupons
  ADD COLUMN IF NOT EXISTS used_count INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS coupons_reseller_idx
  ON public.coupons (reseller_id)
  WHERE reseller_id IS NOT NULL;

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS coupon_code TEXT;

-- ---------------------------------------------------------------------
-- 2. Config seed (never overwrites an admin's saved value)
-- ---------------------------------------------------------------------
INSERT INTO public.site_settings (key, value) VALUES
  ('reseller_coupon_max_percent', '10')
ON CONFLICT (key) DO NOTHING;

-- ---------------------------------------------------------------------
-- 3. create_reseller_coupon — the only way a reseller creates a coupon
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_reseller_coupon(
  p_code TEXT,
  p_discount_percent NUMERIC,
  p_max_uses INTEGER DEFAULT NULL,
  p_expires_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_code TEXT;
  v_cap NUMERIC;
  v_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'লগইন করা নেই — আবার লগইন করুন';
  END IF;

  -- Same active-reseller gate as request_withdrawal (phase 8): the
  -- 'reseller' role, and an existing registration must be approved.
  IF NOT public.has_role(v_uid, 'reseller') THEN
    RAISE EXCEPTION 'শুধুমাত্র অনুমোদিত রিসেলাররা কুপন তৈরি করতে পারবেন';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.reseller_registrations
    WHERE user_id = v_uid AND status <> 'approved'
  ) THEN
    RAISE EXCEPTION 'আপনার রিসেলার অ্যাকাউন্ট বর্তমানে সক্রিয় নয়';
  END IF;

  v_code := upper(trim(COALESCE(p_code, '')));
  IF v_code !~ '^[A-Z0-9_-]{3,30}$' THEN
    RAISE EXCEPTION 'কুপন কোড ৩–৩০ অক্ষরের হতে হবে (শুধু A–Z, 0–9, - এবং _)';
  END IF;

  -- Admin-configured cap (default 10 if the key is somehow absent).
  SELECT COALESCE(NULLIF(value, '')::NUMERIC, 10) INTO v_cap
  FROM public.site_settings
  WHERE key = 'reseller_coupon_max_percent';
  v_cap := COALESCE(v_cap, 10);

  IF p_discount_percent IS NULL OR p_discount_percent <= 0 THEN
    RAISE EXCEPTION 'সঠিক ছাড়ের শতাংশ দিন';
  END IF;
  IF p_discount_percent > v_cap THEN
    RAISE EXCEPTION 'রিসেলার কুপনে সর্বোচ্চ % শতাংশ ছাড় দেওয়া যায়', v_cap;
  END IF;
  IF p_max_uses IS NOT NULL AND p_max_uses <= 0 THEN
    RAISE EXCEPTION 'ব্যবহারের সীমা ১ বা তার বেশি হতে হবে';
  END IF;
  IF p_expires_at IS NOT NULL AND p_expires_at <= now() THEN
    RAISE EXCEPTION 'মেয়াদের তারিখ ভবিষ্যতের হতে হবে';
  END IF;

  -- Codes are unique shop-wide, case-insensitively — a reseller code
  -- can never shadow an admin campaign code or another reseller's.
  IF EXISTS (SELECT 1 FROM public.coupons WHERE upper(code) = v_code) THEN
    RAISE EXCEPTION 'এই কুপন কোডটি ইতিমধ্যে ব্যবহৃত হচ্ছে — অন্য কোড দিন';
  END IF;

  INSERT INTO public.coupons
    (code, discount_type, value, min_order, is_active, expires_at,
     reseller_id, max_uses, used_count)
  VALUES
    (v_code, 'percent', p_discount_percent, 0, true, p_expires_at,
     v_uid, p_max_uses, 0)
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

-- ---------------------------------------------------------------------
-- 4. set_reseller_coupon_active — owner-only activate/deactivate
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_reseller_coupon_active(
  p_coupon_id UUID,
  p_active BOOLEAN
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'লগইন করা নেই — আবার লগইন করুন';
  END IF;

  UPDATE public.coupons
  SET is_active = p_active
  WHERE id = p_coupon_id AND reseller_id = v_uid;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'কুপনটি পাওয়া যায়নি';
  END IF;

  RETURN p_active;
END;
$$;

-- ---------------------------------------------------------------------
-- 5. get_my_reseller_coupons — the caller's own coupons + usage
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_my_reseller_coupons()
RETURNS TABLE (
  id UUID,
  code TEXT,
  discount_type TEXT,
  value NUMERIC,
  min_order NUMERIC,
  is_active BOOLEAN,
  expires_at TIMESTAMPTZ,
  max_uses INTEGER,
  used_count INTEGER,
  created_at TIMESTAMPTZ
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT c.id, c.code, c.discount_type, c.value::NUMERIC,
         c.min_order::NUMERIC, c.is_active, c.expires_at,
         c.max_uses, c.used_count, c.created_at
  FROM public.coupons c
  WHERE c.reseller_id = auth.uid()
  ORDER BY c.created_at DESC;
$$;

-- ---------------------------------------------------------------------
-- 6. handle_reseller_commission — original referral logic preserved,
--    coupon bookkeeping added (see header: FUNDING MODEL).
--    The on_order_create_commission trigger binding is recreated
--    exactly as in migration 20260308101128 so this file is
--    self-contained on a fresh replay.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_reseller_commission()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  reseller_user_id UUID;
  commission NUMERIC;
  v_coupon public.coupons%ROWTYPE;
  v_reseller_coupon BOOLEAN := false;
BEGIN
  -- P9: coupon bookkeeping runs for EVERY order, even without a
  -- referral code (a customer may type a reseller's code manually).
  IF NEW.coupon_code IS NOT NULL AND NEW.coupon_code <> '' THEN
    SELECT * INTO v_coupon
    FROM public.coupons
    WHERE upper(code) = upper(NEW.coupon_code)
    LIMIT 1;

    IF FOUND AND v_coupon.reseller_id IS NOT NULL THEN
      v_reseller_coupon := true;
      UPDATE public.coupons
      SET used_count = used_count + 1,
          -- max_uses enforcement by auto-deactivation (see header).
          is_active = CASE
            WHEN max_uses IS NOT NULL AND used_count + 1 >= max_uses
            THEN false ELSE is_active END
      WHERE id = v_coupon.id;
    END IF;
  END IF;

  -- Only process if there's a referral_code
  IF NEW.referral_code IS NULL OR NEW.referral_code = '' THEN
    RETURN NEW;
  END IF;

  -- Find the reseller by matching the first 8 chars of their user_id
  SELECT ur.user_id INTO reseller_user_id
  FROM user_roles ur
  WHERE ur.role = 'reseller'
    AND LEFT(ur.user_id::text, 8) = NEW.referral_code
  LIMIT 1;

  IF reseller_user_id IS NOT NULL THEN
    -- Calculate 10% commission
    commission := NEW.total * 0.10;

    -- P9: the reseller funds their own coupon from their margin —
    -- if THIS order used THIS reseller's coupon, the discount comes
    -- out of the commission (never below zero). A different reseller's
    -- coupon never touches the earner's commission.
    IF v_reseller_coupon
       AND v_coupon.reseller_id = reseller_user_id
       AND COALESCE(NEW.discount, 0) > 0 THEN
      commission := GREATEST(0, commission - NEW.discount);
    END IF;

    -- Insert commission record
    INSERT INTO reseller_commissions (reseller_id, order_id, commission_amount)
    VALUES (reseller_user_id, NEW.id, commission);
  END IF;

  RETURN NEW;
END;
$$;

-- Create trigger
DROP TRIGGER IF EXISTS on_order_create_commission ON public.orders;
CREATE TRIGGER on_order_create_commission
  AFTER INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_reseller_commission();
