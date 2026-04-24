import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  try {
    // ── 1. Authenticate ─────────────────────────────────────────────────
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return jsonResponse({ error: "Unauthorized" }, 401);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const token = authHeader.replace("Bearer ", "");
    const { data: claimsData, error: claimsError } =
      await userClient.auth.getClaims(token);
    if (claimsError || !claimsData?.claims) {
      console.error("Auth error:", claimsError);
      return jsonResponse({ error: "Unauthorized" }, 401);
    }
    const userId = claimsData.claims.sub as string;
    console.log("Authenticated user:", userId);

    // ── 2. Parse body ───────────────────────────────────────────────────
    const { plan_id } = await req.json();
    if (!plan_id) {
      return jsonResponse({ error: "Missing plan_id" }, 400);
    }

    // ── 3. Fetch plan & verify clinic access ────────────────────────────
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { data: clinicIdResult, error: clinicErr } = await adminClient.rpc(
      "get_user_clinic_id",
      { _user_id: userId }
    );
    if (clinicErr || !clinicIdResult) {
      console.error("Clinic lookup error:", clinicErr);
      return jsonResponse({ error: "Forbidden — no clinic" }, 403);
    }
    const userClinicId = clinicIdResult as string;

    const { data: plan, error: planErr } = await adminClient
      .from("insurance_plans")
      .select("*")
      .eq("id", plan_id)
      .single();

    if (planErr || !plan) {
      console.error("Plan lookup error:", planErr);
      return jsonResponse({ error: "Plan not found" }, 404);
    }
    if (plan.clinic_id !== userClinicId) {
      return jsonResponse({ error: "Forbidden" }, 403);
    }

    console.log("Plan verified:", plan_id, plan.plan_name);

    // ── 4. Generate signed URL for the plan document ────────────────────
    let signed_url: string | null = null;
    try {
      const { data } = await adminClient.storage
        .from("plan-documents")
        .createSignedUrl(plan.file_path, 3600);
      signed_url = data?.signedUrl ?? null;
    } catch (e) {
      console.warn("Failed to sign URL for", plan.file_path, e);
    }

    // ── 5. Call FastAPI instead of webhook ───────────────────────────────

const fastapiUrl = Deno.env.get("VITE_FASTAPI_URL"); // set this in env

if (!fastapiUrl) {
  return jsonResponse({ error: "Missing VITE_FASTAPI_URL" }, 500);
}

// Download file from signed URL
let fileBlob: Blob | null = null;

if (signed_url) {
  const fileRes = await fetch(signed_url);
  fileBlob = await fileRes.blob();
}

const formData = new FormData();
formData.append("clinic_id", plan.clinic_id);

// IMPORTANT: your API expects "files"
if (fileBlob) {
  formData.append("files", fileBlob, plan.file_name);
}

const apiRes = await fetch(`${fastapiUrl}/ingest/plan`, {
  method: "POST",
  body: formData,
});

if (!apiRes.ok) {
  const err = await apiRes.text();
  console.error("FastAPI error:", err);
  return jsonResponse({ error: "Plan ingestion failed", detail: err }, 500);
}

console.log("Plan ingestion successful");
    // ── 6. Return success ───────────────────────────────────────────────
    return jsonResponse({ success: true, plan_id });
  } catch (err) {
    console.error("Unhandled error:", err);
    return jsonResponse({ error: "Internal server error" }, 500);
  }
});
