import { supabase } from "@/integrations/supabase/client";
import type { Product } from "@/types";
import { mapDbProduct } from "@/hooks/useProducts";

/**
 * Step 11 (marketing) client helpers: bundles, loyalty, cart snapshots.
 *
 * Everything here fails SOFT (step 9/10 pattern): if migration
 * 20261208320000 has not been applied yet, queries error and the
 * helpers return empty/null, so the shop renders exactly as before —
 * no bundle section, no loyalty UI, no snapshot sync.
 */

const db = supabase as any;

/* ── Bundles ─────────────────────────────────────────────────────── */

export type BundleItem = {
  productId: string;
  quantity: number;
  product: Product | null;
};

export type Bundle = {
  id: string;
  name: string;
  description: string | null;
  bundlePrice: number;
  isActive: boolean;
  sortOrder: number;
  items: BundleItem[];
  /** Sum of the components' current selling prices (one set). */
  regularTotal: number;
};

export const ACTIVE_BUNDLE_KEY = "mms_active_bundle";

function mapBundle(row: any, items: BundleItem[]): Bundle {
  const regularTotal = items.reduce((sum, it) => {
    if (!it.product) return sum;
    const price = it.product.discountPrice || it.product.price;
    return sum + price * it.quantity;
  }, 0);
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? null,
    bundlePrice: Number(row.bundle_price) || 0,
    isActive: row.is_active !== false,
    sortOrder: Number(row.sort_order) || 0,
    items,
    regularTotal,
  };
}

/** Active bundles with their component products resolved. */
export async function fetchActiveBundles(): Promise<Bundle[]> {
  try {
    const { data: bundles, error } = await db
      .from("bundles")
      .select("*")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });
    if (error || !bundles?.length) return [];
    return await hydrateBundles(bundles);
  } catch {
    return [];
  }
}

/** All bundles incl. inactive (admin). */
export async function fetchAllBundles(): Promise<Bundle[]> {
  try {
    const { data: bundles, error } = await db
      .from("bundles")
      .select("*")
      .order("sort_order", { ascending: true });
    if (error || !bundles) return [];
    return await hydrateBundles(bundles);
  } catch {
    return [];
  }
}

async function hydrateBundles(bundleRows: any[]): Promise<Bundle[]> {
  const { data: itemRows } = await db
    .from("bundle_items")
    .select("*")
    .in("bundle_id", bundleRows.map((b) => b.id));
  const items = (itemRows || []) as any[];
  const productIds = Array.from(new Set(items.map((i) => i.product_id)));
  const productById = new Map<string, Product>();
  if (productIds.length > 0) {
    const { data: products } = await db.from("products").select("*").in("id", productIds);
    (products || []).forEach((p: any) => productById.set(p.id, mapDbProduct(p)));
  }
  return bundleRows.map((row) =>
    mapBundle(
      row,
      items
        .filter((i) => i.bundle_id === row.id)
        .map((i) => ({
          productId: i.product_id,
          quantity: Number(i.quantity) || 1,
          product: productById.get(i.product_id) || null,
        }))
    )
  );
}

/**
 * Server-side bundle quote for the current cart. Returns the taka
 * discount (0 when the cart doesn't hold the full set, the bundle is
 * inactive, or the RPC doesn't exist yet).
 */
export async function fetchBundleDiscount(
  bundleId: string,
  cartItems: { productId: string; quantity: number }[]
): Promise<number> {
  try {
    const { data, error } = await db.rpc("bundle_discount_for", {
      _bundle_id: bundleId,
      _items: cartItems.map((i) => ({ product_id: i.productId, quantity: i.quantity })),
    });
    if (error) return 0;
    return Number(data) || 0;
  } catch {
    return 0;
  }
}

/* ── Loyalty ─────────────────────────────────────────────────────── */

export type LoyaltyConfig = {
  enabled: boolean;
  takaPerPoint: number;
  pointValueTaka: number;
  minRedeemPoints: number;
};

export const LOYALTY_SETTING_KEYS = [
  "loyalty_enabled",
  "loyalty_taka_per_point",
  "loyalty_point_value_taka",
  "loyalty_min_redeem_points",
] as const;

