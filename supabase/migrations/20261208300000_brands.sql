-- Main roadmap step 9: brand management + brand pages.
--
-- Audit basis (feature-audit-chatgpt-roadmap.md §3 "Category & Brand
-- Management"): Brand Management ❌, Brand logos ❌, Brand pages ❌,
-- Popular Brands ❌; §4 search: Brand Filter ❌. Build order item 9 is
-- simply "Brand management + brand pages" — no thresholds, seed data or
-- mechanics are specified, so this migration creates the structure
-- only and seeds NOTHING: the admin creates real brands from the new
-- Brands tab. No fake/demo brands.
--
-- EXISTING STATE: products.brand (TEXT, nullable) already exists (added
-- 20260821180119) and is written by the import dialog as free text.
-- ShopBase imports do not provide a brand, so it is NULL/empty for the
-- ~6,000 imported products. This migration KEEPS that column working
-- untouched and adds the structured side:
--   * public.brands — the managed brand list (name, slug, logo,
--     description, active flag, sort order).
--   * products.brand_id — nullable FK to brands, ON DELETE SET NULL.
-- The admin and reseller product forms write BOTH brand_id and the
-- brand name text (via the shared BrandSelect component), so anything
-- reading the legacy text column keeps working, while brand pages and
-- the shop brand filter key off brand_id. Products are NOT mass-
-- assigned a brand here — their brand is genuinely unknown; assignment
-- happens per product in the forms.

CREATE TABLE IF NOT EXISTS public.brands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  logo_url TEXT,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.brands ENABLE ROW LEVEL SECURITY;

-- Storefront reads: only active brands are public. (Admins additionally
-- match the admin FOR ALL policy below, so they also see inactive
-- brands — RLS policies are permissive/OR-ed.)
DROP POLICY IF EXISTS "Anyone can view active brands" ON public.brands;
CREATE POLICY "Anyone can view active brands" ON public.brands
  FOR SELECT USING (is_active = true);

DROP POLICY IF EXISTS "Admins can manage brands" ON public.brands;
CREATE POLICY "Admins can manage brands" ON public.brands
  FOR ALL USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- Keep updated_at fresh (function exists since the base migration).
DROP TRIGGER IF EXISTS update_brands_updated_at ON public.brands;
CREATE TRIGGER update_brands_updated_at
  BEFORE UPDATE ON public.brands
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Structured link from products to the managed brand list.
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS brand_id UUID REFERENCES public.brands(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS products_brand_id_idx
  ON public.products (brand_id)
  WHERE brand_id IS NOT NULL;
