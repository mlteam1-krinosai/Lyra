-- RLS: clinic users can update their own chat messages (via clinic_id on parent chat).

CREATE POLICY "Clinic users can update own messages"
ON public.chat_messages
FOR UPDATE
USING (
  EXISTS (
    SELECT 1 FROM chats
    WHERE chats.id = chat_messages.chat_id
      AND chats.clinic_id = get_user_clinic_id(auth.uid())
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM chats
    WHERE chats.id = chat_messages.chat_id
      AND chats.clinic_id = get_user_clinic_id(auth.uid())
  )
);
