
CREATE OR REPLACE FUNCTION public.set_product_shop_name()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.reseller_id IS NOT NULL THEN
    SELECT shop_name INTO NEW.shop_name FROM public.profiles WHERE user_id = NEW.reseller_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_set_product_shop_name ON public.products;
CREATE TRIGGER trg_set_product_shop_name
BEFORE INSERT OR UPDATE OF reseller_id ON public.products
FOR EACH ROW EXECUTE FUNCTION public.set_product_shop_name();

CREATE OR REPLACE FUNCTION public.sync_products_shop_name()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.shop_name IS DISTINCT FROM OLD.shop_name THEN
    UPDATE public.products SET shop_name = NEW.shop_name WHERE reseller_id = NEW.user_id;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_products_shop_name ON public.profiles;
CREATE TRIGGER trg_sync_products_shop_name
AFTER UPDATE OF shop_name ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.sync_products_shop_name();
