-- Extend handle_new_user_role: auto-provision a clinic and link profile for new signups.

-- Update the trigger function to also auto-provision a clinic for new users
CREATE OR REPLACE FUNCTION public.handle_new_user_role()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  new_clinic_id uuid;
BEGIN
  -- Assign 'clinic' role
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'clinic')
  ON CONFLICT (user_id, role) DO NOTHING;

  -- Create a default clinic
  INSERT INTO public.clinics (name) VALUES ('My Clinic')
  RETURNING id INTO new_clinic_id;

  -- Link the user's profile to the new clinic
  UPDATE public.profiles
  SET clinic_id = new_clinic_id
  WHERE user_id = NEW.id;

  RETURN NEW;
END;
$$;
