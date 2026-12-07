
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS shop_name text;

CREATE OR REPLACE VIEW public.reseller_shops 
WITH (security_invoker = false) AS
SELECT user_id, shop_name
FROM public.profiles
WHERE shop_name IS NOT NULL AND shop_name <> '';

GRANT SELECT ON public.reseller_shops TO anon, authenticated;
