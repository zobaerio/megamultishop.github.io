import { useMemo } from "react";
import ProductRail from "./ProductRail";
import { useAllProducts } from "@/hooks/useProducts";
import type { Product } from "@/types";

/**
 * Homepage curated rails (2026-12-12 redesign): জনপ্রিয় প্রোডাক্ট and
 * আজকের সেরা ডিল — computed from the live catalogue. No sales ledger
 * exists yet, so "popular" ranks by review count + rating (honest
 * proxy, no invented sales numbers); deals rank by real discount %.
 */
function useRails() {
  const { products, loading } = useAllProducts();

  const { popular, todaysDeals } = useMemo(() => {
    const inStock = products.filter((p) => p.stock > 0);
    const byReviews = [...inStock].sort(
      (a, b) => b.reviewCount - a.reviewCount || b.rating - a.rating
    );
    const discountPct = (p: Product) =>
      p.discountPrice && p.discountPrice < p.price ? (p.price - p.discountPrice) / p.price : 0;
    const deals = inStock
      .filter((p) => discountPct(p) > 0)
      .sort((a, b) => discountPct(b) - discountPct(a));
    // Catalogue holds duplicate SKUs under near-identical names —
    // dedupe so a rail never shows the same product twice.
    const dedupe = (list: Product[]) => {
      const seen = new Set<string>();
      return list.filter((p) => {
        const key = p.name.toLowerCase().replace(/[-\s]\d+$/, "").trim();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
    };
    return {
      popular: dedupe(byReviews).slice(0, 10),
      todaysDeals: dedupe(deals).slice(0, 10),
    };
  }, [products]);

  return { popular, todaysDeals, loading };
}

export function PopularRail() {
  const { popular, loading } = useRails();
  return (
    <ProductRail
      eyebrow="Popular Picks"
      title="জনপ্রিয় প্রোডাক্ট"
      products={popular}
      viewAllHref="/products"
      loading={loading}
    />
  );
}

export function DealsRail() {
  const { todaysDeals, loading } = useRails();
  return (
    <ProductRail
      eyebrow="Today's Deals"
      title="আজকের সেরা ডিল"
      products={todaysDeals}
      viewAllHref="/products"
      loading={loading}
    />
  );
}

export default function DiscoverySections() {
  return (
    <>
      <PopularRail />
      <DealsRail />
    </>
  );
}

export function RecentlyViewedRail() {
  const { products, loading } = useAllProducts();
  const recent = useMemo(() => {
    let ids: string[] = [];
    try {
      ids = JSON.parse(localStorage.getItem("mms_recently_viewed") || "[]");
    } catch {
      ids = [];
    }
    const byId = new Map(products.map((p) => [p.id, p]));
    return ids
      .map((id) => byId.get(id))
      .filter((p): p is Product => !!p)
      .slice(0, 10);
  }, [products]);

  if (!loading && recent.length === 0) return null;
  return (
    <ProductRail
      eyebrow="Recently Viewed"
      title="আপনি সম্প্রতি দেখেছেন"
      products={recent}
      loading={loading && recent.length === 0}
    />
  );
}
