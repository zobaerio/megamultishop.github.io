import { Link } from "react-router-dom";
import { ArrowRight, type LucideIcon } from "lucide-react";
import ProductCard from "@/components/product/ProductCard";
import { useWishlist } from "@/hooks/useWishlist";
import type { Product } from "@/types";

type Props = {
  eyebrow: string;
  eyebrowIcon: LucideIcon;
  title: string;
  products: Product[];
  viewAllHref?: string;
  loading?: boolean;
};

/** Shared homepage product section (roadmap step 3 rails). */
export default function ProductRail({ eyebrow, eyebrowIcon: Icon, title, products, viewAllHref, loading }: Props) {
  const wishlist = useWishlist();
  if (!loading && products.length === 0) return null;
  return (
    <section className="container py-8">
      <div className="mb-5 flex items-end justify-between gap-3">
        <div>
          <p className="mb-1 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
            <Icon className="h-3.5 w-3.5" />
            {eyebrow}
          </p>
          <h2 className="font-display text-xl font-extrabold text-foreground sm:text-2xl">{title}</h2>
        </div>
        {viewAllHref && (
          <Link
            to={viewAllHref}
            className="hidden shrink-0 items-center gap-1 rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold shadow-card transition-all hover:border-primary hover:text-primary sm:inline-flex"
          >
            সব দেখুন <ArrowRight className="h-4 w-4" />
          </Link>
        )}
      </div>
      {loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="animate-pulse space-y-2 rounded-xl border border-border bg-card p-2">
              <div className="aspect-square rounded-lg bg-muted" />
              <div className="h-3 w-3/4 rounded bg-muted" />
              <div className="h-3 w-1/2 rounded bg-muted" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {products.map((product) => (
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
