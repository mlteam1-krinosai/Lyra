-- Re-create knowledge cleanup triggers (drop if exists first; e.g. after function signature change).

-- Re-create both triggers (drop if exists first)
DROP TRIGGER IF EXISTS trg_delete_knowledge_on_chat_delete ON public.chats;
DROP TRIGGER IF EXISTS trg_delete_knowledge_on_plan_delete ON public.insurance_plans;

CREATE OR REPLACE FUNCTION public.delete_knowledge_on_chat_delete()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $function$
BEGIN
  DELETE FROM public.clinic_knowledge
  WHERE metadata->>'chat_id' = OLD.id::text
    AND metadata->>'knowledge_type' = 'case_doc';
  RETURN OLD;
END;
$function$;

CREATE TRIGGER trg_delete_knowledge_on_chat_delete
  BEFORE DELETE ON public.chats
  FOR EACH ROW
  EXECUTE FUNCTION public.delete_knowledge_on_chat_delete();

CREATE OR REPLACE FUNCTION public.delete_knowledge_on_plan_delete()
  RETURNS trigger
  LANGUAGE plpgsql
  SECURITY DEFINER
  SET search_path TO 'public'
AS $function$
BEGIN
  DELETE FROM public.clinic_knowledge
  WHERE metadata->>'file_id' = OLD.id::text
    AND metadata->>'clinic_id' = OLD.clinic_id::text
    AND metadata->>'knowledge_type' = 'insurance_plan';
  RETURN OLD;
END;
$function$;

CREATE TRIGGER trg_delete_knowledge_on_plan_delete
  BEFORE DELETE ON public.insurance_plans
  FOR EACH ROW
  EXECUTE FUNCTION public.delete_knowledge_on_plan_delete();
