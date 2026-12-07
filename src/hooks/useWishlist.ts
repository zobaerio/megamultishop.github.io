import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/context/AuthContext";
import { toast } from "sonner";

export function useWishlist() {
  const { user } = useAuth();
  const [wishlistIds, setWishlistIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);

  const fetchWishlist = useCallback(async () => {
    if (!user) { setWishlistIds(new Set()); return; }
    const { data } = await supabase
      .from("wishlists")
      .select("product_id")
      .eq("user_id", user.id);
    if (data) setWishlistIds(new Set(data.map((w: any) => w.product_id)));
  }, [user]);

  useEffect(() => { fetchWishlist(); }, [fetchWishlist]);

  const toggleWishlist = async (productId: string) => {
    if (!user) {
      toast.error("Please login to add to wishlist");
      return;
    }
    setLoading(true);
    if (wishlistIds.has(productId)) {
      await supabase.from("wishlists").delete().eq("user_id", user.id).eq("product_id", productId);
      setWishlistIds((prev) => { const next = new Set(prev); next.delete(productId); return next; });
      toast.success("Removed from wishlist");
    } else {
      await supabase.from("wishlists").insert({ user_id: user.id, product_id: productId });
      setWishlistIds((prev) => new Set(prev).add(productId));
      toast.success("Added to wishlist ❤️");
    }
    setLoading(false);
  };

  const isInWishlist = (productId: string) => wishlistIds.has(productId);

  return { wishlistIds, toggleWishlist, isInWishlist, loading };
}
