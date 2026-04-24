-- Schema cleanup: remove message_id from chat_attachments (column no longer used).
ALTER TABLE public.chat_attachments DROP COLUMN IF EXISTS message_id;