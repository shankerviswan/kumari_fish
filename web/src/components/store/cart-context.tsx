"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";

export type CartItem = {
  key: string;
  name: string;
  sizeLabel: string;
  quantity: number;
  pricePaise: number;
  imagePath?: string | null;
};

type CartContextValue = {
  items: CartItem[];
  count: number;
  hydrated: boolean;
  add: (item: Omit<CartItem, "quantity">, quantity: number) => void;
  setQuantity: (key: string, quantity: number) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
};

const CartContext = createContext<CartContextValue | null>(null);
const storageKey = "kumari-cart";

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [open, setOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(storageKey);
    if (saved) {
      try {
        const parsed = JSON.parse(saved) as CartItem[];
        // Lines saved before pricePaise existed are dropped so display totals stay finite.
        if (Array.isArray(parsed)) {
          setItems(
            parsed.filter(
              (item) =>
                item
                && typeof item.key === "string"
                && item.quantity > 0
                && typeof item.pricePaise === "number"
                && Number.isFinite(item.pricePaise),
            ),
          );
        }
      } catch {
        window.localStorage.removeItem(storageKey);
      }
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) window.localStorage.setItem(storageKey, JSON.stringify(items));
  }, [items, hydrated]);

  const value = useMemo<CartContextValue>(() => ({
    items,
    count: items.reduce((sum, item) => sum + item.quantity, 0),
    hydrated,
    open,
    setOpen,
    add: (item, quantity) => {
      setItems((current) => {
        const existing = current.find((row) => row.key === item.key);
        if (!existing) return [...current, { ...item, quantity }];
        return current.map((row) => row.key === item.key ? { ...row, ...item, quantity: row.quantity + quantity } : row);
      });
    },
    setQuantity: (key, quantity) => {
      setItems((current) => current.flatMap((row) => {
        if (row.key !== key) return [row];
        if (quantity <= 0) return [];
        return [{ ...row, quantity }];
      }));
    },
  }), [items, open, hydrated]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const value = useContext(CartContext);
  if (!value) throw new Error("Cart is only available in the storefront.");
  return value;
}
