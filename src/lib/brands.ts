import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

// Roadmap step 9: managed brands (table `brands`, migration
// 20261208300000). The table is newer than the generated types, so all
// access goes through `(supabase as any)` like the other programme code.
// Every fetch fails soft (empty result) so the storefront keeps working
// before the migration is applied.

export interface Brand {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  description: string | null;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

const db = supabase as any;

export function slugifyBrand(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function mapBrand(r: any): Brand {
  return {
    id: r.id,
    name: r.name,
    slug: r.slug,
    logoUrl: r.logo_url ?? null,
    description: r.description ?? null,
    isActive: r.is_active ?? true,
    sortOrder: r.sort_order ?? 0,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function fetchBrands(activeOnly = false): Promise<Brand[]> {
  let q = db
    .from("brands")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("name", { ascending: true });
  if (activeOnly) q = q.eq("is_active", true);
  const { data, error } = await q;
  if (error || !data) return [];
  return data.map(mapBrand);
}

export function useBrands(activeOnly = true) {
  return useQuery({
    queryKey: ["brands", activeOnly ? "active" : "all"],
    queryFn: () => fetchBrands(activeOnly),
    staleTime: 5 * 60 * 1000,
  });
}

export async function fetchBrandBySlug(slug: string): Promise<Brand | null> {
  const { data, error } = await db
    .from("brands")
    .select("*")
    .eq("slug", slug)
    .eq("is_active", true)
    .maybeSingle();
  if (error || !data) return null;
  return mapBrand(data);
}

export function useBrandBySlug(slug: string | undefined) {
  return useQuery({
    queryKey: ["brand", slug],
    queryFn: () => fetchBrandBySlug(slug || ""),
    enabled: !!slug,
    staleTime: 5 * 60 * 1000,
  });
}

/**
 * Real per-brand product counts. Scans only the light `brand_id` column
 * (paginated — PostgREST caps each response at 1000 rows) and tallies
 * client-side, so counts always reflect the live products table.
 */
export async function fetchBrandProductCounts(): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  const pageSize = 1000;
  let from = 0;
  for (;;) {
    const { data, error } = await db
      .from("products")
      .select("brand_id")
      .not("brand_id", "is", null)
      .order("id", { ascending: true })
      .range(from, from + pageSize - 1);
    if (error || !data || data.length === 0) break;
    for (const r of data) {
      if (r.brand_id) counts.set(r.brand_id, (counts.get(r.brand_id) || 0) + 1);
    }
    if (data.length < pageSize) break;
    from += pageSize;
  }
  return counts;
}

export function useBrandProductCounts() {
  return useQuery({
    queryKey: ["brand-product-counts"],
    queryFn: fetchBrandProductCounts,
    staleTime: 5 * 60 * 1000,
  });
}
