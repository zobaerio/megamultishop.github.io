CREATE TABLE public.withdrawal_audit_logs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  withdrawal_id UUID NOT NULL,
  reseller_id UUID NOT NULL,
  action TEXT NOT NULL,
  note TEXT,
  admin_id UUID NOT NULL,
  admin_name TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

CREATE INDEX idx_withdrawal_audit_withdrawal ON public.withdrawal_audit_logs(withdrawal_id);
CREATE INDEX idx_withdrawal_audit_reseller ON public.withdrawal_audit_logs(reseller_id);

ALTER TABLE public.withdrawal_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage withdrawal audit logs"
ON public.withdrawal_audit_logs FOR ALL
USING (public.has_role(auth.uid(), 'admin'::app_role))
WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Resellers view own withdrawal audit logs"
ON public.withdrawal_audit_logs FOR SELECT
USING (auth.uid() = reseller_id);