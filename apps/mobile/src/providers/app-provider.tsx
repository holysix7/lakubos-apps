import type { Plan } from "@lakubos/core";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useState } from "react";
import { AppState } from "react-native";
import type { Ctx } from "../data/context";
import type { Product } from "../data/products";
import { getPlan, getSetting } from "../data/settings";
import { listUsers, type User } from "../data/users";
import { queryClient } from "../lib/query-client";
import type { SignedIn } from "../services/auth";
import { getCtx } from "../services/runtime";
import { syncNow } from "../services/sync";

export interface CartLine {
  product: Product;
  qty: number;
}

interface AppContextValue {
  ctx: Ctx;
  storeName: string | null;
  /** Kode warung terakhir di HP ini, buat mengisi form login. */
  storeCode: string | null;
  /** false = belum pernah login ke warung, atau HP sudah dikeluarkan. */
  connected: boolean;
  plan: Plan;
  user: User | null;
  /** Terisi selama orang yang login masih harus mengganti PIN sementaranya. */
  temporaryPin: { user: User; pin: string } | null;
  finishSignIn(result: SignedIn, pin: string): void;
  signOut(): void;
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

type StoreState = Pick<AppContextValue, "storeName" | "storeCode" | "connected" | "plan"> & {
  users: Array<User>;
};

const SYNC_EVERY_MS = 60_000;

export function AppProvider({ children, onReady }: { children: ReactNode; onReady: () => void }) {
  const [ctx, setCtx] = useState<Ctx | null>(null);
  const [failure, setFailure] = useState<Error | null>(null);
  const [store, setStore] = useState<StoreState>({
    storeName: null,
    storeCode: null,
    connected: false,
    plan: "FREE",
    users: [],
  });
  const [temporaryPin, setTemporaryPin] = useState<AppContextValue["temporaryPin"]>(null);
  const [userId, setUserId] = useState<string | null>(null);
  // Diambil dari daftar terbaru, jadi akun yang dinonaktifkan atau ganti peran langsung terasa setelah sync.
  const user = store.users.find((u) => u.id === userId) ?? null;
  const [cart, setCart] = useState<Array<CartLine>>([]);
  const [saleId, setSaleId] = useState("");

  const load = useCallback(async (c: Ctx) => {
    const storeName = await getSetting(c, "storeName");
    setStore({
      storeName,
      storeCode: await getSetting(c, "storeCode"),
      connected: storeName !== null && (await getSetting(c, "disconnected")) !== "1",
      plan: await getPlan(c),
      users: await listUsers(c),
    });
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
      .catch(() => undefined)
      .then(() => load(ctx))
      // Produk, stok, dan status sync di layar ikut segar.
      .finally(() => queryClient.invalidateQueries());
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
        storeName: store.storeName,
        storeCode: store.storeCode,
        connected: store.connected,
        plan: store.plan,
        user,
        temporaryPin,
        finishSignIn(result, pin) {
          clearCart();
          setTemporaryPin(result.mustChangePin ? { user: result.user, pin } : null);
          setUserId(result.mustChangePin ? null : result.user.id);
        },
        signOut() {
          clearCart();
          setTemporaryPin(null);
          setUserId(null);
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
