ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS payment_txn_id TEXT,
  ADD COLUMN IF NOT EXISTS payment_sender_number TEXT,
  ADD COLUMN IF NOT EXISTS payment_amount NUMERIC,
  ADD COLUMN IF NOT EXISTS payment_note TEXT,
  ADD COLUMN IF NOT EXISTS payment_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payment_verified_by UUID,
  ADD COLUMN IF NOT EXISTS payment_rejected_reason TEXT;

CREATE INDEX IF NOT EXISTS idx_orders_payment_status ON public.orders (payment_status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_payment_txn_id ON public.orders (payment_txn_id);

CREATE TABLE IF NOT EXISTS public.payment_audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  action TEXT NOT NULL,
  note TEXT,
  admin_id UUID NOT NULL,
  admin_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT ON public.payment_audit_logs TO authenticated;
GRANT ALL ON public.payment_audit_logs TO service_role;

ALTER TABLE public.payment_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can view payment audit logs"
  ON public.payment_audit_logs FOR SELECT TO authenticated
  USING (public.has_admin_access(auth.uid()));

CREATE POLICY "Admins can insert payment audit logs"
  ON public.payment_audit_logs FOR INSERT TO authenticated
  WITH CHECK (public.has_admin_access(auth.uid()) AND admin_id = auth.uid());

INSERT INTO public.site_settings (key, value) VALUES
  ('payment_bkash_number', '01317832848'),
  ('payment_nagad_number', '01317832848'),
  ('payment_bank_details', 'Bank: Islami Bank Bangladesh\nAccount Name: Mega Multi Shop\nAccount No: 0000000000000\nBranch: Dhaka')
ON CONFLICT (key) DO NOTHING;