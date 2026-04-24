-- Add attachment_type to chat_attachments (case_doc | insurance_plan) for webhook payload.
ALTER TABLE public.chat_attachments
  ADD COLUMN attachment_type text NOT NULL DEFAULT 'case_doc';