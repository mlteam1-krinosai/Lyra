-- Cascade deletes: clinic → chats/insurance_plans; profile delete → delete associated clinic.

-- 1. Add CASCADE to chats.clinic_id → clinics
ALTER TABLE public.chats
  DROP CONSTRAINT IF EXISTS chats_clinic_id_fkey,
  ADD CONSTRAINT chats_clinic_id_fkey
    FOREIGN KEY (clinic_id) REFERENCES public.clinics(id) ON DELETE CASCADE;

-- 2. Add FK with CASCADE to insurance_plans.clinic_id → clinics
ALTER TABLE public.insurance_plans
  DROP CONSTRAINT IF EXISTS insurance_plans_clinic_id_fkey,
  ADD CONSTRAINT insurance_plans_clinic_id_fkey
    FOREIGN KEY (clinic_id) REFERENCES public.clinics(id) ON DELETE CASCADE;

-- 3. Trigger: when a profile is deleted, delete its associated clinic
--    (chat_messages + chat_attachments already cascade from chats,
--     chats + insurance_plans will now cascade from clinics)
CREATE OR REPLACE FUNCTION public.delete_clinic_on_profile_delete()
RETURNS TRIGGER AS $$
BEGIN
  IF OLD.clinic_id IS NOT NULL THEN
    DELETE FROM public.clinics WHERE id = OLD.clinic_id;
  END IF;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

DROP TRIGGER IF EXISTS trg_delete_clinic_on_profile_delete ON public.profiles;

CREATE TRIGGER trg_delete_clinic_on_profile_delete
AFTER DELETE ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.delete_clinic_on_profile_delete();
