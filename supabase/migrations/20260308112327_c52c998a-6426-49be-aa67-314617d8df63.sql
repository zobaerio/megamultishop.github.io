-- Create a function to notify resellers about new commissions
-- This will be called by a trigger when a commission is created
CREATE OR REPLACE FUNCTION notify_reseller_commission()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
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

-- Create the notifications queue table
CREATE TABLE IF NOT EXISTS public.commission_notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reseller_id UUID NOT NULL,
  reseller_email TEXT,
  reseller_name TEXT,
  commission_amount NUMERIC NOT NULL,
  order_id UUID,
  processed BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Enable RLS
ALTER TABLE public.commission_notifications ENABLE ROW LEVEL SECURITY;

-- Policy for admins to view all notifications
CREATE POLICY "Admins can view all notifications" ON public.commission_notifications
  FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- Create trigger on reseller_commissions
DROP TRIGGER IF EXISTS on_commission_created ON public.reseller_commissions;
CREATE TRIGGER on_commission_created
  AFTER INSERT ON public.reseller_commissions
  FOR EACH ROW
  EXECUTE FUNCTION notify_reseller_commission();