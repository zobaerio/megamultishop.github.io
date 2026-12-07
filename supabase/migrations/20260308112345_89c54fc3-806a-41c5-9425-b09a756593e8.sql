-- Fix function search path security issue
CREATE OR REPLACE FUNCTION notify_reseller_commission()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  reseller_email TEXT;
  reseller_name TEXT;
BEGIN
  -- Get reseller email from auth.users
  SELECT email INTO reseller_email
  FROM auth.users
  WHERE id = NEW.reseller_id;
  
  -- Get reseller name from profiles
  SELECT full_name INTO reseller_name
  FROM public.profiles
  WHERE user_id = NEW.reseller_id;
  
  -- Insert notification into a queue table for the edge function to process
  INSERT INTO public.commission_notifications (
    reseller_id,
    reseller_email,
    reseller_name,
    commission_amount,
    order_id,
    created_at
  ) VALUES (
    NEW.reseller_id,
    reseller_email,
    COALESCE(reseller_name, 'Reseller'),
    NEW.commission_amount,
    NEW.order_id,
    NOW()
  );
  
  RETURN NEW;
END;
$$;