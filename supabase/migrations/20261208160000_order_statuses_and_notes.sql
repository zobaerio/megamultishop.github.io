-- Roadmap step 4 follow-up: customer order notes.
-- The 11-status CHECK widening + admin_note column were applied directly to
-- the live DB by the step-4 session (commit 93f39865); this file records them
-- idempotently so the repo's migration history matches live, and adds the
-- customer_notes column that step 4's checkout note field needs.
-- Column naming: the shipped code uses admin_note (singular); kept as-is so
-- the live admin-note editor and invoice keep working.

-- Widen orders.order_status to the full flow (idempotent: drop any existing
-- CHECK constraint mentioning order_status, then re-add).
DO $$
DECLARE c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.orders'::regclass
      AND contype = 'c'
      AND pg_get_constraintdef(oid) LIKE '%order_status%'
  LOOP
    EXECUTE 'ALTER TABLE public.orders DROP CONSTRAINT ' || quote_ident(c.conname);
  END LOOP;
END $$;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_order_status_check
  CHECK (order_status IN (
    'pending', 'confirmed', 'processing', 'packed', 'shipped',
    'out_for_delivery', 'delivered', 'completed',
    'cancelled', 'returned', 'refunded'
  ));

-- Order notes (both nullable; old orders keep working).
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS admin_note TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS customer_notes TEXT;
