import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Product, ProductSpec } from "@/types";

// Roadmap step 10: product extras (migration 20261208310000 — video,
// specifications, tags, per-product warranty/return text, Frequently
// Bought Together). The new columns/RPC are newer than the generated
// types, so access goes through `(supabase as any)` like the other
// programme code, and every helper fails soft so the storefront keeps
// working before the migration is applied.

const db = supabase as any;

/**
 * Normalize the specifications JSONB into a clean {label, value} list.
 * Accepts the canonical array form ([{label, value}, ...]) and, for
 * robustness, a plain object ({"Fabric": "Cotton", ...}).
 */
export function normalizeSpecs(raw: unknown): ProductSpec[] | null {
  if (!raw) return null;
  const rows: ProductSpec[] = [];
  if (Array.isArray(raw)) {
    for (const r of raw) {
      if (r && typeof r === "object") {
        const label = String((r as any).label ?? "").trim();
        const value = String((r as any).value ?? "").trim();
        if (label && value) rows.push({ label, value });
      }
    }
  } else if (typeof raw === "object") {
    for (const [label, value] of Object.entries(raw as Record<string, unknown>)) {
      const v = String(value ?? "").trim();
      if (label.trim() && v) rows.push({ label: label.trim(), value: v });
    }
  }
  return rows.length > 0 ? rows : null;
}

/** Split a comma-separated admin input into a clean tag list. */
export function parseTagsInput(input: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of (input || "").split(",")) {
    const tag = t.trim();
    if (tag && !seen.has(tag.toLowerCase())) {
      seen.add(tag.toLowerCase());
      out.push(tag);
    }
  }
  return out;
}

export type ProductVideo =
  | { kind: "youtube"; embedUrl: string }
  | { kind: "file"; url: string }
  | { kind: "iframe"; embedUrl: string };

/**
 * Turn a stored video URL into something renderable: a YouTube embed
 * URL, a direct <video> file, or (for other known embed hosts) an
 * iframe. Returns null for anything unrecognized so the gallery
 * simply skips the video slide.
 */
export function parseProductVideo(url: string | null | undefined): ProductVideo | null {
  const u = (url || "").trim();
  if (!u) return null;
  const yt = u.match(
    /(?:youtube\.com\/(?:watch\?[^#]*v=|embed\/|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{6,20})/
  );
  if (yt) return { kind: "youtube", embedUrl: `https://www.youtube.com/embed/${yt[1]}` };
  if (/player\.vimeo\.com\/video\/\d+/.test(u) || /vimeo\.com\/\d+/.test(u)) {
    const id = u.match(/(\d{6,})/)?.[1];
    if (id) return { kind: "iframe", embedUrl: `https://player.vimeo.com/video/${id}` };
    return null;
  }
  if (/\.(mp4|webm|ogg)(\?.*)?$/i.test(u)) return { kind: "file", url: u };
  if (/^https?:\/\//i.test(u)) return { kind: "iframe", embedUrl: u };
  return null;
}

/* ── Frequently Bought Together (real co-purchase data) ── */

export interface CoPurchase {
  productId: string;
  coOrders: number;
}

/**
 * Real co-purchase counts from the `frequently_bought_together` RPC
 * (aggregates only — see the migration). Fails soft to [] before the
 * migration is applied or when the product has no shared orders.
 */
export async function fetchFrequentlyBought(
  productId: string,
  limit = 4
): Promise<CoPurchase[]> {
  if (!productId) return [];
  const { data, error } = await db.rpc("frequently_bought_together", {
    p_product_id: productId,
    p_limit: limit,
  });
  if (error || !data) return [];
  return (data as any[])
    .map((r) => ({ productId: r.product_id as string, coOrders: Number(r.co_orders) || 0 }))
    .filter((r) => r.productId);
}

export function useFrequentlyBought(productId: string | undefined, limit = 4) {
  return useQuery({
    queryKey: ["fbt", productId, limit],
    queryFn: () => fetchFrequentlyBought(productId || "", limit),
    enabled: !!productId,
    staleTime: 5 * 60 * 1000,
  });
}

/** Fetch full product rows by id (for FBT companions). Fails soft to []. */
export async function fetchProductsByIds(ids: string[]): Promise<any[]> {
  if (ids.length === 0) return [];
  const { data, error } = await db.from("products").select("*").in("id", ids);
  if (error || !data) return [];
  return data;
}

/** Minimum shared orders before co-purchase data counts as a real signal. */
export const FBT_MIN_SHARED_ORDERS = 2;

export const effectivePrice = (p: Product) => p.discountPrice ?? p.price;
