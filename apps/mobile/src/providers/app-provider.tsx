import type { Plan } from "@lakubos/core";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { AppState } from "react-native";
import type { Ctx } from "../data/context";
import type { Product } from "../data/products";
import { getPlan, getSetting } from "../data/settings";
import type { User } from "../data/users";
import { queryClient } from "../lib/query-client";
import { getCtx } from "../services/runtime";
import { syncNow } from "../services/sync";

export interface CartLine {
  product: Product;
  qty: number;
}

interface AppContextValue {
  ctx: Ctx;
  storeName: string | null;
  plan: Plan;
  user: User | null;
  setUser(user: User | null): void;
  /** Baca ulang nama toko dan paket setelah ada perubahan. */
  refresh(): Promise<void>;
  /** Sync di belakang layar. Gagal tidak apa-apa, nanti dicoba lagi. */
  syncSoon(): void;
  cart: Array<CartLine>;
  /** ID transaksi yang akan dibuat dari keranjang ini. */
  saleId: string;
  setQty(product: Product, qty: number): void;
  clearCart(): void;
}

const Context = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = useContext(Context);
  if (!value) throw new Error("useApp dipakai di luar AppProvider");
  return value;
}

const SYNC_EVERY_MS = 60_000;

export function AppProvider({ children, onReady }: { children: ReactNode; onReady: () => void }) {
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const [store, setStore] = useState<{ storeName: string | null; plan: Plan }>({
    storeName: null,
    plan: "FREE",
  });
  const [user, setUserState] = useState<User | null>(null);
  const [cart, setCart] = useState<Array<CartLine>>([]);
  const [saleId, setSaleId] = useState("");

  const load = useCallback(async (c: Ctx) => {
    setStore({ storeName: await getSetting(c, "storeName"), plan: await getPlan(c) });
  }, []);

  useEffect(() => {
    getCtx()
      .then(async (c) => {
        await load(c);
        setSaleId(c.uuid());
        setCtx(c);
      })
      .catch(setFailure)
      .finally(onReady);
  }, [load, onReady]);

  const syncSoon = useCallback(() => {
    if (!ctx) return;
    syncNow(ctx)
      .then(() => load(ctx))
      .catch(() => undefined)
      .finally(() => queryClient.invalidateQueries({ queryKey: ["sync"] }));
  }, [ctx, load]);

  useEffect(() => {
    syncSoon();
    const timer = setInterval(syncSoon, SYNC_EVERY_MS);
    const sub = AppState.addEventListener("change", (s) => s === "active" && syncSoon());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [syncSoon]);

  if (failure) throw failure;
  if (!ctx) return null;

  const clearCart = () => {
    setCart([]);
    setSaleId(ctx.uuid());
  };

  return (
    <Context.Provider
      value={{
        ctx,
        ...store,
        user,
        setUser(next) {
          clearCart();
          setUserState(next);
        },
        refresh: () => load(ctx),
        syncSoon,
        cart,
        saleId,
        setQty(product, qty) {
          setCart((old) => {
            if (qty <= 0) return old.filter((l) => l.product.id !== product.id);
            const next = { product, qty: Math.min(qty, product.stock) };
            return old.some((l) => l.product.id === product.id)
              ? old.map((l) => (l.product.id === product.id ? next : l))
              : [...old, next];
          });
        },
        clearCart,
      }}
    >
      {children}
    </Context.Provider>
  );
}
