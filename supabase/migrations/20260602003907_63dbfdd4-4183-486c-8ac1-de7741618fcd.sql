-- Revoke public execute on fluctuate_prices to fix security linter warning
REVOKE EXECUTE ON FUNCTION public.fluctuate_prices() FROM public;
REVOKE EXECUTE ON FUNCTION public.fluctuate_prices() FROM anon;
REVOKE EXECUTE ON FUNCTION public.fluctuate_prices() FROM authenticated;

-- Grant execute to service_role for edge functions / backend triggers
GRANT EXECUTE ON FUNCTION public.fluctuate_prices() TO service_role;