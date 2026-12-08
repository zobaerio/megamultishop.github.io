-- Roadmap step 5: inventory — auto stock deduction on order, low-stock
-- alerts in admin, stock history.
--
-- Design decisions (kept deliberately simple and safe):
-- * Deduction happens in the DB (triggers), not the client, so every order
--   path deducts the same way and a failed client cannot skip it.
-- * Order trigger deducts the exact quantity (stock may go negative on a
--   race/oversell — that is visible in the low-stock list instead of being
--   silently hidden by clamping). The checkout page re-checks fresh stock
--   before placing an order, so oversell should not happen in normal flow.
-- * Cancelling / returning an order restores its stock; re-activating a
--   cancelled/returned order deducts again. Refunded alone does NOT restore
--   (a refund without a return means the customer kept the product).
-- * NO backfill for orders placed before this migration: imported stock
--   values are placeholders (50 in stock / 0 out) and past fulfilment
--   happened outside the system, so deducting history could wrongly zero
--   products. Admin corrects stock from the Inventory tab instead.
-- * Manual stock edits in the Products tab form still set absolute stock
--   without a history row; history covers order flow + Inventory-tab
--   adjustments (which go through adjust_stock below).

-- Stock movement ledger: one row per stock change, append-only.
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  change INTEGER NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('order', 'cancel', 'return', 'manual_adjust')),
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS stock_movements_product_idx
  ON public.stock_movements (product_id, created_at DESC);
CREATE INDEX IF NOT EXISTS stock_movements_created_idx
  ON public.stock_movements (created_at DESC);

ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins can view stock movements" ON public.stock_movements;
CREATE POLICY "Admins can view stock movements" ON public.stock_movements
  FOR SELECT USING (public.has_role(auth.uid(), 'admin'));

-- Deduct stock when an order item is created, and log the movement.
CREATE OR REPLACE FUNCTION public.deduct_stock_on_order_item()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.product_id IS NULL THEN
    RETURN NEW;
  END IF;

  UPDATE public.products
  SET stock = stock - NEW.quantity
  WHERE id = NEW.product_id;

  INSERT INTO public.stock_movements (product_id, change, reason, order_id)
  VALUES (NEW.product_id, -NEW.quantity, 'order', NEW.order_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_deduct_stock_on_order_item ON public.order_items;
CREATE TRIGGER trg_deduct_stock_on_order_item
AFTER INSERT ON public.order_items
FOR EACH ROW EXECUTE FUNCTION public.deduct_stock_on_order_item();

-- Restore stock when an order is cancelled/returned; deduct again if a
-- cancelled/returned order is re-activated.
CREATE OR REPLACE FUNCTION public.handle_order_status_stock()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  item RECORD;
  old_terminal BOOLEAN := COALESCE(OLD.order_status, '') IN ('cancelled', 'returned');
  new_terminal BOOLEAN := COALESCE(NEW.order_status, '') IN ('cancelled', 'returned');
BEGIN
  IF NOT old_terminal AND new_terminal THEN
    FOR item IN SELECT product_id, quantity FROM public.order_items WHERE order_id = NEW.id LOOP
      UPDATE public.products
      SET stock = stock + item.quantity
      WHERE id = item.product_id;

      INSERT INTO public.stock_movements (product_id, change, reason, order_id)
      VALUES (item.product_id, item.quantity,
              CASE WHEN NEW.order_status = 'returned' THEN 'return' ELSE 'cancel' END,
              NEW.id);
    END LOOP;
  ELSIF old_terminal AND NOT new_terminal THEN
    FOR item IN SELECT product_id, quantity FROM public.order_items WHERE order_id = NEW.id LOOP
      UPDATE public.products
      SET stock = stock - item.quantity
      WHERE id = item.product_id;

      INSERT INTO public.stock_movements (product_id, change, reason, order_id)
      VALUES (item.product_id, -item.quantity, 'order', NEW.id);
    END LOOP;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_order_status_stock ON public.orders;
CREATE TRIGGER trg_order_status_stock
AFTER UPDATE OF order_status ON public.orders
FOR EACH ROW EXECUTE FUNCTION public.handle_order_status_stock();

-- Manual stock adjustment for the admin Inventory tab: atomic stock update
-- + ledger row. Stock is clamped at 0; returns the new stock value.
CREATE OR REPLACE FUNCTION public.adjust_stock(
  p_product_id UUID,
  p_delta INTEGER,
  p_reason TEXT DEFAULT 'manual_adjust',
  p_note TEXT DEFAULT NULL
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old INTEGER;
  v_new INTEGER;
  v_applied INTEGER;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'admin only';
  END IF;
  IF p_reason NOT IN ('manual_adjust') THEN
    RAISE EXCEPTION 'invalid reason';
  END IF;

  SELECT stock INTO v_old FROM public.products WHERE id = p_product_id FOR UPDATE;
  IF v_old IS NULL THEN
    RAISE EXCEPTION 'product not found';
  END IF;

  v_new := GREATEST(v_old + p_delta, 0);
  v_applied := v_new - v_old;

  UPDATE public.products SET stock = v_new WHERE id = p_product_id;

  IF v_applied <> 0 THEN
    INSERT INTO public.stock_movements (product_id, change, reason, note)
    VALUES (p_product_id, v_applied, p_reason, p_note);
  END IF;

  RETURN v_new;
END;
$$;
