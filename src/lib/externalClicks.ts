import { supabase } from "@/integrations/supabase/client";

function detectDevice(): string {
  const ua = navigator.userAgent || "";
  if (/iPad|Tablet/i.test(ua)) return "tablet";
  if (/Mobi|Android|iPhone/i.test(ua)) return "mobile";
  return "desktop";
}

/** Records a "Buy on {Platform}" click. Never throws — tracking must not block navigation. */
export async function trackExternalClick(params: {
  productId: string;
  sourcePlatform?: string | null;
}) {
  try {
    await supabase.from("external_clicks").insert({
      product_id: params.productId,
      source_platform: params.sourcePlatform || null,
      device_type: detectDevice(),
      referrer: typeof document !== "undefined" ? document.referrer || null : null,
    });
  } catch {
    /* ignore analytics failures */
  }
}

/** Opens the external product URL in a new tab after logging the click. */
export function openExternalProduct(params: {
  productId: string;
  url: string;
  sourcePlatform?: string | null;
}) {
  void trackExternalClick(params);
  window.open(params.url, "_blank", "noopener,noreferrer");
}
