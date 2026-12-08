-- Main roadmap step 12: delivery & logistics — district-based
-- delivery charges, estimated delivery dates, manual courier
-- tracking numbers. (Courier API auto-booking is deliberately NOT
-- here: it needs the owner's Steadfast/Pathao merchant accounts.
-- The seams for it are orders.courier_name /
-- orders.courier_tracking_number below and the admin Courier editor.)
--
-- WHAT THIS ADDS
--   1. delivery_zones + delivery_districts: admin-editable config.
--      Every district of Bangladesh (all 64, seeded below) belongs
--      to one zone; a zone carries the delivery charge, the ETA
--      window in days, and `city_key` — the legacy orders.city value
--      ('dhaka' / 'outside-dhaka') that zone maps to, so every
--      existing reader of orders.city (invoice label, admin list,
--      reseller orders, analytics) keeps working unchanged.
--   2. orders gains: district (the customer's chosen district name),
--      courier_name + courier_tracking_number (typed in by the admin
--      after handing the parcel to a courier), and
--      estimated_delivery_from / estimated_delivery_to — a DATE
--      snapshot taken at checkout from the zone's ETA window, so a
--      later config edit never rewrites the estimate a customer was
--      shown. These are estimates, always labelled আনুমানিক in the UI.
--
-- SEEDED DEFAULTS = the shop's long-standing facts (Shipping Policy
-- page): Dhaka ৳100, outside Dhaka ৳150; ETA 2–3 days inside Dhaka,
-- 3–5 working days outside. Only the Dhaka DISTRICT sits in the
-- Dhaka zone (today's checkout charged by city, and "Dhaka" meant
-- the district). The admin can re-assign any district to any zone
-- and edit every charge/ETA in Admin → Delivery — nothing here is
-- a promise, it is starting config.
--
-- FAIL-SOFT: the storefront reads these tables with the step 9/10/11
-- pattern — if this migration has not been applied, Checkout keeps
-- today's exact two-button Dhaka/Outside selector and flat
-- ৳100/৳150 charges, and order display simply has no district /
-- courier / ETA snapshot (legacy orders fall back to an ETA computed
-- from created_at + the same default windows).

