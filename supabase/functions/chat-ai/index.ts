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
    const { chat_id, message } = await req.json();
    if (!chat_id || !message) {
      return jsonResponse({ error: "Missing chat_id or message" }, 400);
    }

    // ── 3. Verify clinic access (service role to bypass RLS) ────────────
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Get user's clinic_id
    const { data: clinicIdResult, error: clinicErr } = await adminClient.rpc(
      "get_user_clinic_id",
      { _user_id: userId }
    );
    if (clinicErr || !clinicIdResult) {
      console.error("Clinic lookup error:", clinicErr);
      return jsonResponse({ error: "Forbidden — no clinic" }, 403);
    }
    const userClinicId = clinicIdResult as string;

    // Verify the chat belongs to this clinic
    const { data: chatRow, error: chatErr } = await adminClient
      .from("chats")
      .select("id, clinic_id")
      .eq("id", chat_id)
      .single();

    if (chatErr || !chatRow) {
      console.error("Chat lookup error:", chatErr);
      return jsonResponse({ error: "Chat not found" }, 404);
    }
    if (chatRow.clinic_id !== userClinicId) {
      console.warn("Clinic mismatch:", chatRow.clinic_id, "vs", userClinicId);
      return jsonResponse({ error: "Forbidden" }, 403);
    }

    console.log("Chat verified:", chat_id);

    // ── 4. Gather context ───────────────────────────────────────────────
    const { data: historyRows, error: histErr } = await adminClient
      .from("chat_messages")
      .select("role, content, created_at")
      .eq("chat_id", chat_id)
      .order("created_at", { ascending: true })
      .limit(20);

    if (histErr) console.error("History fetch error:", histErr);

    const history = (historyRows ?? []).map((r: Record<string, unknown>) => ({
      role: r.role,
      content: r.content,
      created_at: r.created_at,
    }));

    // Attachments
    const { data: attachRows, error: attachErr } = await adminClient
      .from("chat_attachments")
      .select("id, file_name, file_type, file_path, attachment_type")
      .eq("chat_id", chat_id);

    if (attachErr) console.error("Attachments fetch error:", attachErr);

    const attachments = await Promise.all(
      (attachRows ?? []).map(async (a: Record<string, unknown>) => {
        let signed_url: string | null = null;
        try {
          const { data } = await adminClient.storage
            .from("chat-attachments")
            .createSignedUrl(a.file_path as string, 3600);
          signed_url = data?.signedUrl ?? null;
        } catch (e) {
          console.warn("Failed to sign URL for", a.file_path, e);
        }
        return {
          id: a.id,
          file_name: a.file_name,
          file_type: a.file_type,
          file_path: a.file_path,
          signed_url,
          attachment_type: (a as Record<string, unknown>).attachment_type ?? "case_doc",
        };
      })
    );

    // ── 5. Call FastAPI Chat ────────────────────────────────────────────

const fastapiUrl = Deno.env.get("VITE_FASTAPI_URL");

if (!fastapiUrl) {
  return jsonResponse({ error: "Missing VITE_FASTAPI_URL" }, 500);
}

const formData = new FormData();
formData.append("message", message);
formData.append("clinic_id", userClinicId);
formData.append("chat_id", chat_id);

// 🔥 IMPORTANT: Attach files if exist
for (const a of attachments) {
  if (a.signed_url) {
    try {
      const fileRes = await fetch(a.signed_url);
      const blob = await fileRes.blob();
      formData.append("files", blob, a.file_name);
    } catch (e) {
      console.warn("Failed to fetch attachment:", a.file_name);
    }
  }
}

const apiRes = await fetch(`${fastapiUrl}/ai/chat`, {
  method: "POST",
  body: formData,
});

if (!apiRes.ok) {
  const errText = await apiRes.text();
  console.error("FastAPI chat error:", errText);
  return jsonResponse({ error: "AI service failed", detail: errText }, 502);
}

const apiData = await apiRes.json();

// 🔥 EXPECTED RESPONSE FROM YOUR API
const aiContent = apiData.answer || "No response";
const structured = apiData.sources || null;

    // ── 6. Save assistant message ───────────────────────────────────────
    const msgId = crypto.randomUUID();
    const { data: savedMsg, error: saveErr } = await adminClient
      .from("chat_messages")
      .insert({
        id: msgId,
        chat_id,
        role: "lyra",
        content: aiContent,
        structured: structured ? JSON.parse(JSON.stringify(structured)) : null,
      })
      .select("id, role, content, structured, created_at")
      .single();

    if (saveErr) {
      console.error("Failed to save message:", saveErr);
      return jsonResponse({ error: "Failed to save response" }, 500);
    }

    // Update chat updated_at
    await adminClient
      .from("chats")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", chat_id);

    console.log("Saved assistant message:", msgId);

    // ── 7. Return ───────────────────────────────────────────────────────
    return jsonResponse(savedMsg);
  } catch (err) {
    console.error("Unhandled error:", err);
    return jsonResponse({ error: "Internal server error" }, 500);
  }
});
