
-- Create a function to handle reseller commission on order creation
CREATE OR REPLACE FUNCTION public.handle_reseller_commission()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  reseller_user_id UUID;
  commission NUMERIC;
BEGIN
  -- Only process if there's a referral_code
  IF NEW.referral_code IS NULL OR NEW.referral_code = '' THEN
    RETURN NEW;
  END IF;

  -- Find the reseller by matching the first 8 chars of their user_id
  SELECT ur.user_id INTO reseller_user_id
  FROM user_roles ur
  WHERE ur.role = 'reseller'
    AND LEFT(ur.user_id::text, 8) = NEW.referral_code
  LIMIT 1;

  IF reseller_user_id IS NOT NULL THEN
    -- Calculate 10% commission
    commission := NEW.total * 0.10;

    -- Insert commission record
    INSERT INTO reseller_commissions (reseller_id, order_id, commission_amount)
    VALUES (reseller_user_id, NEW.id, commission);
  END IF;

  RETURN NEW;
END;
$$;

-- Create trigger
DROP TRIGGER IF EXISTS on_order_create_commission ON public.orders;
CREATE TRIGGER on_order_create_commission
  AFTER INSERT ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_reseller_commission();
