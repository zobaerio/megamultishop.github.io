import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Product } from "@/types";

// ShopBase serves product images from /public/uploads/shop/products/ — the
// /images/product/ variant 404s, so normalize any legacy URL to the live path.
export function fixImageUrl(u: string): string {
  return u.replace("shopbasebd.com/images/product/", "shopbasebd.com/public/uploads/shop/products/");
}

function mapDbProduct(p: any): Product {
  return {
    id: p.id,
    name: p.name,
    slug: p.slug,
    price: p.price,
    discountPrice: p.discount_price ?? undefined,
    stock: p.stock,
    category: p.category,
    description: p.description || "",
    images: (p.images || []).map((u: string) => fixImageUrl(u)),
    rating: p.rating ?? 4.0,
    reviewCount: p.review_count ?? 0,
    sizes: p.sizes || [],
    shopName: p.shop_name ?? null,
    resellerId: p.reseller_id ?? null,
    createdAt: p.created_at,
    productType: p.product_type ?? "own",
    sourcePlatform: p.source_platform ?? null,
    sourceUrl: p.source_url ?? null,
    affiliateUrl: p.affiliate_url ?? null,
    buttonText: p.button_text ?? null,
  };
}

export function useProductsByReseller(resellerId: string | null) {
  const { data, isLoading } = useQuery({
    queryKey: ["products", "reseller", resellerId],
    queryFn: async () => {
      if (!resellerId) return [];
      const { data } = await supabase
        .from("products")
        .select("*")
        .eq("reseller_id", resellerId)
        .order("created_at", { ascending: false });
      return (data || []).map(mapDbProduct);
    },
    enabled: !!resellerId,
    staleTime: 5 * 60 * 1000,
  });
  return { products: data || [], loading: isLoading };
}

async function fetchAllProducts(): Promise<Product[]> {
  // PostgREST caps each response at 1000 rows, so page through with range
  // until every product is fetched — a single .limit() silently drops the rest.
  const pageSize = 1000;
  const rows: any[] = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await supabase
      .from("products")
      .select("*")
      .order("created_at", { ascending: false })
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error || !data || data.length === 0) break;
    rows.push(...data);
    if (data.length < pageSize) break;
  }
  return rows.map(mapDbProduct);
}

export function useAllProducts() {
  const { data, isLoading } = useQuery({
    queryKey: ["products"],
    queryFn: fetchAllProducts,
    staleTime: 5 * 60 * 1000, // 5 min cache
  });
  return { products: data || [], loading: isLoading };
}

export function useFeaturedProducts(limit = 12) {
  const { data, isLoading } = useQuery({
    queryKey: ["products", "featured", limit],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("*")
        .not("discount_price", "is", null)
        .order("created_at", { ascending: false })
        .limit(limit);
      return (data || []).map(mapDbProduct).filter(p => p.discountPrice && p.discountPrice < p.price);
    },
    staleTime: 5 * 60 * 1000,
  });
  return { products: data || [], loading: isLoading };
}

export function useNewArrivals(limit = 6) {
  const { data, isLoading } = useQuery({
    queryKey: ["products", "new-arrivals", limit],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit);
      return (data || []).map(mapDbProduct);
    },
    staleTime: 5 * 60 * 1000,
  });
  return { products: data || [], loading: isLoading };
}

export function useProductBySlug(slug: string) {
  const { data, isLoading } = useQuery({
    queryKey: ["product", slug],
    queryFn: async () => {
      if (!slug) return null;
      const { data } = await supabase
        .from("products")
        .select("*")
        .eq("slug", slug)
        .single();
      return data ? mapDbProduct(data) : null;
    },
    enabled: !!slug,
    staleTime: 5 * 60 * 1000,
  });
  return { product: data ?? null, loading: isLoading };
}

export function useRelatedProducts(category: string, excludeId: string) {
  const { data } = useQuery({
    queryKey: ["products", "related", category, excludeId],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("*")
        .eq("category", category)
        .neq("id", excludeId)
        .limit(6);
      return (data || []).map(mapDbProduct);
    },
    enabled: !!category,
    staleTime: 5 * 60 * 1000,
  });
  return data || [];
}
