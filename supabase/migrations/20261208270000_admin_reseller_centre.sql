-- Reseller programme phase 11: admin reseller centre.
--
-- Three pieces, all server-side so the admin UI never writes money or
-- rates directly:
--
--   1. admin_adjust_reseller_wallet() — the ONLY way an admin posts a
--      manual wallet adjustment. It appends one signed row to the P7
--      ledger (type 'admin_credit' / 'admin_debit' — the manual
--      adjustment types the ledger's CHECK constraint already defines;
--      there is deliberately no free-form 'adjustment' type) with a
--      correct balance_after, computed under a per-reseller advisory
--      transaction lock so two admins adjusting the same reseller at
--      the same moment cannot interleave and corrupt balance_after.
--      SUM(amount) remains the source of truth (the
--      reseller_wallet_balances view); balance_after is its snapshot.
--
--   2. referral_commission_percent in site_settings (seeded '10') and
--      handle_reseller_commission() now reads that rate LIVE on every
--      order instead of the hardcoded 10%. The function body is the P9
--      version verbatim apart from the rate lookup: coupon bookkeeping
--      and the coupon-funded-from-commission rule are unchanged, and at
--      the seeded default the numbers are identical to before.
--
--   3. Nothing else. Balances shown in the admin centre are computed
--      client-side with the exact P8 definition (earned = commissions
--      + credits; available = earned + ledger − non-held paid −
--      non-held pending/approved withdrawals).

-- ---------------------------------------------------------------------
-- 1. Config seed (never overwrites an admin's saved value)
-- ---------------------------------------------------------------------
INSERT INTO public.site_settings (key, value) VALUES
  ('referral_commission_percent', '10')
ON CONFLICT (key) DO NOTHING;

-- ---------------------------------------------------------------------
-- 2. admin_adjust_reseller_wallet — manual credit/debit via the ledger
--
-- Locking: pg_advisory_xact_lock with a fixed namespace int + the
-- reseller id's hash serializes ALL calls of this RPC per reseller for
-- the duration of the transaction, so the SUM → balance_after →
-- INSERT sequence is atomic against other admin adjustments. (The
-- order-status trigger does not take this lock; at this shop's volume
-- that interleave is the same accepted caveat as P7, and SUM(amount)
-- stays correct regardless — only a balance_after snapshot could be
-- off by one row in a simultaneous trigger write.)
--
-- Negative guard: a debit may not push the LEDGER balance below zero.
-- Legacy money (commissions/credits) lives outside the ledger by
-- design (P7: no silent money migration), so an admin who needs to
-- claw back more than the ledger holds must use the legacy credits
-- tool, not drive the ledger negative.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_adjust_reseller_wallet(
  p_reseller_id UUID,
  p_amount NUMERIC,
  p_note TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_balance NUMERIC;
  v_id UUID;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'admin only';
  END IF;

  IF p_reseller_id IS NULL THEN
    RAISE EXCEPTION 'রিসেলার নির্বাচন করুন';
  END IF;
  IF p_amount IS NULL OR p_amount = 0 THEN
    RAISE EXCEPTION 'শূন্য ছাড়া একটি পরিমাণ দিন (ধনাত্মক = ক্রেডিট, ঋণাত্মক = ডেবিট)';
  END IF;
  IF COALESCE(btrim(p_note), '') = '' THEN
    RAISE EXCEPTION 'কারণ / নোট আবশ্যক — ওয়ালেট অ্যাডজাস্টমেন্টে নোট ছাড়া এন্ট্রি হয় না';
  END IF;

  -- The target must be (or have been) a reseller: role holders are
  -- active resellers; suspended/deactivated ones keep only their
  -- registration row, and adjusting them must still be possible.
  IF NOT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = p_reseller_id AND role = 'reseller'
  ) AND NOT EXISTS (
    SELECT 1 FROM public.reseller_registrations
    WHERE user_id = p_reseller_id
  ) THEN
    RAISE EXCEPTION 'রিসেলার পাওয়া যায়নি';
  END IF;

  -- Serialize adjustments per reseller for this transaction.
  PERFORM pg_advisory_xact_lock(726501, hashtext(p_reseller_id::text));

  SELECT COALESCE(SUM(amount), 0) INTO v_balance
  FROM public.reseller_wallet_transactions
  WHERE reseller_id = p_reseller_id;

  IF v_balance + p_amount < 0 THEN
    RAISE EXCEPTION 'লেজার ব্যালেন্স (৳%) এর চেয়ে বেশি ডেবিট করা যাবে না', v_balance;
  END IF;

  INSERT INTO public.reseller_wallet_transactions
    (reseller_id, type, amount, balance_after, reference_type, reference_id, note, created_by)
  VALUES (
    p_reseller_id,
    CASE WHEN p_amount > 0 THEN 'admin_credit' ELSE 'admin_debit' END,
    p_amount,
    v_balance + p_amount,
    'admin',
    NULL,
    btrim(p_note),
    auth.uid()
  )
  RETURNING id INTO v_id;

  RETURN v_id;
END;
$$;

-- ---------------------------------------------------------------------
-- 3. handle_reseller_commission — P9 body, rate read live from config.
--    The ONLY behavioural change: commission := total * rate / 100
--    where rate comes from site_settings 'referral_commission_percent'
--    (missing / unreadable / out-of-range value falls back to 10, so
--    a bad config row can never break order placement or silently
--    change payouts). The trigger binding is recreated exactly as in
--    migration 20260308101128 / 20261208250000.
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
  v_rate NUMERIC;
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
    -- P11: commission rate is admin-configurable (site_settings
    -- 'referral_commission_percent', seeded 10). Read it live; any
    -- missing/invalid/out-of-range value falls back to 10 so order
    -- placement can never fail on a config problem.
    BEGIN
      SELECT NULLIF(btrim(value), '')::NUMERIC INTO v_rate
      FROM public.site_settings
      WHERE key = 'referral_commission_percent';
    EXCEPTION WHEN OTHERS THEN
      v_rate := NULL;
    END;
    v_rate := COALESCE(v_rate, 10);
    IF v_rate < 0 OR v_rate > 100 THEN
      v_rate := 10;
    END IF;

    -- Calculate commission at the configured rate
    commission := NEW.total * v_rate / 100;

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
