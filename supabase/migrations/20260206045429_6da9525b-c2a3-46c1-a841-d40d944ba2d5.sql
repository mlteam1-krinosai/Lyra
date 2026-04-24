-- Chat attachments: expiry column + storage RLS for chat-attachments bucket.

-- Add expires_at column to chat_attachments
ALTER TABLE public.chat_attachments
  ADD COLUMN expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours');

-- Storage RLS policies for chat-attachments bucket
CREATE POLICY "Clinic upload own folder"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'chat-attachments'
    AND (storage.foldername(name))[1] = get_user_clinic_id(auth.uid())::text
  );

CREATE POLICY "Clinic read own folder"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'chat-attachments'
    AND (storage.foldername(name))[1] = get_user_clinic_id(auth.uid())::text
  );

CREATE POLICY "Clinic delete own folder"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'chat-attachments'
    AND (storage.foldername(name))[1] = get_user_clinic_id(auth.uid())::text
  );

CREATE POLICY "Admins full storage access"
  ON storage.objects FOR ALL
  USING (
    bucket_id = 'chat-attachments'
    AND has_role(auth.uid(), 'admin')
  );
