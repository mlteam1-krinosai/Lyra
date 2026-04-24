-- Triggers: delete clinic_knowledge rows when a chat or insurance_plan is deleted.

-- 1) Clean up clinic_knowledge when a chat is deleted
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

-- 2) Clean up clinic_knowledge when an insurance plan is deleted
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
