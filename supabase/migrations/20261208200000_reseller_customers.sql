-- Reseller programme phase 5: customer CRM.
--
-- Each reseller keeps their own customer book: name, phone, address,
-- district/city and notes, with the customer's referral orders (matched by
-- phone) shown in the dashboard. Data is strictly per-reseller — a reseller
-- never sees another reseller's customers (RLS on reseller_id = auth.uid()).
--
-- Duplicate detection: a reseller cannot have two customers with the same
-- phone number. The frontend normalises BD phone numbers to 01XXXXXXXXX
-- before insert/update (strips spaces/dashes, converts +880/880 prefixes),
-- and the UNIQUE (reseller_id, phone) constraint below is the server-side
-- backstop. Two different resellers may each have the same phone — the
-- customer is theirs, not shared.

CREATE TABLE IF NOT EXISTS public.reseller_customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reseller_id UUID NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  address TEXT,
  city TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (reseller_id, phone)
);

CREATE INDEX IF NOT EXISTS reseller_customers_reseller_idx
  ON public.reseller_customers (reseller_id, created_at DESC);

ALTER TABLE public.reseller_customers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Resellers manage own customers" ON public.reseller_customers;
CREATE POLICY "Resellers manage own customers" ON public.reseller_customers
  FOR ALL USING (auth.uid() = reseller_id) WITH CHECK (auth.uid() = reseller_id);
DROP POLICY IF EXISTS "Admins can view all customers" ON public.reseller_customers;
CREATE POLICY "Admins can view all customers" ON public.reseller_customers
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

-- Keep updated_at honest on every edit.
CREATE OR REPLACE FUNCTION public.set_reseller_customers_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reseller_customers_updated_at ON public.reseller_customers;
CREATE TRIGGER trg_reseller_customers_updated_at
BEFORE UPDATE ON public.reseller_customers
FOR EACH ROW EXECUTE FUNCTION public.set_reseller_customers_updated_at();
