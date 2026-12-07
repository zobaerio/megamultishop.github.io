import ProductCard from "@/components/product/ProductCard";
import { useFeaturedProducts } from "@/hooks/useProducts";
import { useWishlist } from "@/hooks/useWishlist";

export default function FeaturedProducts() {
  const { products: featured, loading } = useFeaturedProducts(12);
  const wishlist = useWishlist();

  if (!loading && featured.length === 0) return null;

  return (
    <section className="container py-8">
      <div className="flex items-center justify-between mb-5">
        <h2 className="text-xl sm:text-2xl font-display font-bold text-foreground">
          🔥 Featured Deals
        </h2>
      </div>
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="bg-card rounded-xl border border-border p-2 space-y-2 animate-pulse">
              <div className="aspect-square rounded-lg bg-muted" />
              <div className="h-3 bg-muted rounded w-3/4" />
              <div className="h-3 bg-muted rounded w-1/2" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
          {featured.map((product) => (
            <ProductCard
              key={product.id}
              product={product}
              isWishlisted={wishlist.isInWishlist(product.id)}
              onToggleWishlist={() => wishlist.toggleWishlist(product.id)}
            />
          ))}
        </div>
      )}
    </section>
  );
}
