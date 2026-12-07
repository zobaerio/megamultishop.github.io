
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS tracking_id TEXT UNIQUE;

-- Create a function to auto-generate tracking IDs
CREATE OR REPLACE FUNCTION generate_tracking_id()
RETURNS TRIGGER AS $$
BEGIN
  NEW.tracking_id := 'MMS-' || UPPER(SUBSTRING(NEW.id::text FROM 1 FOR 8));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_tracking_id
  BEFORE INSERT ON public.orders
  FOR EACH ROW
  WHEN (NEW.tracking_id IS NULL)
  EXECUTE FUNCTION generate_tracking_id();

-- Update existing orders with tracking IDs
UPDATE public.orders SET tracking_id = 'MMS-' || UPPER(SUBSTRING(id::text FROM 1 FOR 8)) WHERE tracking_id IS NULL;

-- Allow public read on orders by tracking_id (for order tracking)
CREATE POLICY "Anyone can read orders by tracking_id"
  ON public.orders FOR SELECT
  TO anon, authenticated
  USING (true);
