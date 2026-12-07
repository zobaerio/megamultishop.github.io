
CREATE TABLE public.reseller_credits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reseller_id uuid NOT NULL,
  amount numeric NOT NULL,
  note text,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX idx_reseller_credits_reseller ON public.reseller_credits(reseller_id);

ALTER TABLE public.reseller_credits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins manage reseller credits"
  ON public.reseller_credits
  FOR ALL
  USING (public.has_role(auth.uid(), 'admin'::app_role))
  WITH CHECK (public.has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Resellers view own credits"
  ON public.reseller_credits
  FOR SELECT
  USING (auth.uid() = reseller_id);
