-- Permanently drop chat_histories and prevent recreation via RLS
DROP TABLE IF EXISTS public.chat_histories CASCADE;