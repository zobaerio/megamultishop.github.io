CREATE POLICY "Users can self-assign reseller role"
ON public.user_roles
FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = user_id AND role = 'reseller'::app_role);