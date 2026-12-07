ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS product_type text NOT NULL DEFAULT 'internal',
  ADD COLUMN IF NOT EXISTS source_platform text,
  ADD COLUMN IF NOT EXISTS source_domain text,
  ADD COLUMN IF NOT EXISTS source_url text,
  ADD COLUMN IF NOT EXISTS canonical_url text,
  ADD COLUMN IF NOT EXISTS external_product_id text,
  ADD COLUMN IF NOT EXISTS external_seller text,
  ADD COLUMN IF NOT EXISTS external_category text,
  ADD COLUMN IF NOT EXISTS external_price numeric,
  ADD COLUMN IF NOT EXISTS external_currency text,
  ADD COLUMN IF NOT EXISTS affiliate_url text,
  ADD COLUMN IF NOT EXISTS button_text text,
  ADD COLUMN IF NOT EXISTS brand text,
  ADD COLUMN IF NOT EXISTS sku text,
  ADD COLUMN IF NOT EXISTS variations jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS import_method text,
  ADD COLUMN IF NOT EXISTS import_status text,
  ADD COLUMN IF NOT EXISTS imported_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_synced_at timestamptz;

CREATE INDEX IF NOT EXISTS products_product_type_idx ON public.products (product_type);
CREATE INDEX IF NOT EXISTS products_source_platform_idx ON public.products (source_platform);
CREATE UNIQUE INDEX IF NOT EXISTS products_canonical_url_uidx ON public.products (canonical_url) WHERE canonical_url IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.external_clicks (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  product_id uuid REFERENCES public.products(id) ON DELETE CASCADE,
  source_platform text,
  device_type text,
  referrer text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT INSERT ON public.external_clicks TO anon;
GRANT SELECT, INSERT ON public.external_clicks TO authenticated;
GRANT ALL ON public.external_clicks TO service_role;
ALTER TABLE public.external_clicks ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can record external clicks"
  ON public.external_clicks FOR INSERT TO anon, authenticated WITH CHECK (true);
CREATE POLICY "Admins can view external clicks"
  ON public.external_clicks FOR SELECT TO authenticated USING (public.has_admin_access(auth.uid()));

CREATE TABLE IF NOT EXISTS public.marketplace_platforms (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name text NOT NULL,
  domain text NOT NULL UNIQUE,
  logo_url text,
  is_active boolean NOT NULL DEFAULT true,
  api_enabled boolean NOT NULL DEFAULT false,
  feed_enabled boolean NOT NULL DEFAULT false,
  metadata_enabled boolean NOT NULL DEFAULT true,
  manual_enabled boolean NOT NULL DEFAULT true,
  affiliate_enabled boolean NOT NULL DEFAULT true,
  default_button_text text,
  created_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.marketplace_platforms TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.marketplace_platforms TO authenticated;
GRANT ALL ON public.marketplace_platforms TO service_role;
ALTER TABLE public.marketplace_platforms ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Platforms are publicly readable"
  ON public.marketplace_platforms FOR SELECT USING (true);
CREATE POLICY "Admins manage platforms"
  ON public.marketplace_platforms FOR ALL TO authenticated
  USING (public.has_admin_access(auth.uid()))
  WITH CHECK (public.has_admin_access(auth.uid()));

INSERT INTO public.marketplace_platforms (name, domain, default_button_text)
VALUES
  ('Daraz', 'daraz.com.bd', 'Buy on Daraz'),
  ('Amazon', 'amazon.com', 'Buy on Amazon'),
  ('AliExpress', 'aliexpress.com', 'Buy on AliExpress'),
  ('eBay', 'ebay.com', 'View on eBay'),
  ('Etsy', 'etsy.com', 'Buy on Etsy'),
  ('Walmart', 'walmart.com', 'Buy on Walmart')
ON CONFLICT (domain) DO NOTHING;