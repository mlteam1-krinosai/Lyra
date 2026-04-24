-- Trigger: delete lyra_agent_memory rows when a chat is deleted.

CREATE OR REPLACE FUNCTION public.delete_lyra_memory_on_chat_delete()
RETURNS TRIGGER AS $$
BEGIN
  DELETE FROM public.lyra_agent_memory
  WHERE session_id::uuid = OLD.id;
  RETURN OLD;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER trg_delete_lyra_memory_on_chat_delete
AFTER DELETE ON public.chats
FOR EACH ROW EXECUTE FUNCTION public.delete_lyra_memory_on_chat_delete();
