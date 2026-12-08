import { useEffect, useRef } from "react";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import { saveCartSnapshot, type CartSnapshotItem } from "@/lib/marketing";

/**
 * Step 11: keeps a server-side copy of the signed-in user's cart
 * (cart_snapshots) so the admin can spot abandoned carts and send an
 * in-app nudge. Debounced, silent, and fail-soft — if the table does
 * not exist yet (migration pending) or the write fails, the local
 * cart is completely unaffected. Renders nothing.
 */
export default function CartSync() {
  const { user } = useAuth();
  const { items, subtotal } = useCart();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!user) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const snapshot: CartSnapshotItem[] = items.map((i) => ({
        productId: i.product.id,
        name: i.product.name,
        image: i.selectedImage || i.product.images?.[0] || null,
        unitPrice: i.product.discountPrice || i.product.price,
        quantity: i.quantity,
        selectedSize: i.selectedSize,
      }));
      void saveCartSnapshot(user.id, snapshot, subtotal);
    }, 1500);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [user, items, subtotal]);

  return null;
}
