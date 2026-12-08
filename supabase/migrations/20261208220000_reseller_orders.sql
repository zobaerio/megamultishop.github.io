-- Reseller programme phase 6: reseller orders.
--
-- A reseller can place a real order on behalf of a customer (walk-in /
-- phone orders) at their own selling price — their custom price from
-- reseller_prices (phase 4), falling back to the shop floor price
-- COALESCE(products.discount_price, products.price). Reseller orders are
-- ordinary rows in orders/order_items so they flow through the existing
-- admin fulfilment, the step-5 stock-deduction triggers, invoices and
-- order tracking exactly like customer checkout orders.
--
-- orders.reseller_id marks who placed the order (NULL = normal customer
-- checkout). order_items.reseller_profit stores the reseller's profit for
-- that line: (unit selling price - unit floor price) * quantity. The
-- wallet ledger (phase 7) will credit from these rows; profit on
-- cancelled/returned orders is excluded by status at read time, never
-- by mutating history.
--
-- RLS: existing policies stay untouched. Customer checkout inserts keep
-- working through "Anyone can create orders" (user_id may be NULL), and
-- "Users can view own orders" still covers account orders. The policies
-- below are purely additive: a reseller may insert an order stamped with
-- their own id, read their own reseller orders, and read/insert the
-- items of those orders.

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS reseller_id UUID;

ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS reseller_profit NUMERIC NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS orders_reseller_idx
  ON public.orders (reseller_id, created_at DESC);

DROP POLICY IF EXISTS "Resellers can create own reseller orders" ON public.orders;
CREATE POLICY "Resellers can create own reseller orders" ON public.orders
  FOR INSERT WITH CHECK (auth.uid() = reseller_id);

DROP POLICY IF EXISTS "Resellers can view own reseller orders" ON public.orders;
CREATE POLICY "Resellers can view own reseller orders" ON public.orders
  FOR SELECT USING (auth.uid() = reseller_id);

DROP POLICY IF EXISTS "Resellers can view own reseller order items" ON public.order_items;
CREATE POLICY "Resellers can view own reseller order items" ON public.order_items
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM public.orders
      WHERE orders.id = order_items.order_id
        AND orders.reseller_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Resellers can create own reseller order items" ON public.order_items;
CREATE POLICY "Resellers can create own reseller order items" ON public.order_items
  FOR INSERT WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.orders
      WHERE orders.id = order_items.order_id
        AND orders.reseller_id = auth.uid()
    )
  );
