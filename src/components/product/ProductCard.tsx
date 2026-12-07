import { Link } from "react-router-dom";
import { ShoppingCart, Star, Heart, Package, ExternalLink } from "lucide-react";
import { Product } from "@/types";
import { useCart } from "@/context/CartContext";
import { toast } from "sonner";


interface ProductCardProps {
  product: Product;
  isWishlisted?: boolean;
  onToggleWishlist?: () => void;
}

export default function ProductCard({ product, isWishlisted, onToggleWishlist }: ProductCardProps) {
  const { addToCart } = useCart();
  const discount = product.discountPrice
    ? Math.round(((product.price - product.discountPrice) / product.price) * 100)
    : 0;

  const externalUrl = product.affiliateUrl || product.sourceUrl || null;
  const isExternal = product.productType === "external" && !!externalUrl;
  const platform = product.sourcePlatform || "Store";

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    addToCart(product);
    toast.success(`${product.name} added to cart!`);
  };


  const handleWishlist = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onToggleWishlist?.();
  };

  return (
    <Link
      to={`/product/${product.slug}`}
      className="group bg-card rounded-lg border border-border overflow-hidden shadow-card hover:shadow-hover transition-all duration-300 hover:-translate-y-1 flex flex-col"
    >
      <div className="relative aspect-square bg-muted overflow-hidden">
        {product.images && product.images.length > 0 && product.images[0] ? (
          <img src={product.images[0]} alt={product.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-muted to-muted/60 text-muted-foreground p-4">
            <Package className="w-10 h-10 mb-2 opacity-40" />
            <span className="font-display text-xs text-center line-clamp-2 opacity-60">{product.name}</span>
          </div>
        )}
        {discount > 0 && (
          <span className="absolute top-2 left-2 px-2 py-0.5 text-xs font-bold rounded bg-secondary text-secondary-foreground">
            -{discount}%
          </span>
        )}
        {onToggleWishlist && (
          <button
            onClick={handleWishlist}
            className="absolute top-2 right-2 p-1.5 rounded-full bg-card/80 backdrop-blur border border-border hover:bg-card transition-colors"
          >
            <Heart className={`w-3.5 h-3.5 ${isWishlisted ? "fill-destructive text-destructive" : "text-muted-foreground"}`} />
          </button>
        )}
        {product.sizes && product.sizes.length > 0 && (
          <span className="absolute bottom-2 left-2 px-1.5 py-0.5 text-[10px] font-medium rounded bg-primary/90 text-primary-foreground backdrop-blur">
            {product.sizes.join(' · ')}
          </span>
        )}
        {isExternal && (
          <span className="absolute bottom-2 right-2 flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-bold rounded bg-accent text-accent-foreground backdrop-blur">
            <ExternalLink className="w-2.5 h-2.5" />
            {platform}
          </span>
        )}
        {product.stock === 0 && (
          <div className="absolute inset-0 bg-foreground/50 flex items-center justify-center">
            <span className="px-3 py-1 bg-card text-foreground rounded font-bold text-sm">
              Out of Stock
            </span>
          </div>
        )}
      </div>

      <div className="p-3 flex flex-col flex-1">
        <h3 className="text-sm font-medium text-foreground line-clamp-2 mb-1 group-hover:text-primary transition-colors">
          {product.name}
        </h3>
        {product.shopName && (
          <Link
            to={`/shop/${encodeURIComponent(product.shopName)}`}
            onClick={(e) => e.stopPropagation()}
            className="text-[11px] text-primary hover:underline truncate mb-1"
          >
            🏪 {product.shopName}
          </Link>
        )}
        <div className="flex items-center gap-1 mb-2">
          <Star className="w-3.5 h-3.5 fill-accent text-accent" />
          <span className="text-xs text-muted-foreground">
            {product.rating} ({product.reviewCount})
          </span>
        </div>
        <div className="mt-auto flex items-center justify-between">
          <div>
            {product.discountPrice ? (
              <>
                <span className="text-base font-bold text-primary">৳{product.discountPrice}</span>
                <span className="text-xs text-muted-foreground line-through ml-1">৳{product.price}</span>
              </>
            ) : (
              <span className="text-base font-bold text-foreground">৳{product.price}</span>
            )}
          </div>
          {product.stock > 0 && (
            <button
              onClick={handleAddToCart}
              className="p-2 rounded-full bg-gradient-primary text-primary-foreground hover:opacity-90 transition-opacity"
              aria-label="Add to cart"
            >
              <ShoppingCart className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </Link>
  );
}
