-- Add base_price column to products
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS base_price numeric DEFAULT 0;

-- Backfill base_price from current price
UPDATE public.products SET base_price = price WHERE base_price = 0 OR base_price IS NULL;

-- Create function to randomly fluctuate prices weekly (±10 around base_price)
CREATE OR REPLACE FUNCTION public.fluctuate_prices()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.products
  SET price = GREATEST(1, base_price + (floor(random() * 21) - 10))
  WHERE base_price > 0;
END;
$$;

-- Attempt to enable pg_cron and schedule weekly job
-- If pg_cron is not available, this gracefully skips and the function can be triggered manually
DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS pg_cron;
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'pg_cron extension not available: %', SQLERRM;
END $$;

DO $$
BEGIN
  PERFORM cron.schedule('fluctuate-product-prices', '0 3 * * 0', 'SELECT public.fluctuate_prices()');
EXCEPTION WHEN OTHERS THEN
  RAISE NOTICE 'Could not schedule cron job: %', SQLERRM;
END $$;