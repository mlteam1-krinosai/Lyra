import { useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface AttachmentMeta {
  id: string;
  chat_id: string;
  file_name: string;
  file_path: string;
  file_size: number | null;
  file_type: string | null;
  uploaded_by: string;
  created_at: string;
}

export function useAttachments() {
  const uploadFile = useCallback(
    async (chatId: string, clinicId: string, file: File, attachmentType?: "case_doc" | "insurance_plan") => {
      const timestamp = Date.now();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const storagePath = `${clinicId}/${chatId}/${timestamp}_${safeName}`;

      const { error: uploadError } = await supabase.storage
        .from("chat-attachments")
        .upload(storagePath, file, { contentType: file.type, upsert: false });

      if (uploadError) throw uploadError;

      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error("Not authenticated");

      const { data, error: insertError } = await (supabase
        .from("chat_attachments")
        .insert({
          chat_id: chatId,
          file_name: file.name,
          file_path: storagePath,
          file_size: file.size,
          file_type: file.type || null,
          uploaded_by: user.user.id,
          attachment_type: attachmentType ?? "case_doc",
        }) as any)
        .select()
        .single();

      if (insertError) throw insertError;
      return data as AttachmentMeta;
    },
    []
  );

  const getSignedUrl = useCallback(async (filePath: string) => {
    const { data, error } = await supabase.storage
      .from("chat-attachments")
      .createSignedUrl(filePath, 300); // 5 minutes
    if (error) throw error;
    return data.signedUrl;
  }, []);

  const fetchAttachments = useCallback(async (chatId: string): Promise<AttachmentMeta[]> => {
    const { data, error } = await supabase
      .from("chat_attachments")
      .select("*")
      .eq("chat_id", chatId)
      .order("created_at", { ascending: true });

    if (error) throw error;
    return (data ?? []).map((a: Record<string, unknown>) => ({
      id: a.id as string,
      chat_id: a.chat_id as string,
      file_name: a.file_name as string,
      file_path: a.file_path as string,
      file_size: (a.file_size as number) ?? null,
      file_type: (a.file_type as string) ?? null,
      uploaded_by: a.uploaded_by as string,
      created_at: a.created_at as string,
    }));
  }, []);

  return { uploadFile, getSignedUrl, fetchAttachments };
}
