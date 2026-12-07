-- Tighten order insert policies - require that the fields are filled
DROP POLICY IF EXISTS "Anyone can create orders" ON public.orders;
CREATE POLICY "Anyone can create orders" ON public.orders
  FOR INSERT
  WITH CHECK (
    full_name IS NOT NULL AND full_name != '' AND
    phone IS NOT NULL AND phone != '' AND
    address IS NOT NULL AND address != ''
  );

DROP POLICY IF EXISTS "Anyone can create order items" ON public.order_items;
CREATE POLICY "Anyone can create order items" ON public.order_items
  FOR INSERT
  WITH CHECK (
    product_name IS NOT NULL AND product_name != '' AND
    quantity > 0
  );
