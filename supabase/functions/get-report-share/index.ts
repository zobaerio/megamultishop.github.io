import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

async function hashPassword(pw: string) {
  const data = new TextEncoder().encode(pw);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const { token, password, mode } = await req.json();
    if (!token) return new Response(JSON.stringify({ error: "token required" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: share, error } = await admin.from("report_shares").select("*").eq("token", token).maybeSingle();
    if (error) throw error;
    if (!share) return new Response(JSON.stringify({ error: "লিংকটি পাওয়া যায়নি" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    if (share.revoked) return new Response(JSON.stringify({ error: "লিংকটি রিভোক করা হয়েছে" }), { status: 410, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    if (share.expires_at && new Date(share.expires_at).getTime() < Date.now()) {
      return new Response(JSON.stringify({ error: "লিংকের মেয়াদ শেষ" }), { status: 410, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (share.max_views && share.view_count >= share.max_views) {
      return new Response(JSON.stringify({ error: "সর্বোচ্চ ভিউ পূর্ণ" }), { status: 410, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const meta = {
      title: share.title,
      filename: share.filename,
      mime_type: share.mime_type,
      expires_at: share.expires_at,
      max_views: share.max_views,
      view_count: share.view_count,
      password_required: !!share.password_hash,
    };

    if (mode === "info") {
      return new Response(JSON.stringify({ share: meta }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // download mode
    if (share.password_hash) {
      if (!password) return new Response(JSON.stringify({ error: "পাসওয়ার্ড দরকার", password_required: true }), { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      const h = await hashPassword(String(password));
      if (h !== share.password_hash) return new Response(JSON.stringify({ error: "ভুল পাসওয়ার্ড", password_required: true }), { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const { data: signed, error: signErr } = await admin.storage.from("shared-reports").createSignedUrl(share.file_path, 300);
    if (signErr) throw signErr;

    await admin.from("report_shares").update({ view_count: share.view_count + 1 }).eq("id", share.id);

    return new Response(JSON.stringify({ share: meta, download_url: signed.signedUrl }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error(e);
    return new Response(JSON.stringify({ error: (e as Error).message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
