import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback } from "react";
import { Product } from "@/types";
import { toast } from "sonner";

// Roadmap step 10: product comparison. Client-side only — the picked
// products are snapshotted to localStorage (same pattern as the
// homepage Recently Viewed list) so the tray survives navigation and
// the /compare page can render without extra fetches. Max 4 products:
// a wider table is unreadable on the owner's 360px phone.

export const MAX_COMPARE = 4;
const STORAGE_KEY = "mms_compare";

interface CompareContextType {
  items: Product[];
  addToCompare: (product: Product) => void;
  removeFromCompare: (productId: string) => void;
  toggleCompare: (product: Product) => void;
  clearCompare: () => void;
  isInCompare: (productId: string) => boolean;
}

const CompareContext = createContext<CompareContextType | undefined>(undefined);

export function CompareProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Product[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
      return Array.isArray(saved) ? saved.filter((p) => p && p.id && p.slug).slice(0, MAX_COMPARE) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
    } catch {
      /* storage unavailable */
    }
  }, [items]);

  const isInCompare = useCallback(
    (productId: string) => items.some((p) => p.id === productId),
    [items]
  );

  const addToCompare = useCallback(
    (product: Product) => {
      setItems((prev) => {
        if (prev.some((p) => p.id === product.id)) return prev;
        if (prev.length >= MAX_COMPARE) {
          toast.error(`সর্বোচ্চ ${MAX_COMPARE}টি পণ্য তুলনা করা যাবে`);
          return prev;
        }
        toast.success("তুলনার তালিকায় যোগ হয়েছে");
        return [...prev, product];
      });
    },
    []
  );

  const removeFromCompare = useCallback((productId: string) => {
    setItems((prev) => prev.filter((p) => p.id !== productId));
  }, []);

  const toggleCompare = useCallback(
    (product: Product) => {
      if (isInCompare(product.id)) removeFromCompare(product.id);
      else addToCompare(product);
    },
    [isInCompare, addToCompare, removeFromCompare]
  );

  const clearCompare = useCallback(() => setItems([]), []);

  return (
    <CompareContext.Provider
      value={{ items, addToCompare, removeFromCompare, toggleCompare, clearCompare, isInCompare }}
    >
      {children}
    </CompareContext.Provider>
  );
}

export function useCompare() {
  const context = useContext(CompareContext);
  if (!context) throw new Error("useCompare must be used within CompareProvider");
  return context;
}
