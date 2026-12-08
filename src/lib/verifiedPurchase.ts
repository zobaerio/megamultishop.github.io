import { supabase } from "@/integrations/supabase/client";

/**
 * Roadmap step 6 — verified purchase.
 *
 * A reviewer is a verified buyer of a product ONLY when they have an order
 * with order_status 'delivered' or 'completed' containing that product.
 * The check lives in the DB (RPC `verified_reviewers`, SECURITY DEFINER)
 * because the product page is public and ordinary users cannot read other
 * people's orders. It returns only user_ids that already have a review on
 * the product, so it exposes no buyer list.
 *
 * Returns the set of verified reviewer user_ids for the product.
 * On any error returns an empty set — a badge must never show on weak
 * evidence, so failure means "not verified".
 */
export async function fetchVerifiedReviewers(productId: string): Promise<Set<string>> {
  try {
    const { data, error } = await (supabase as any).rpc("verified_reviewers", {
      p_product_id: productId,
    });
    if (error || !data) return new Set();
    return new Set((data as string[]).filter(Boolean));
  } catch {
    return new Set();
  }
}
