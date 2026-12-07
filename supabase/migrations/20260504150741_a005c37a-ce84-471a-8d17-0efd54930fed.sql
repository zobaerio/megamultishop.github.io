
DROP VIEW IF EXISTS public.reseller_shops;

CREATE VIEW public.reseller_shops 
WITH (security_invoker = true) AS
SELECT user_id, shop_name
FROM public.profiles
WHERE shop_name IS NOT NULL AND shop_name <> '';

GRANT SELECT ON public.reseller_shops TO anon, authenticated;

CREATE POLICY "Public can view reseller shop names"
ON public.profiles
FOR SELECT
TO anon, authenticated
USING (shop_name IS NOT NULL AND shop_name <> '');
