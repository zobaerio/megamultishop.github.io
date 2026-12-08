import { supabase } from "@/integrations/supabase/client";

/**
 * Step 15 — Web Push client helpers.
 *
 * The VAPID public key is configuration (site_settings.vapid_public_key),
 * never hardcoded: while it is empty/missing every push UI stays hidden
 * and nothing here touches the Push API. Subscriptions belong to
 * LOGGED-IN users only (push_subscriptions.user_id is NOT NULL) — the
 * toggle lives in My Account, so permission is requested only when the
 * user explicitly turns it on, never on page load.
 */

const db = supabase as any;

export function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/** Reads the configured VAPID public key; "" = push not configured. */
export async function getVapidPublicKey(): Promise<string> {
  try {
    const { data } = await supabase
      .from("site_settings")
      .select("value")
      .eq("key", "vapid_public_key")
      .maybeSingle();
    return (data?.value || "").trim();
  } catch {
    return "";
  }
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function arrayBufferToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return "";
  const bytes = new Uint8Array(buffer);
  let binary = "";
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return window
    .btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function readyRegistration(): Promise<ServiceWorkerRegistration> {
  // The app registers /sw.js from main.tsx (production only). In dev or
  // if registration failed, register here too — subscribe needs it.
  const existing = await navigator.serviceWorker.getRegistration("/");
  if (existing) return existing;
  return navigator.serviceWorker.register("/sw.js");
}

export async function getExistingPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  try {
    const registration = await navigator.serviceWorker.getRegistration("/");
    if (!registration) return null;
    return registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

/**
 * Subscribes this browser and stores the row for the signed-in user.
 * Throws on permission denial / missing keys so the UI can explain.
 */
export async function subscribeToPush(userId: string): Promise<PushSubscription> {
  if (!isPushSupported()) throw new Error("unsupported");
  const publicKey = await getVapidPublicKey();
  if (!publicKey) throw new Error("not_configured");

  const registration = await readyRegistration();
  let subscription = await registration.pushManager.getSubscription();

  if (!subscription) {
    // This call is what triggers the browser permission prompt — it only
    // ever runs from the user's explicit toggle click.
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
    });
  }

  const p256dh = arrayBufferToBase64Url(subscription.getKey("p256dh"));
  const auth = arrayBufferToBase64Url(subscription.getKey("auth"));
  if (!p256dh || !auth) throw new Error("missing_keys");

  const { error } = await db.from("push_subscriptions").upsert(
    {
      user_id: userId,
      endpoint: subscription.endpoint,
      p256dh,
      auth,
      user_agent: navigator.userAgent.slice(0, 300),
      updated_at: new Date().toISOString(),
    },
    { onConflict: "endpoint" }
  );
  if (error) throw error;
  return subscription;
}

/** Removes this browser's subscription row, then unsubscribes locally. */
export async function unsubscribeFromPush(): Promise<void> {
  const subscription = await getExistingPushSubscription();
  if (!subscription) return;
  await db
    .from("push_subscriptions")
    .delete()
    .eq("endpoint", subscription.endpoint);
  await subscription.unsubscribe().catch(() => false);
}

/** Real subscriber count for the admin composer (admin SELECT policy). */
export async function fetchPushSubscriberCount(): Promise<number | null> {
  try {
    const { count, error } = await db
      .from("push_subscriptions")
      .select("id", { count: "exact", head: true });
    if (error) return null;
    return typeof count === "number" ? count : null;
  } catch {
    return null;
  }
}
