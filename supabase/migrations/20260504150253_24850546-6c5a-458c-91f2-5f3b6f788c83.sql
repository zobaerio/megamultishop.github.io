
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS shop_name text;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS reseller_id uuid;
CREATE INDEX IF NOT EXISTS idx_products_reseller_id ON public.products(reseller_id);

CREATE POLICY "Resellers can insert own products"
ON public.products
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = reseller_id AND has_role(auth.uid(), 'reseller'::app_role));

CREATE POLICY "Resellers can update own products"
ON public.products
FOR UPDATE
TO authenticated
USING (auth.uid() = reseller_id AND has_role(auth.uid(), 'reseller'::app_role));

CREATE POLICY "Resellers can delete own products"
ON public.products
FOR DELETE
TO authenticated
USING (auth.uid() = reseller_id AND has_role(auth.uid(), 'reseller'::app_role));
