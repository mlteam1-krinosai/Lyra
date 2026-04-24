-- Backfill: create a default clinic and assign it to existing clinic-role users who have no clinic.
-- Create a default clinic for existing users without one
DO $$
DECLARE
  default_clinic_id uuid;
BEGIN
  -- Create a default clinic
  INSERT INTO public.clinics (name)
  VALUES ('My Clinic')
  RETURNING id INTO default_clinic_id;

  -- Assign all clinic-role users without a clinic to the default clinic
  UPDATE public.profiles
  SET clinic_id = default_clinic_id
  WHERE clinic_id IS NULL
    AND user_id IN (
      SELECT user_id FROM public.user_roles WHERE role = 'clinic'
    );
END $$;