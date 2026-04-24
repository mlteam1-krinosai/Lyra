import { useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { FASTAPI_FETCH_HEADERS, getFastApiBaseUrl } from "@/lib/fastapiFetch";

export interface PlanMeta {
  id: string;
  clinic_id: string;
  payer_name: string;
  plan_name: string;
  file_path: string;
  file_name: string;
  file_type: string | null;
  file_size: number | null;
  uploaded_by: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export function usePlans() {
  const fetchPlans = useCallback(async (clinicId: string): Promise<PlanMeta[]> => {
    const { data, error } = await supabase
      .from("insurance_plans")
      .select("*")
      .eq("clinic_id", clinicId)
      .eq("status", "active")
      .order("created_at", { ascending: false });

    if (error) throw error;
    return (data ?? []) as PlanMeta[];
  }, []);

  const uploadPlan = useCallback(
    async (
      clinicId: string,
      file: File,
      payerName: string,
      planName: string,
      existingId?: string
    ): Promise<PlanMeta> => {
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error("Not authenticated");

      const timestamp = Date.now();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const storagePath = `${clinicId}/${timestamp}_${safeName}`;

      const { error: uploadError } = await supabase.storage
        .from("plan-documents")
        .upload(storagePath, file, { contentType: file.type, upsert: false });

      if (uploadError) throw uploadError;

      const insertRow: Record<string, unknown> = {
        clinic_id: clinicId,
        payer_name: payerName,
        plan_name: planName,
        file_path: storagePath,
        file_name: file.name,
        file_type: file.type || null,
        file_size: file.size,
        uploaded_by: user.user.id,
      };
      if (existingId) insertRow.id = existingId;

      const { data, error: insertError } = await supabase
        .from("insurance_plans")
        .insert(insertRow as any)
        .select()
        .single();

      if (insertError) throw insertError;
      const fastapiUrl = getFastApiBaseUrl();

      const formData = new FormData();
      formData.append("clinic_id", clinicId);
      formData.append("files", file);

      await fetch(`${fastapiUrl}/ingest/plan`, {
        method: "POST",
        headers: FASTAPI_FETCH_HEADERS,
        body: formData,
      });

return data as PlanMeta;
    },
    []
  );

  const updatePlan = useCallback(
    async (id: string, updates: { payer_name?: string; plan_name?: string }) => {
      const { error } = await supabase
        .from("insurance_plans")
        .update(updates)
        .eq("id", id);
      if (error) throw error;
    },
    []
  );

 const deletePlan = useCallback(async (plan: PlanMeta) => {
    const fastapiUrl = getFastApiBaseUrl();
    if (!fastapiUrl) throw new Error("Missing VITE_FASTAPI_URL");

    // Pass everything to FastAPI so the Service Key handles the deletion
    const params = new URLSearchParams({
      clinic_id: plan.clinic_id,
      file_path: plan.file_path,
      file_name: plan.file_name,
    });

    const res = await fetch(`${fastapiUrl}/plan/${plan.id}?${params}`, {
      method: "DELETE",
      headers: FASTAPI_FETCH_HEADERS,
    });

    if (!res.ok) {
      const err = await res.text();
      console.error("FastAPI delete error:", err);
      throw new Error("Failed to completely delete the plan.");
    }
  }, []);

  const getPlanSignedUrl = useCallback(async (filePath: string) => {
    const { data, error } = await supabase.storage
      .from("plan-documents")
      .createSignedUrl(filePath, 300);
    if (error) throw error;
    return data.signedUrl;
  }, []);

  return { fetchPlans, uploadPlan, updatePlan, deletePlan, getPlanSignedUrl };
}
