-- Reseller programme phase 12: tiers & reports.
--
-- Spec §16 (Tiers): "Bronze/Silver/Gold/Platinum/Diamond, configurable
-- requirements (monthly sales, completed orders, performance, standing)
-- and benefits (special pricing, discounts, promos, priority support,
-- exclusive products, campaigns). Admin-controlled; no promised benefits
-- without configured rules."
--
-- The spec names the five tiers but sets NO numeric thresholds and NO
-- bonus mechanic. So this migration seeds the five named tiers as pure
-- CONFIG rows with sensible default lifetime-sales thresholds the admin
-- can change at any time, commission_bonus_percent = 0 and perks = NULL
-- everywhere. Nothing here promises a reseller any benefit.
--
-- BONUS IS DELIBERATELY NOT WIRED INTO MONEY: this migration does NOT
-- touch handle_reseller_commission or the wallet triggers. A tier's
-- commission_bonus_percent is display/config only until the owner
-- confirms a bonus policy (which resellers, on which sales, paid when).
-- Applying bonuses is a separate, explicitly approved money change.
--
-- TIER BASIS — lifetime sales: SUM(orders.total) over every order
-- attributable to the reseller, i.e. reseller-placed orders (P6,
-- orders.reseller_id) OR referral orders (orders.referral_code = first
-- 8 chars of the reseller's user id), excluding orders whose sale was
-- undone (order_status cancelled / returned / refunded). A single OR
-- query means an order carrying both attributions counts once. Note
-- this differs deliberately from the admin centre's order count (P11),
-- which counts every attributed order regardless of status: the centre
-- shows activity, the tier measures completed sales.

CREATE TABLE IF NOT EXISTS public.reseller_tiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,               -- Bronze / Silver / Gold / Platinum / Diamond
  name_bn TEXT,                            -- ব্রোঞ্জ / সিলভার / …
  min_total_sales NUMERIC NOT NULL DEFAULT 0 CHECK (min_total_sales >= 0),
  commission_bonus_percent NUMERIC NOT NULL DEFAULT 0 CHECK (commission_bonus_percent >= 0 AND commission_bonus_percent <= 100),
  perks TEXT,                              -- admin-written benefit text; NULL = no configured benefits
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.reseller_tiers ENABLE ROW LEVEL SECURITY;

-- Tiers are display configuration (names + thresholds, no personal
-- data): readable by anyone, writable only by admins.
DROP POLICY IF EXISTS "Anyone can view reseller tiers" ON public.reseller_tiers;
CREATE POLICY "Anyone can view reseller tiers" ON public.reseller_tiers
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Admins can manage reseller tiers" ON public.reseller_tiers;
CREATE POLICY "Admins can manage reseller tiers" ON public.reseller_tiers
  FOR ALL USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Seed: the five spec-named tiers. Thresholds are DEFAULTS (admin
-- editable in the Reseller Tier Settings panel); bonus 0, perks NULL.
INSERT INTO public.reseller_tiers (name, name_bn, min_total_sales, commission_bonus_percent, perks, sort_order)
VALUES
  ('Bronze',   'ব্রোঞ্জ',   0,       0, NULL, 1),
  ('Silver',   'সিলভার',    50000,   0, NULL, 2),
  ('Gold',     'গোল্ড',     200000,  0, NULL, 3),
  ('Platinum', 'প্লাটিনাম', 500000,  0, NULL, 4),
  ('Diamond',  'ডায়মন্ড',  1000000, 0, NULL, 5)
ON CONFLICT (name) DO NOTHING;

-- ---------------------------------------------------------------------
-- Lifetime completed sales for one reseller (see TIER BASIS above).
-- SECURITY INVOKER (the default): the caller's own RLS view of orders
-- applies, exactly like the dashboard's own queries.
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reseller_lifetime_sales(p_user_id UUID)
RETURNS NUMERIC
LANGUAGE sql
STABLE
SET search_path = public
AS $$
  SELECT COALESCE(SUM(o.total), 0)
  FROM public.orders o
  WHERE (o.reseller_id = p_user_id OR o.referral_code = LEFT(p_user_id::text, 8))
    AND o.order_status NOT IN ('cancelled', 'returned', 'refunded');
$$;

-- ---------------------------------------------------------------------
-- Current tier + progress to the next tier for one reseller.
-- Returns no row when no active tier qualifies (only possible if the
-- admin deactivates every tier, including the 0-threshold one).
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.reseller_tier_status(p_user_id UUID)
RETURNS TABLE (
  lifetime_sales NUMERIC,
  tier_id UUID,
  tier_name TEXT,
  tier_name_bn TEXT,
  tier_min_sales NUMERIC,
  tier_bonus_percent NUMERIC,
  tier_perks TEXT,
  next_tier_name TEXT,
  next_tier_name_bn TEXT,
  next_tier_min_sales NUMERIC,
  sales_to_next NUMERIC
)
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  v_sales NUMERIC := public.reseller_lifetime_sales(p_user_id);
  v_cur public.reseller_tiers%ROWTYPE;
  v_next public.reseller_tiers%ROWTYPE;
BEGIN
  SELECT * INTO v_cur
  FROM public.reseller_tiers
  WHERE is_active AND min_total_sales <= v_sales
  ORDER BY min_total_sales DESC, sort_order DESC
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  SELECT * INTO v_next
  FROM public.reseller_tiers
  WHERE is_active AND min_total_sales > v_sales
  ORDER BY min_total_sales ASC, sort_order ASC
  LIMIT 1;

  lifetime_sales := v_sales;
  tier_id := v_cur.id;
  tier_name := v_cur.name;
  tier_name_bn := v_cur.name_bn;
  tier_min_sales := v_cur.min_total_sales;
  tier_bonus_percent := v_cur.commission_bonus_percent;
  tier_perks := v_cur.perks;
  next_tier_name := v_next.name;
  next_tier_name_bn := v_next.name_bn;
  next_tier_min_sales := v_next.min_total_sales;
  sales_to_next := CASE WHEN v_next.id IS NULL THEN NULL
                        ELSE v_next.min_total_sales - v_sales END;
  RETURN NEXT;
END;
$$;
