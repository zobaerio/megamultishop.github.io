import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function randomToken(len = 16) {
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36).padStart(2, "0")).join("").slice(0, len);
}

async function hashPassword(pw: string) {
  const data = new TextEncoder().encode(pw);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return new Response(JSON.stringify({ error: "Auth required" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const userClient = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authHeader } } });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData.user) return new Response(JSON.stringify({ error: "Invalid session" }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const userId = userData.user.id;
    const body = await req.json();
    const {
      filename,
      mimeType,
      fileBase64,
      title,
      password,
      expiresInHours,
      maxViews,
    } = body || {};

    if (!filename || !mimeType || !fileBase64) {
      return new Response(JSON.stringify({ error: "filename, mimeType, fileBase64 required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // decode base64
    const binary = Uint8Array.from(atob(fileBase64), (c) => c.charCodeAt(0));
    if (binary.byteLength > 15 * 1024 * 1024) {
      return new Response(JSON.stringify({ error: "File too large (max 15MB)" }), { status: 413, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const admin = createClient(supabaseUrl, serviceKey);
    const token = randomToken(18);
    const path = `${userId}/${token}-${filename}`;

    const { error: upErr } = await admin.storage.from("shared-reports").upload(path, binary, {
      contentType: mimeType,
      upsert: false,
    });
    if (upErr) throw upErr;

    const passwordHash = password ? await hashPassword(String(password)) : null;
    const expires_at = expiresInHours && expiresInHours > 0
      ? new Date(Date.now() + Number(expiresInHours) * 3600 * 1000).toISOString()
      : null;

    const { data: row, error: insErr } = await admin
      .from("report_shares")
      .insert({
        token,
        user_id: userId,
        file_path: path,
        filename,
        mime_type: mimeType,
        title: title || filename,
        password_hash: passwordHash,
        expires_at,
        max_views: maxViews && maxViews > 0 ? Number(maxViews) : null,
      })
      .select()
      .single();

    if (insErr) throw insErr;

    return new Response(JSON.stringify({ token, share: row }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: (e as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
