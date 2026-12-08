import { useMemo } from "react";
import { BadgePercent, Crown, History, TrendingUp } from "lucide-react";
import ProductRail from "./ProductRail";
import { useAllProducts } from "@/hooks/useProducts";
import type { Product } from "@/types";

/**
 * Homepage discovery rails (roadmap step 3): Best Selling, Today's Deals,
 * Trending and Recently Viewed — all computed from the live catalogue.
 * No sales ledger exists yet, so Best Selling ranks by review count +
 * rating and Trending by rating among recent arrivals; both are honest
 * proxies until real order data can drive them.
 */
export default function DiscoverySections() {
  const { products, loading } = useAllProducts();

  const { bestSelling, todaysDeals, trending } = useMemo(() => {
    const inStock = products.filter((p) => p.stock > 0);
    const byReviews = [...inStock].sort(
      (a, b) => b.reviewCount - a.reviewCount || b.rating - a.rating
    );
    const discountPct = (p: Product) =>
      p.discountPrice && p.discountPrice < p.price ? (p.price - p.discountPrice) / p.price : 0;
    const deals = inStock
      .filter((p) => discountPct(p) > 0)
      .sort((a, b) => discountPct(b) - discountPct(a));
    const cutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
    const recent = inStock.filter((p) => new Date(p.createdAt).getTime() >= cutoff);
    const trendPool = recent.length >= 6 ? recent : inStock;
    const trend = [...trendPool].sort(
      (a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount
    );
    return {
      bestSelling: byReviews.slice(0, 12),
      todaysDeals: deals.slice(0, 12),
      trending: trend.slice(0, 6),
    };
  }, [products]);

  return (
    <>
      <ProductRail
        eyebrow="Best Selling"
        eyebrowIcon={Crown}
        title="সবচেয়ে বেশি বিক্রিত"
        products={bestSelling}
        viewAllHref="/products"
        loading={loading}
      />
      <ProductRail
        eyebrow="Today's Deals"
        eyebrowIcon={BadgePercent}
        title="আজকের সেরা ডিল"
        products={todaysDeals}
        viewAllHref="/products"
        loading={loading}
      />
      <ProductRail
        eyebrow="Trending"
        eyebrowIcon={TrendingUp}
        title="এখন ট্রেন্ডিং"
        products={trending}
        viewAllHref="/products"
        loading={loading}
      />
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
      .slice(0, 12);
  }, [products]);

  if (!loading && recent.length === 0) return null;
  return (
    <ProductRail
      eyebrow="Recently Viewed"
      eyebrowIcon={History}
      title="আপনি সম্প্রতি দেখেছেন"
      products={recent}
      loading={loading && recent.length === 0}
    />
  );
}
