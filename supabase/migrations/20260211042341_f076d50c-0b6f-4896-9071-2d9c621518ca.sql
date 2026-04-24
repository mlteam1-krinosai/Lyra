-- Allow authenticated users to insert a clinic (for auto-provisioning)
CREATE POLICY "Authenticated users can create a clinic"
ON public.clinics
FOR INSERT
WITH CHECK (auth.uid() IS NOT NULL);