-- ---------------------------------------------------------------------
-- 1. Zones + districts
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.delivery_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,             -- Bengali display name, e.g. 'ঢাকা'
  name_en TEXT,                   -- e.g. 'Dhaka'
  city_key TEXT NOT NULL DEFAULT 'outside-dhaka'
    CHECK (city_key IN ('dhaka', 'outside-dhaka')),
  charge NUMERIC NOT NULL CHECK (charge >= 0),
  eta_min_days INTEGER NOT NULL CHECK (eta_min_days >= 0),
  eta_max_days INTEGER NOT NULL CHECK (eta_max_days >= eta_min_days),
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.delivery_districts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL UNIQUE,      -- English name, e.g. 'Chattogram'
  name_bn TEXT,                   -- e.g. 'চট্টগ্রাম'
  zone_id UUID REFERENCES public.delivery_zones(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS delivery_districts_zone_idx
  ON public.delivery_districts (zone_id);

ALTER TABLE public.delivery_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_districts ENABLE ROW LEVEL SECURITY;

-- Checkout is guest-facing: anyone may read ACTIVE zones/districts
-- (charges and ETAs are public shop facts, shown before ordering).
DROP POLICY IF EXISTS delivery_zones_public_select ON public.delivery_zones;
CREATE POLICY delivery_zones_public_select ON public.delivery_zones
  FOR SELECT USING (is_active = true);
DROP POLICY IF EXISTS delivery_zones_admin_all ON public.delivery_zones;
CREATE POLICY delivery_zones_admin_all ON public.delivery_zones
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS delivery_districts_public_select ON public.delivery_districts;
CREATE POLICY delivery_districts_public_select ON public.delivery_districts
  FOR SELECT USING (is_active = true);
DROP POLICY IF EXISTS delivery_districts_admin_all ON public.delivery_districts;
CREATE POLICY delivery_districts_admin_all ON public.delivery_districts
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

DROP TRIGGER IF EXISTS trg_delivery_zones_updated_at ON public.delivery_zones;
CREATE TRIGGER trg_delivery_zones_updated_at
BEFORE UPDATE ON public.delivery_zones
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_delivery_districts_updated_at ON public.delivery_districts;
CREATE TRIGGER trg_delivery_districts_updated_at
BEFORE UPDATE ON public.delivery_districts
FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Seed the two zones matching today's facts (idempotent).
INSERT INTO public.delivery_zones (name, name_en, city_key, charge, eta_min_days, eta_max_days, sort_order)
SELECT 'ঢাকা', 'Dhaka', 'dhaka', 100, 2, 3, 1
WHERE NOT EXISTS (SELECT 1 FROM public.delivery_zones WHERE city_key = 'dhaka');

INSERT INTO public.delivery_zones (name, name_en, city_key, charge, eta_min_days, eta_max_days, sort_order)
SELECT 'ঢাকার বাইরে', 'Outside Dhaka', 'outside-dhaka', 150, 3, 5, 2
WHERE NOT EXISTS (SELECT 1 FROM public.delivery_zones WHERE city_key = 'outside-dhaka');

-- Seed all 64 districts of Bangladesh. Dhaka district → Dhaka zone;
-- the other 63 → Outside Dhaka zone (admin can re-assign).
INSERT INTO public.delivery_districts (name, name_bn, zone_id, sort_order)
SELECT v.name, v.name_bn, z.id, v.ord
FROM (VALUES
  ('Bagerhat', 'বাগেরহাট', 'outside-dhaka', 1),
  ('Bandarban', 'বান্দরবান', 'outside-dhaka', 2),
  ('Barguna', 'বরগুনা', 'outside-dhaka', 3),
  ('Barishal', 'বরিশাল', 'outside-dhaka', 4),
  ('Bhola', 'ভোলা', 'outside-dhaka', 5),
  ('Bogura', 'বগুড়া', 'outside-dhaka', 6),
  ('Brahmanbaria', 'ব্রাহ্মণবাড়িয়া', 'outside-dhaka', 7),
  ('Chandpur', 'চাঁদপুর', 'outside-dhaka', 8),
  ('Chapai Nawabganj', 'চাঁপাইনবাবগঞ্জ', 'outside-dhaka', 9),
  ('Chattogram', 'চট্টগ্রাম', 'outside-dhaka', 10),
  ('Chuadanga', 'চুয়াডাঙ্গা', 'outside-dhaka', 11),
  ('Cox''s Bazar', 'কক্সবাজার', 'outside-dhaka', 12),
  ('Cumilla', 'কুমিল্লা', 'outside-dhaka', 13),
  ('Dhaka', 'ঢাকা', 'dhaka', 14),
  ('Dinajpur', 'দিনাজপুর', 'outside-dhaka', 15),
  ('Faridpur', 'ফরিদপুর', 'outside-dhaka', 16),
  ('Feni', 'ফেনী', 'outside-dhaka', 17),
  ('Gaibandha', 'গাইবান্ধা', 'outside-dhaka', 18),
  ('Gazipur', 'গাজীপুর', 'outside-dhaka', 19),
  ('Gopalganj', 'গোপালগঞ্জ', 'outside-dhaka', 20),
  ('Habiganj', 'হবিগঞ্জ', 'outside-dhaka', 21),
  ('Jamalpur', 'জামালপুর', 'outside-dhaka', 22),
  ('Jashore', 'যশোর', 'outside-dhaka', 23),
  ('Jhalokati', 'ঝালকাঠি', 'outside-dhaka', 24),
  ('Jhenaidah', 'ঝিনাইদহ', 'outside-dhaka', 25),
  ('Joypurhat', 'জয়পুরহাট', 'outside-dhaka', 26),
  ('Khagrachari', 'খাগড়াছড়ি', 'outside-dhaka', 27),
  ('Khulna', 'খুলনা', 'outside-dhaka', 28),
  ('Kishoreganj', 'কিশোরগঞ্জ', 'outside-dhaka', 29),
  ('Kurigram', 'কুড়িগ্রাম', 'outside-dhaka', 30),
  ('Kushtia', 'কুষ্টিয়া', 'outside-dhaka', 31),
  ('Lakshmipur', 'লক্ষ্মীপুর', 'outside-dhaka', 32),
  ('Lalmonirhat', 'লালমনিরহাট', 'outside-dhaka', 33),
  ('Madaripur', 'মাদারীপুর', 'outside-dhaka', 34),
  ('Magura', 'মাগুরা', 'outside-dhaka', 35),
  ('Manikganj', 'মানিকগঞ্জ', 'outside-dhaka', 36),
  ('Meherpur', 'মেহেরপুর', 'outside-dhaka', 37),
  ('Moulvibazar', 'মৌলভীবাজার', 'outside-dhaka', 38),
  ('Munshiganj', 'মুন্সীগঞ্জ', 'outside-dhaka', 39),
  ('Mymensingh', 'ময়মনসিংহ', 'outside-dhaka', 40),
  ('Naogaon', 'নওগাঁ', 'outside-dhaka', 41),
  ('Narail', 'নড়াইল', 'outside-dhaka', 42),
  ('Narayanganj', 'নারায়ণগঞ্জ', 'outside-dhaka', 43),
  ('Narsingdi', 'নরসিংদী', 'outside-dhaka', 44),
  ('Natore', 'নাটোর', 'outside-dhaka', 45),
  ('Netrokona', 'নেত্রকোণা', 'outside-dhaka', 46),
  ('Nilphamari', 'নীলফামারী', 'outside-dhaka', 47),
  ('Noakhali', 'নোয়াখালী', 'outside-dhaka', 48),
  ('Pabna', 'পাবনা', 'outside-dhaka', 49),
  ('Panchagarh', 'পঞ্চগড়', 'outside-dhaka', 50),
  ('Patuakhali', 'পটুয়াখালী', 'outside-dhaka', 51),
  ('Pirojpur', 'পিরোজপুর', 'outside-dhaka', 52),
  ('Rajbari', 'রাজবাড়ী', 'outside-dhaka', 53),
  ('Rajshahi', 'রাজশাহী', 'outside-dhaka', 54),
  ('Rangamati', 'রাঙ্গামাটি', 'outside-dhaka', 55),
  ('Rangpur', 'রংপুর', 'outside-dhaka', 56),
  ('Satkhira', 'সাতক্ষীরা', 'outside-dhaka', 57),
  ('Shariatpur', 'শরীয়তপুর', 'outside-dhaka', 58),
  ('Sherpur', 'শেরপুর', 'outside-dhaka', 59),
  ('Sirajganj', 'সিরাজগঞ্জ', 'outside-dhaka', 60),
  ('Sunamganj', 'সুনামগঞ্জ', 'outside-dhaka', 61),
  ('Sylhet', 'সিলেট', 'outside-dhaka', 62),
  ('Tangail', 'টাঙ্গাইল', 'outside-dhaka', 63),
  ('Thakurgaon', 'ঠাকুরগাঁও', 'outside-dhaka', 64)
) AS v(name, name_bn, city_key, ord)
JOIN public.delivery_zones z ON z.city_key = v.city_key
ON CONFLICT (name) DO NOTHING;

-- ---------------------------------------------------------------------
-- 2. Orders: district, courier tracking, ETA snapshot
-- ---------------------------------------------------------------------
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS district TEXT;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS courier_name TEXT;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS courier_tracking_number TEXT;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS estimated_delivery_from DATE;
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS estimated_delivery_to DATE;
