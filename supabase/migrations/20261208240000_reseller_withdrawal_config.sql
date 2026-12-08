-- Reseller programme phase 8: withdrawal configuration + ledger-backed
-- withdrawal flow.
--
-- CONFIG STORAGE: the shop's existing key/value table `site_settings`
-- (same table/pattern as whatsapp_number and the manual payment
-- numbers — public SELECT, admin upsert) gains four keys:
--   reseller_withdrawal_min_amount   default '500'
--   reseller_withdrawal_fee_percent  default '0'
--   reseller_withdrawal_daily_limit  default '' (empty = unlimited)
--   reseller_withdrawal_methods      default 'bkash,nagad,rocket,bank'
-- The seed INSERTs below only fill keys that do not exist yet, so an
-- admin's saved values are never overwritten by re-running this file.
--
-- MONEY FLOW (all of it inside the two SECURITY DEFINER functions —
-- they are the ONLY writers of withdrawal ledger rows):
--   request_withdrawal  → reseller_withdrawals row (status 'pending',
--                         has_ledger_hold = true) + withdrawal_hold
--                         ledger row (−gross amount). The fee is NOT
--                         taken at request time; fee_amount/net_amount
--                         are recorded on the row so everyone can see
--                         what will be paid out.
--   review 'approve'    → status 'approved'. No ledger movement (the
--                         hold already reserves the money).
--   review 'paid'       → status 'paid' + TrxID + processed_at, plus a
--                         withdrawal_paid ledger row with amount 0 as
--                         the audit marker (the hold already deducted
--                         the gross amount — paying out must not
--                         deduct twice). The shop keeps the fee: of
--                         the held gross amount only net_amount is
--                         sent, and fee_amount is never released back.
--   review 'reject'     → status 'rejected' + rejection_reason
--                         (required) + withdrawal_release ledger row
--                         (+gross amount) returning the hold in full.
--
-- AVAILABLE BALANCE (the DB mirrors the dashboard's definition exactly):
--   earned   = SUM(reseller_commissions.commission_amount)
--            + SUM(reseller_credits.amount)
--   ledger   = SUM(reseller_wallet_transactions.amount)
--   available = earned + ledger
--               − SUM(amount of withdrawals with status 'paid'
--                     AND has_ledger_hold = false)
--               − SUM(amount of withdrawals with status
--                     'pending'/'approved' AND has_ledger_hold = false)
-- Rows WITH a ledger hold are excluded from the two legacy sums because
-- the hold/release/paid rows already account for them in the ledger —
-- counting both would deduct every new withdrawal twice. Legacy rows
-- (created before this phase, has_ledger_hold = false) keep working
-- exactly as before, and reviewing one posts NO ledger rows.
--
-- The reseller INSERT policy on reseller_withdrawals is dropped:
-- request_withdrawal (SECURITY DEFINER, bypasses RLS) becomes the only
-- way to create a withdrawal, so no un-held row can ever be created
-- directly from the client.

-- ---------------------------------------------------------------------
-- 0. site_settings must exist. The frontend (src/lib/siteSettings.ts)
--    has read key/value rows from it since the Lovable era, but the
--    table was never created in this project's own database — reads
--    silently fell back to hardcoded defaults. Create it here (admin
--    write, public read, matching how the code uses it) so the
--    withdrawal config keys below have a home — and so the existing
--    whatsapp_number / payment_* settings start working for real.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.site_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL UNIQUE,
  value TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Anyone can read site settings" ON public.site_settings;
CREATE POLICY "Anyone can read site settings" ON public.site_settings
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins can manage site settings" ON public.site_settings;
CREATE POLICY "Admins can manage site settings" ON public.site_settings
  FOR ALL USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- ---------------------------------------------------------------------
-- 1. Config seed (never overwrites an admin's saved values)
-- ---------------------------------------------------------------------
INSERT INTO public.site_settings (key, value) VALUES
  ('reseller_withdrawal_min_amount', '500'),
  ('reseller_withdrawal_fee_percent', '0'),
  ('reseller_withdrawal_daily_limit', ''),
  ('reseller_withdrawal_methods', 'bkash,nagad,rocket,bank')
ON CONFLICT (key) DO NOTHING;

-- ---------------------------------------------------------------------
-- 2. New columns on reseller_withdrawals (all idempotent)
-- ---------------------------------------------------------------------
ALTER TABLE public.reseller_withdrawals
  ADD COLUMN IF NOT EXISTS fee_amount NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE public.reseller_withdrawals
  ADD COLUMN IF NOT EXISTS net_amount NUMERIC;
ALTER TABLE public.reseller_withdrawals
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
-- transaction_id is written by the admin UI today but was never added
-- by a migration in this repo — add it so the schema is self-contained.
ALTER TABLE public.reseller_withdrawals
  ADD COLUMN IF NOT EXISTS transaction_id TEXT;
ALTER TABLE public.reseller_withdrawals
  ADD COLUMN IF NOT EXISTS has_ledger_hold BOOLEAN NOT NULL DEFAULT false;

-- Withdrawals are created only through request_withdrawal from now on.
DROP POLICY IF EXISTS "Resellers can create withdrawals" ON public.reseller_withdrawals;

-- ---------------------------------------------------------------------
-- 3. Config reader (internal helper for the two functions below)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reseller_withdrawal_setting(p_key TEXT)
RETURNS TEXT
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT value FROM public.site_settings WHERE key = p_key;
$$;

-- ---------------------------------------------------------------------
-- 4. request_withdrawal — the only way a reseller creates a withdrawal
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.request_withdrawal(
  p_amount NUMERIC,
  p_method TEXT,
  p_account_number TEXT
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_min NUMERIC;
  v_fee_percent NUMERIC;
  v_daily_limit NUMERIC;
  v_methods TEXT[];
  v_earned NUMERIC;
  v_ledger NUMERIC;
  v_available NUMERIC;
  v_today NUMERIC;
  v_fee NUMERIC;
  v_id UUID;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'লগইন করা নেই — আবার লগইন করুন';
  END IF;

  -- Caller must be an active reseller: the dashboard gate is the
  -- 'reseller' role (suspend/deactivate removes it in phase 2), and if
  -- a registration row exists it must currently be approved.
  IF NOT public.has_role(v_uid, 'reseller') THEN
    RAISE EXCEPTION 'শুধুমাত্র অনুমোদিত রিসেলাররা উত্তোলনের আবেদন করতে পারবেন';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.reseller_registrations
    WHERE user_id = v_uid AND status <> 'approved'
  ) THEN
    RAISE EXCEPTION 'আপনার রিসেলার অ্যাকাউন্ট বর্তমানে সক্রিয় নয়';
  END IF;

  -- Config (with the documented defaults if a key is somehow absent).
  v_min := COALESCE(NULLIF(public.reseller_withdrawal_setting('reseller_withdrawal_min_amount'), '')::NUMERIC, 500);
  v_fee_percent := COALESCE(NULLIF(public.reseller_withdrawal_setting('reseller_withdrawal_fee_percent'), '')::NUMERIC, 0);
  v_daily_limit := NULLIF(public.reseller_withdrawal_setting('reseller_withdrawal_daily_limit'), '')::NUMERIC;
  v_methods := string_to_array(
    COALESCE(NULLIF(public.reseller_withdrawal_setting('reseller_withdrawal_methods'), ''), 'bkash,nagad,rocket,bank'),
    ','
  );

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'সঠিক পরিমাণ লিখুন';
  END IF;
  IF p_amount < v_min THEN
    RAISE EXCEPTION 'সর্বনিম্ন উত্তোলনের পরিমাণ ৳%', v_min;
  END IF;
  IF p_method IS NULL OR NOT (lower(p_method) = ANY (v_methods)) THEN
    RAISE EXCEPTION 'এই মাধ্যমে উত্তোলন করা যাবে না';
  END IF;
  IF p_account_number IS NULL OR length(trim(p_account_number)) < 3 THEN
    RAISE EXCEPTION 'অ্যাকাউন্ট নম্বর / বিবরণ দিন';
  END IF;

  -- Daily limit: today's (Asia/Dhaka) non-rejected withdrawals,
  -- including ones already paid today — a paid payout still left the
  -- account today.
  IF v_daily_limit IS NOT NULL THEN
    SELECT COALESCE(SUM(amount), 0) INTO v_today
    FROM public.reseller_withdrawals
    WHERE reseller_id = v_uid
      AND status <> 'rejected'
      AND (requested_at AT TIME ZONE 'Asia/Dhaka')::date
          = (now() AT TIME ZONE 'Asia/Dhaka')::date;
    IF v_today + p_amount > v_daily_limit THEN
      RAISE EXCEPTION 'দৈনিক উত্তোলনের সীমা ৳% — আজ ইতিমধ্যে ৳% এর আবেদন হয়েছে', v_daily_limit, v_today;
    END IF;
  END IF;

  -- Available balance — the dashboard's definition (see header).
  SELECT COALESCE(SUM(commission_amount), 0) INTO v_earned
  FROM public.reseller_commissions WHERE reseller_id = v_uid;
  SELECT v_earned + COALESCE(SUM(amount), 0) INTO v_earned
  FROM public.reseller_credits WHERE reseller_id = v_uid;
  SELECT COALESCE(SUM(amount), 0) INTO v_ledger
  FROM public.reseller_wallet_transactions WHERE reseller_id = v_uid;

  v_available := v_earned + v_ledger
    - (SELECT COALESCE(SUM(amount), 0) FROM public.reseller_withdrawals
       WHERE reseller_id = v_uid AND status = 'paid' AND NOT has_ledger_hold)
    - (SELECT COALESCE(SUM(amount), 0) FROM public.reseller_withdrawals
       WHERE reseller_id = v_uid AND status IN ('pending', 'approved') AND NOT has_ledger_hold);

  IF p_amount > v_available THEN
    RAISE EXCEPTION 'অপর্যাপ্ত ব্যালেন্স — আপনার উত্তোলনযোগ্য ব্যালেন্স ৳%', v_available;
  END IF;

  v_fee := ROUND(p_amount * v_fee_percent / 100, 2);

  INSERT INTO public.reseller_withdrawals
    (reseller_id, amount, status, payment_method, payment_details,
     fee_amount, net_amount, has_ledger_hold)
  VALUES
    (v_uid, p_amount, 'pending', lower(p_method), trim(p_account_number),
     v_fee, p_amount - v_fee, true)
  RETURNING id INTO v_id;

  INSERT INTO public.reseller_wallet_transactions
    (reseller_id, type, amount, balance_after, reference_type, reference_id, note)
  VALUES
    (v_uid, 'withdrawal_hold', -p_amount, v_ledger - p_amount,
     'withdrawal', v_id,
     'উত্তোলন হোল্ড — ' || lower(p_method) || ' ' || trim(p_account_number));

  RETURN v_id;
END;
$$;

-- ---------------------------------------------------------------------
-- 5. review_withdrawal — admin approve / reject / mark-paid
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
    RETURN 'paid';
  END IF;

  RAISE EXCEPTION 'unknown action: %', p_action;
END;
$$;
