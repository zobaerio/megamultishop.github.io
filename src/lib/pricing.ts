/**
 * Step 16 (wholesale): quantity price tiers — pure helpers, no I/O.
 *
 * A product's tiers live in products.price_tiers as
 * [{ minQty, unitPrice }] (JSONB). The unit price for a cart line is
 * ALWAYS derived here from the live product row, so cart, checkout,
 * POS and order items can never disagree about the math, and a tier
 * can only ever LOWER the unit price below the normal selling price
 * (discount_price || price) — a mis-entered higher tier is ignored.
 */

import type { PriceTier } from "@/types";

export type { PriceTier };

/** Accepts the raw JSONB value (array of {min_qty| minQty, unit_price|unitPrice}). */
export function normalizePriceTiers(raw: unknown): PriceTier[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Map<number, number>();
  for (const row of raw as any[]) {
    const minQty = Math.floor(Number(row?.minQty ?? row?.min_qty));
    const unitPrice = Number(row?.unitPrice ?? row?.unit_price);
    if (!Number.isFinite(minQty) || minQty < 2) continue;
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) continue;
    // On duplicate thresholds keep the cheaper price (customer-fair).
    const prev = seen.get(minQty);
    if (prev === undefined || unitPrice < prev) seen.set(minQty, unitPrice);
  }
  return Array.from(seen.entries())
    .map(([minQty, unitPrice]) => ({ minQty, unitPrice }))
    .sort((a, b) => a.minQty - b.minQty);
}

/** Serialise tiers back to the stored JSONB shape. */
export function tiersToJson(tiers: PriceTier[]): { min_qty: number; unit_price: number }[] {
  return normalizePriceTiers(tiers).map((t) => ({ min_qty: t.minQty, unit_price: t.unitPrice }));
}

export function baseUnitPrice(product: { price: number; discountPrice?: number | null }): number {
  return product.discountPrice || product.price;
}

/** The tier that applies at a quantity, if it beats the base price. */
export function tierForQty(
  product: { price: number; discountPrice?: number | null; priceTiers?: PriceTier[] | null },
  quantity: number
): PriceTier | null {
  const tiers = product.priceTiers;
  if (!tiers || tiers.length === 0 || quantity < 1) return null;
  const base = baseUnitPrice(product);
  let best: PriceTier | null = null;
  for (const tier of tiers) {
    if (quantity >= tier.minQty && tier.unitPrice < base) {
      if (!best || tier.minQty > best.minQty) best = tier;
    }
  }
  return best;
}

/** Effective per-unit price for a line of `quantity` of this product. */
export function unitPriceFor(
  product: { price: number; discountPrice?: number | null; priceTiers?: PriceTier[] | null },
  quantity: number
): number {
  const tier = tierForQty(product, quantity);
  return tier ? tier.unitPrice : baseUnitPrice(product);
}
