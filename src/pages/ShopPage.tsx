import { useParams, Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import ProductCard from "@/components/product/ProductCard";
import BackButton from "@/components/ui/BackButton";
import { Store, Package, Loader2 } from "lucide-react";
import type { Product } from "@/types";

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
    images: p.images || [],
    rating: p.rating ?? 4.0,
    reviewCount: p.review_count ?? 0,
    sizes: p.sizes || [],
    shopName: p.shop_name ?? null,
    resellerId: p.reseller_id ?? null,
    createdAt: p.created_at,
  };
}

export default function ShopPage() {
  const { shopname } = useParams<{ shopname: string }>();
  const decodedShop = decodeURIComponent(shopname || "");

  const { data: products, isLoading } = useQuery({
    queryKey: ["shop-products", decodedShop],
    queryFn: async () => {
      const { data } = await supabase
        .from("products")
        .select("*")
        .eq("shop_name", decodedShop)
        .order("created_at", { ascending: false });
      return (data || []).map(mapDbProduct);
    },
    enabled: !!decodedShop,
    staleTime: 5 * 60 * 1000,
  });

  if (isLoading) {
    return (
      <div className="container py-16 flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="container py-6">
      <BackButton />
      <div className="bg-gradient-to-r from-primary/15 via-card to-primary/10 rounded-xl border border-border p-6 mb-6">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-14 h-14 rounded-full bg-primary text-primary-foreground flex items-center justify-center text-2xl">
            <Store className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl font-display font-bold text-foreground">{decodedShop}</h1>
            <p className="text-sm text-muted-foreground">
              {products?.length || 0} products • Mega Multi Shop verified seller
            </p>
          </div>
        </div>
      </div>

      {products && products.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      ) : (
        <div className="text-center py-16 bg-card rounded-lg border border-border">
          <Package className="w-12 h-12 mx-auto text-muted-foreground/50 mb-3" />
          <p className="text-muted-foreground">এই শপে এখনো কোনো প্রোডাক্ট নেই</p>
          <Link to="/products" className="mt-3 inline-block text-primary hover:underline text-sm">
            Browse all products
          </Link>
        </div>
      )}
    </div>
  );
}
