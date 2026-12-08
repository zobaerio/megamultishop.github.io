-- Main roadmap step 10: product-page extras.
--
-- Audit basis (feature-audit-chatgpt-roadmap.md §2 "Product Management"):
-- Product video ❌, Specifications table ❌, Tags ❌, Warranty ❌,
-- Return policy per product ❌, Frequently Bought Together ❌,
-- Product Comparison ❌, Quick View ❌. Build order item 10 is
-- "Product extras: video, specifications, tags, warranty/return info
-- per product, Frequently Bought Together, Quick View, product
-- comparison".
--
-- EXISTING STATE (verified against generated types + migrations):
-- products has NO video_url / specifications / tags / warranty
-- columns. The new columns are all nullable / defaulted, so every
-- existing product simply renders without the new sections until an
-- admin fills them in — nothing is backfilled and no fake specs,
-- tags or warranty claims are invented for the ~6,000 imported
-- products.
--
--   * video_url       — YouTube or direct mp4/webm URL, shown as an
--                       extra slide in the ProductDetail gallery.
--   * specifications  — JSONB array of {"label": "...", "value": "..."}
--                       rows, edited in the admin product form and
--                       rendered as a spec table on ProductDetail.
--   * tags            — TEXT[] of free-form tags; chips on
--                       ProductDetail link to /products?tag=<tag>.
--   * warranty_info   — per-product warranty text (override). When
--                       NULL the detail page makes NO warranty claim.
--   * return_info     — per-product return text (override). When NULL
--                       the shop-wide 7-day policy text is shown.
--
-- FREQUENTLY BOUGHT TOGETHER: order_items RLS only lets a user read
-- their OWN order items, so the storefront cannot compute real
-- co-purchase counts client-side. The SECURITY DEFINER function below
-- exposes ONLY aggregates (product_id + number of shared orders) —
-- no customer, order or price data leaves through it. Cancelled /
-- returned / refunded orders are excluded so the signal reflects
-- completed purchases. The UI requires >= 2 shared orders before it
-- calls anything "frequently bought together"; below that it falls
-- back to same-category popular products, honestly labelled.

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS video_url TEXT,
  ADD COLUMN IF NOT EXISTS specifications JSONB,
  ADD COLUMN IF NOT EXISTS tags TEXT[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS warranty_info TEXT,
  ADD COLUMN IF NOT EXISTS return_info TEXT;

-- Tag lookups from the shop page filter.
CREATE INDEX IF NOT EXISTS products_tags_gin_idx
  ON public.products USING GIN (tags);

CREATE OR REPLACE FUNCTION public.frequently_bought_together(
  p_product_id UUID,
  p_limit INTEGER DEFAULT 4
)
RETURNS TABLE (product_id UUID, co_orders BIGINT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT oi2.product_id, COUNT(DISTINCT oi2.order_id) AS co_orders
  FROM public.order_items oi1
  JOIN public.order_items oi2
    ON oi2.order_id = oi1.order_id
   AND oi2.product_id IS NOT NULL
   AND oi2.product_id <> oi1.product_id
  JOIN public.orders o
    ON o.id = oi1.order_id
   AND o.order_status NOT IN ('cancelled', 'returned', 'refunded')
  WHERE oi1.product_id = p_product_id
  GROUP BY oi2.product_id
  ORDER BY co_orders DESC
  LIMIT GREATEST(1, LEAST(COALESCE(p_limit, 4), 20));
$$;

REVOKE ALL ON FUNCTION public.frequently_bought_together(UUID, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.frequently_bought_together(UUID, INTEGER) TO anon, authenticated;
