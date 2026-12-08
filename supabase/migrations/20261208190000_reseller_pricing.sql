-- Reseller programme phase 4: catalog pricing — per-reseller custom prices
-- with a shop-price floor, full price history, and favorites.
--
-- Economics: the shop's payable price for a product is discount_price
-- (falling back to price). A reseller may set their own selling price for
-- their storefront/referral sales, but never below that floor — below-floor
-- selling would eat the shop's margin. Their profit on a sale is
-- custom_price - floor, realised when reseller orders land (phase 6).
-- The suggested price shown to resellers is products.price (the anchor).
-- products.base_price (the shop's buy cost) is never exposed to resellers.

CREATE TABLE IF NOT EXISTS public.reseller_prices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reseller_id UUID NOT NULL,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  custom_price NUMERIC NOT NULL CHECK (custom_price > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (reseller_id, product_id)
);

CREATE INDEX IF NOT EXISTS reseller_prices_reseller_idx
  ON public.reseller_prices (reseller_id, updated_at DESC);

ALTER TABLE public.reseller_prices ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Resellers manage own prices" ON public.reseller_prices;
CREATE POLICY "Resellers manage own prices" ON public.reseller_prices
  FOR ALL USING (auth.uid() = reseller_id) WITH CHECK (auth.uid() = reseller_id);
DROP POLICY IF EXISTS "Admins can view all prices" ON public.reseller_prices;
CREATE POLICY "Admins can view all prices" ON public.reseller_prices
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

CREATE TABLE IF NOT EXISTS public.reseller_price_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reseller_id UUID NOT NULL,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  old_price NUMERIC,
  new_price NUMERIC,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS reseller_price_history_lookup_idx
  ON public.reseller_price_history (reseller_id, product_id, created_at DESC);

ALTER TABLE public.reseller_price_history ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Resellers view own price history" ON public.reseller_price_history;
CREATE POLICY "Resellers view own price history" ON public.reseller_price_history
  FOR SELECT USING (auth.uid() = reseller_id);
DROP POLICY IF EXISTS "Admins view all price history" ON public.reseller_price_history;
CREATE POLICY "Admins view all price history" ON public.reseller_price_history
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

-- Floor enforcement: custom price may not go below the shop's payable price.
CREATE OR REPLACE FUNCTION public.enforce_reseller_price_floor()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  v_floor NUMERIC;
BEGIN
  SELECT COALESCE(discount_price, price) INTO v_floor
  FROM public.products WHERE id = NEW.product_id;
  IF v_floor IS NULL THEN
    RAISE EXCEPTION 'product not found';
  END IF;
  IF NEW.custom_price < v_floor THEN
    RAISE EXCEPTION 'custom price % is below the minimum selling price %', NEW.custom_price, v_floor;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reseller_price_floor ON public.reseller_prices;
CREATE TRIGGER trg_reseller_price_floor
BEFORE INSERT OR UPDATE ON public.reseller_prices
FOR EACH ROW EXECUTE FUNCTION public.enforce_reseller_price_floor();

-- Append-only history for every price change (insert / update / delete).
CREATE OR REPLACE FUNCTION public.log_reseller_price_change()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.reseller_price_history (reseller_id, product_id, old_price, new_price)
    VALUES (NEW.reseller_id, NEW.product_id, NULL, NEW.custom_price);
  ELSIF TG_OP = 'UPDATE' AND NEW.custom_price IS DISTINCT FROM OLD.custom_price THEN
    INSERT INTO public.reseller_price_history (reseller_id, product_id, old_price, new_price)
    VALUES (NEW.reseller_id, NEW.product_id, OLD.custom_price, NEW.custom_price);
  ELSIF TG_OP = 'DELETE' THEN
    INSERT INTO public.reseller_price_history (reseller_id, product_id, old_price, new_price)
    VALUES (OLD.reseller_id, OLD.product_id, OLD.custom_price, NULL);
  END IF;
  RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS trg_reseller_price_history ON public.reseller_prices;
CREATE TRIGGER trg_reseller_price_history
AFTER INSERT OR UPDATE OR DELETE ON public.reseller_prices
FOR EACH ROW EXECUTE FUNCTION public.log_reseller_price_change();

-- Favorites: a reseller's saved products from the catalog.
CREATE TABLE IF NOT EXISTS public.reseller_favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reseller_id UUID NOT NULL,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (reseller_id, product_id)
);

ALTER TABLE public.reseller_favorites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Resellers manage own favorites" ON public.reseller_favorites;
CREATE POLICY "Resellers manage own favorites" ON public.reseller_favorites
  FOR ALL USING (auth.uid() = reseller_id) WITH CHECK (auth.uid() = reseller_id);
