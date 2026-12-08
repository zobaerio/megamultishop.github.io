import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { CartItem, Product } from "@/types";
import { unitPriceFor } from "@/lib/pricing";

interface CartContextType {
  items: CartItem[];
  addToCart: (product: Product, quantity?: number, selectedSize?: string, selectedImage?: string) => void;
  removeFromCart: (productId: string, selectedSize?: string, selectedImage?: string) => void;
  updateQuantity: (productId: string, quantity: number, selectedSize?: string, selectedImage?: string) => void;
  clearCart: () => void;
  totalItems: number;
  subtotal: number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

const sameLine = (i: CartItem, productId: string, selectedSize?: string, selectedImage?: string) =>
  i.product.id === productId && i.selectedSize === selectedSize && i.selectedImage === selectedImage;

export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem("mega-cart");
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem("mega-cart", JSON.stringify(items));
  }, [items]);

  const addToCart = (product: Product, quantity = 1, selectedSize?: string, selectedImage?: string) => {
    setItems((prev) => {
      const existing = prev.find((i) => sameLine(i, product.id, selectedSize, selectedImage));
      if (existing) {
        return prev.map((i) =>
          sameLine(i, product.id, selectedSize, selectedImage)
            ? { ...i, quantity: i.quantity + quantity }
            : i
        );
      }
      return [...prev, { product, quantity, selectedSize, selectedImage }];
    });
  };

  const removeFromCart = (productId: string, selectedSize?: string, selectedImage?: string) => {
    setItems((prev) => prev.filter((i) => !sameLine(i, productId, selectedSize, selectedImage)));
  };

  const updateQuantity = (productId: string, quantity: number, selectedSize?: string, selectedImage?: string) => {
    if (quantity <= 0) {
      removeFromCart(productId, selectedSize, selectedImage);
      return;
    }
    setItems((prev) =>
      prev.map((i) => (sameLine(i, productId, selectedSize, selectedImage) ? { ...i, quantity } : i))
    );
  };

  const clearCart = () => setItems([]);

  const totalItems = items.reduce((sum, i) => sum + i.quantity, 0);
  const subtotal = items.reduce((sum, i) => {
    // Step 16: wholesale tiers — the unit price depends on the line
    // quantity and always comes from the live product row.
    return sum + unitPriceFor(i.product, i.quantity) * i.quantity;
  }, 0);

  return (
    <CartContext.Provider
      value={{ items, addToCart, removeFromCart, updateQuantity, clearCart, totalItems, subtotal }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used within CartProvider");
  return context;
}
