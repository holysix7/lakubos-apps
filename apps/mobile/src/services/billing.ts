import type { Entitlement } from "@lakubos/core";
import { Platform } from "react-native";
import Purchases, { type CustomerInfo, type PurchasesPackage } from "react-native-purchases";

export interface Offer {
  id: string;
  title: string;
  price: string;
}

export interface BillingService {
  readonly available: boolean;
  offers(storeId: string): Promise<Array<Offer>>;
  /** null = pembeli membatalkan. */
  buy(storeId: string, offerId: string): Promise<Entitlement | null>;
  restore(storeId: string): Promise<Entitlement>;
}

/** Harus sama dengan ID entitlement di dashboard RevenueCat dan di server. */
const PRO = "pro";

const apiKey = Platform.select({
  android: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY,
  ios: process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY,
});

function toEntitlement(info: CustomerInfo): Entitlement {
  const pro = info.entitlements.active[PRO];
  if (!pro) return { plan: "FREE", expiresAt: null };
  return { plan: "PRO", expiresAt: pro.expirationDate ? Date.parse(pro.expirationDate) : null };
}

let configuredFor: string | undefined;
let packages: Array<PurchasesPackage> = [];

/** ID toko dipakai sebagai pembeli, jadi langganan nempel ke toko. */
async function configure(storeId: string) {
  if (!apiKey) throw new Error("API key RevenueCat belum diisi");
  if (configuredFor === storeId) return;
  // configure cuma boleh sekali. HP yang pindah warung berganti pembeli lewat logIn.
  if (configuredFor) await Purchases.logIn(storeId);
  else Purchases.configure({ apiKey, appUserID: storeId });
  configuredFor = storeId;
}

export const billing: BillingService = {
  available: Boolean(apiKey),
  async offers(storeId) {
    await configure(storeId);
    packages = (await Purchases.getOfferings()).current?.availablePackages ?? [];
    return packages.map((p) => ({ id: p.identifier, title: p.product.title, price: p.product.priceString }));
  },
  async buy(storeId, offerId) {
    await configure(storeId);
    const chosen = packages.find((p) => p.identifier === offerId);
    if (!chosen) throw new Error("Paket tidak ditemukan");
    try {
      return toEntitlement((await Purchases.purchasePackage(chosen)).customerInfo);
    } catch (error) {
      if (error && typeof error === "object" && "userCancelled" in error && error.userCancelled) return null;
      throw error;
    }
  },
  async restore(storeId) {
    await configure(storeId);
    return toEntitlement(await Purchases.restorePurchases());
  },
};
