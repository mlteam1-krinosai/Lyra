-- RLS: clinic users can update their own clinic.
CREATE POLICY "Clinic users can update own clinic"
  ON public.clinics FOR UPDATE
  USING (id = get_user_clinic_id(auth.uid()))
  WITH CHECK (id = get_user_clinic_id(auth.uid()));