export const LOYALTY_DEFAULTS: LoyaltyConfig = {
  enabled: true,
  takaPerPoint: 100,
  pointValueTaka: 1,
  minRedeemPoints: 50,
};

export async function fetchLoyaltyConfig(): Promise<LoyaltyConfig> {
  try {
    const { data } = await supabase
      .from("site_settings")
      .select("key, value")
      .in("key", LOYALTY_SETTING_KEYS as unknown as string[]);
    const map = new Map((data || []).map((r: any) => [r.key, r.value || ""]));
    const num = (key: string, fallback: number) => {
      const n = Number(map.get(key));
      return Number.isFinite(n) && n > 0 ? n : fallback;
    };
    return {
      enabled: map.has("loyalty_enabled")
        ? String(map.get("loyalty_enabled")).toLowerCase() === "true"
        : LOYALTY_DEFAULTS.enabled,
      takaPerPoint: num("loyalty_taka_per_point", LOYALTY_DEFAULTS.takaPerPoint),
      pointValueTaka: num("loyalty_point_value_taka", LOYALTY_DEFAULTS.pointValueTaka),
      minRedeemPoints: num("loyalty_min_redeem_points", LOYALTY_DEFAULTS.minRedeemPoints),
    };
  } catch {
    return LOYALTY_DEFAULTS;
  }
}

/** The signed-in user's points balance; null when unavailable. */
export async function fetchLoyaltyBalance(userId: string): Promise<number | null> {
  try {
    const { data, error } = await db
      .from("loyalty_balances")
      .select("balance")
      .eq("user_id", userId)
      .maybeSingle();
    if (error) return null;
    return data ? Number(data.balance) || 0 : 0;
  } catch {
    return null;
  }
}

export type LoyaltyQuote = {
  points: number;
  discount: number;
  balance: number;
  minPoints: number;
  pointValue: number;
};

/** Server quote for a redemption (read-only; checkout re-clamps). */
export async function fetchLoyaltyQuote(points: number): Promise<LoyaltyQuote | null> {
  try {
    const { data, error } = await db.rpc("loyalty_redeem_quote", { p_points: points });
    if (error || !data) return null;
    return {
      points: Number(data.points) || 0,
      discount: Number(data.discount) || 0,
      balance: Number(data.balance) || 0,
      minPoints: Number(data.min_points) || 0,
      pointValue: Number(data.point_value) || 0,
    };
  } catch {
    return null;
  }
}

export type LoyaltyTxn = {
  id: string;
  type: string;
  points: number;
  balanceAfter: number;
  note: string | null;
  createdAt: string;
};

export async function fetchLoyaltyHistory(userId: string): Promise<LoyaltyTxn[] | null> {
  try {
    const { data, error } = await db
      .from("loyalty_transactions")
      .select("id, type, points, balance_after, note, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) return null;
    return (data || []).map((r: any) => ({
      id: r.id,
      type: r.type,
      points: Number(r.points) || 0,
      balanceAfter: Number(r.balance_after) || 0,
      note: r.note ?? null,
      createdAt: r.created_at,
    }));
  } catch {
    return null;
  }
}

/* ── Cart snapshots (abandoned-cart recovery, in-app half) ──────── */

export type CartSnapshotItem = {
  productId: string;
  name: string;
  image: string | null;
  unitPrice: number;
  quantity: number;
  selectedSize?: string;
};

/** Upsert the user's server-side cart snapshot. Silent on failure. */
export async function saveCartSnapshot(
  userId: string,
  items: CartSnapshotItem[],
  subtotal: number
): Promise<void> {
  try {
    if (items.length === 0) {
      await db.from("cart_snapshots").delete().eq("user_id", userId);
      return;
    }
    await db.from("cart_snapshots").upsert(
      {
        user_id: userId,
        items,
        subtotal,
        item_count: items.reduce((s, i) => s + i.quantity, 0),
      },
      { onConflict: "user_id" }
    );
  } catch {
    /* pre-migration or offline — the local cart is unaffected */
  }
}
