// Step 15 — send Web Push notifications (admin only).
//
// Auth model: verify_jwt is disabled in config.toml (same pattern as the
// sibling functions), so THIS function verifies the caller itself:
//   1. the Authorization bearer token must resolve to a real user
//      (service-role auth.getUser), and
//   2. that user must hold the admin (or super_admin) role in
//      public.user_roles — the same source the RLS has_role() checks use.
// Anything else gets 401/403 before a single push is attempted.
//
// VAPID: the private key comes ONLY from the WEB_PUSH_VAPID_PRIVATE_KEY
// edge-function secret (a JSON-serialised ECDSA P-256 JWK, exactly what
// @daaku/webpush's generateVapidKey() produces). It is never in the
// database or the repo. As a safety net the function derives the public
// key from the private key and refuses to send if it does not match the
// `vapid_public_key` the browsers subscribed with in site_settings —
// a mismatched pair would silently deliver nothing.
//
// Sending uses jsr:@daaku/webpush — a zero-dependency WebCrypto
// implementation of RFC 8291 (aes128gcm payload encryption) and RFC 8292
// (VAPID) that runs natively on Deno/Supabase Edge Runtime (the classic
// Node `web-push` package depends on node:crypto and has a history of
// breaking under Deno's Node emulation). No crypto is hand-rolled here.
// Dead subscriptions (push service answers 404/410) are deleted.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { send, vapidPublicKey } from "jsr:@daaku/webpush";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

type Audience = "all" | { userId?: string; userIds?: string[] };

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return json({ error: "Method not allowed" }, 405);
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, serviceKey);

    /* ── 1. Verify caller is a signed-in admin ─────────────────────── */
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Login required" }, 401);

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser(token);
    if (userError || !user) return json({ error: "Invalid session" }, 401);

    const { data: roleRows, error: roleError } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", user.id)
      .in("role", ["admin", "super_admin"]);
    if (roleError) throw roleError;
    if (!roleRows || roleRows.length === 0) {
      return json({ error: "Admin access required" }, 403);
    }

    /* ── 2. VAPID configuration ────────────────────────────────────── */
    const vapidPrivateKey = Deno.env.get("WEB_PUSH_VAPID_PRIVATE_KEY") || "";
    if (!vapidPrivateKey) {
      return json(
        {
          error:
            "WEB_PUSH_VAPID_PRIVATE_KEY is not configured — set it as a Supabase edge-function secret before sending push notifications.",
        },
        500
      );
    }
    const vapidSubject =
      Deno.env.get("WEB_PUSH_SUBJECT") || "https://megamultishop.vercel.app/";

    // Refuse a private key that does not match the public key browsers
    // subscribed with (site_settings.vapid_public_key).
    const { data: keyRow } = await supabase
      .from("site_settings")
      .select("value")
      .eq("key", "vapid_public_key")
      .maybeSingle();
    const configuredPublicKey = (keyRow?.value || "").trim();
    if (configuredPublicKey) {
      let derivedPublicKey = "";
      try {
        derivedPublicKey = await vapidPublicKey(vapidPrivateKey);
      } catch {
        return json(
          { error: "WEB_PUSH_VAPID_PRIVATE_KEY is not a valid VAPID private key (JWK expected)." },
          500
        );
      }
      if (derivedPublicKey !== configuredPublicKey) {
        return json(
          {
            error:
              "VAPID key mismatch — WEB_PUSH_VAPID_PRIVATE_KEY does not match the vapid_public_key in site_settings, so no browser would accept these pushes.",
          },
          500
        );
      }
    }

    /* ── 3. Validate the message ───────────────────────────────────── */
    const payload = await req.json().catch(() => ({}));
    const title = String(payload?.title || "").trim().slice(0, 100);
    const body = String(payload?.body || "").trim().slice(0, 300);
    let url = String(payload?.url || "/").trim();
    if (!title) return json({ error: "title is required" }, 400);
    if (!body) return json({ error: "body is required" }, 400);
    // Only same-site paths may be linked from a notification.
    if (!url.startsWith("/")) url = "/";

    const audience: Audience = payload?.audience ?? "all";
    let query = supabase
      .from("push_subscriptions")
      .select("id, user_id, endpoint, p256dh, auth")
      .order("created_at", { ascending: true })
      .range(0, 999);
    if (audience !== "all") {
      if (typeof audience?.userId === "string" && audience.userId) {
        query = query.eq("user_id", audience.userId);
      } else if (Array.isArray(audience?.userIds) && audience.userIds.length > 0) {
        query = query.in("user_id", audience.userIds.slice(0, 200));
      } else {
        return json({ error: "Invalid audience" }, 400);
      }
    }

    const { data: subscriptions, error: fetchError } = await query;
    if (fetchError) throw fetchError;
    if (!subscriptions || subscriptions.length === 0) {
      return json({ success: true, total: 0, sent: 0, removed: 0, failed: 0 });
    }

    /* ── 4. Send (bounded concurrency), pruning dead endpoints ─────── */
    const message = JSON.stringify({ title, body, url });
    let sent = 0;
    let removed = 0;
    let failed = 0;
    const deadIds: string[] = [];

    const sendOne = async (sub: (typeof subscriptions)[number]) => {
      try {
        await send(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          message,
          { vapid: vapidPrivateKey, subscriber: vapidSubject, ttl: 86400 }
        );
        sent++;
      } catch (e: any) {
        const statusCode = typeof e?.statusCode === "number" ? e.statusCode : 0;
        if (statusCode === 404 || statusCode === 410) {
          deadIds.push(sub.id);
          removed++;
        } else {
          failed++;
          console.error(`push failed for ${sub.endpoint}:`, e?.body || e?.message || e);
        }
      }
    };

    const CHUNK = 20;
    for (let i = 0; i < subscriptions.length; i += CHUNK) {
      await Promise.all(subscriptions.slice(i, i + CHUNK).map(sendOne));
    }

    if (deadIds.length > 0) {
      await supabase.from("push_subscriptions").delete().in("id", deadIds);
    }

    return json({
      success: true,
      total: subscriptions.length,
      sent,
      removed,
      failed,
    });
  } catch (error: any) {
    console.error("send-push error:", error);
    return json({ error: error?.message || "Unknown error" }, 500);
  }
});
