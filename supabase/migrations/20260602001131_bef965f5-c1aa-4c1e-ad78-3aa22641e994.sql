-- Speed up tracking ID and product name autocomplete searches
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Case-insensitive prefix/substring lookup for tracking IDs
CREATE INDEX IF NOT EXISTS idx_orders_tracking_id_trgm
  ON public.orders USING gin (tracking_id gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_orders_tracking_id_lower
  ON public.orders (lower(tracking_id));

-- Fast ILIKE on product names
CREATE INDEX IF NOT EXISTS idx_products_name_trgm
  ON public.products USING gin (name gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_products_slug
  ON public.products (slug);