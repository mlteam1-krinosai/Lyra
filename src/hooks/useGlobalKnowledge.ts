import { useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { FASTAPI_FETCH_HEADERS, getFastApiBaseUrl } from "@/lib/fastapiFetch";

export interface GlobalDocMeta {
  name: string;
  created_at: string;
  id: string;
}

export function useGlobalKnowledge() {
  
  // 1. Fetch Folders
  const fetchFolders = useCallback(async (): Promise<string[]> => {
    const { data, error } = await supabase.storage
      .from("global-documents")
      .list("global");

    if (error) throw error;
    
    const folders = (data ?? [])
      .filter((item) => item.id === null)
      .map((folder) => folder.name);
      
    return folders;
  }, []);

  // 2. Create an "Empty" Folder
  const createFolder = useCallback(async (folderName: string) => {
    const safeFolderName = folderName.trim().replace(/[^a-zA-Z0-9 -]/g, "");
    if (!safeFolderName) throw new Error("Invalid folder name");

    const { error } = await supabase.storage
      .from("global-documents")
      .upload(`global/${safeFolderName}/.emptyFolder`, new Blob([""]), {
        contentType: "text/plain",
      });

    if (error) throw error;
    return safeFolderName;
  }, []);

  // 3. Fetch Documents INSIDE a specific folder
  const fetchGlobalDocs = useCallback(async (folderName: string): Promise<GlobalDocMeta[]> => {
    if (!folderName) return [];
    
    const { data, error } = await supabase.storage
      .from("global-documents")
      .list(`global/${folderName}`);

    if (error) throw error;
    
    return (data ?? []).filter((f) => f.name !== ".emptyFolder") as GlobalDocMeta[];
  }, []);

  // 4. Upload Documents to a specific folder
  const uploadGlobalDocs = useCallback(async (folderName: string, files: File[]) => {
    if (!files.length || !folderName) return;
    const uploadedFiles: { path: string; file: File }[] = [];

    for (const file of files) {
      const timestamp = Date.now();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const storagePath = `global/${folderName}/${timestamp}_${safeName}`;

      const { error } = await supabase.storage
        .from("global-documents")
        .upload(storagePath, file, { contentType: file.type });

      if (error) throw error;
      uploadedFiles.push({ path: storagePath, file });
    }

    const formData = new FormData();
    formData.append("folder", folderName);

    for (const f of uploadedFiles) {
      formData.append("files", f.file); 
    }

    const fastapiUrl = getFastApiBaseUrl();
    const res = await fetch(`${fastapiUrl}/ingest/global`, {
      method: "POST",
      headers: FASTAPI_FETCH_HEADERS,
      body: formData,
    });

    if (!res.ok) throw new Error("Global ingestion failed");
    return await res.json();
  }, []);

  // 5. Delete a single Document
  const deleteGlobalDoc = useCallback(async (folderName: string, storageFileName: string) => {
    const fastapiUrl = getFastApiBaseUrl();
    const firstUnderscore = storageFileName.indexOf("_");
    const originalName = firstUnderscore !== -1 ? storageFileName.substring(firstUnderscore + 1) : storageFileName;
    
    const filePath = `global/${folderName}/${storageFileName}`;
    const params = new URLSearchParams({ file_path: filePath, folder: folderName });

    const res = await fetch(`${fastapiUrl}/global/${encodeURIComponent(originalName)}?${params}`, {
      method: "DELETE",
      headers: FASTAPI_FETCH_HEADERS,
    });

    if (!res.ok) throw new Error("Failed to wipe AI memory and storage for this document.");
  }, []);

  // 6. 🚀 NEW: Rename Folder
  const renameFolder = useCallback(async (oldName: string, newName: string) => {
    const safeNewName = newName.trim().replace(/[^a-zA-Z0-9 -]/g, "");
    if (!safeNewName) throw new Error("Invalid folder name");

    const fastapiUrl = getFastApiBaseUrl();
    const res = await fetch(`${fastapiUrl}/global/folder/${encodeURIComponent(oldName)}?new_name=${encodeURIComponent(safeNewName)}`, {
      method: "PUT",
      headers: FASTAPI_FETCH_HEADERS,
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Failed to rename folder: ${err}`);
    }
    return safeNewName;
  }, []);

  // 7. 🚀 NEW: Delete Folder
  const deleteFolder = useCallback(async (folderName: string) => {
    const fastapiUrl = getFastApiBaseUrl();
    const res = await fetch(`${fastapiUrl}/global/folder/${encodeURIComponent(folderName)}`, {
      method: "DELETE",
      headers: FASTAPI_FETCH_HEADERS,
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Failed to delete folder: ${err}`);
    }
  }, []);

  return { fetchFolders, createFolder, fetchGlobalDocs, uploadGlobalDocs, deleteGlobalDoc, renameFolder, deleteFolder };
}