import {
  type CatalogPage,
  type ChangePinResponse,
  catalogPage,
  changePinResponse,
  type LoginRequest,
  type LoginResponse,
  type LogoutResponse,
  loginResponse,
  logoutResponse,
  type ProductImageResponse,
  productImageResponse,
  type StoreResponse,
  type SyncEvent,
  type SyncResponse,
  storeResponse,
  syncResponse,
  type VerifyPinResponse,
  verifyPinResponse,
} from "@lakubos/schema";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export interface ApiClientOptions {
  baseUrl: string;
  token?: string;
  fetch?: typeof globalThis.fetch;
  timeoutMs?: number;
}

export function createApiClient({
  baseUrl,
  token,
  fetch = globalThis.fetch,
  timeoutMs = 15_000,
}: ApiClientOptions) {
  const root = baseUrl.replace(/\/+$/, "");

  async function request<T>(path: string, schema: { parse(data: unknown): T }, body?: unknown): Promise<T> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(root + path, {
        method: body === undefined ? "GET" : "POST",
        headers: {
          Accept: "application/json",
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: controller.signal,
      });
      const data: unknown = await res.json().catch(() => null);
      if (!res.ok) {
        const message =
          data && typeof data === "object" && "error" in data
            ? String(data.error)
            : `Server error (${res.status})`;
        const code = data && typeof data === "object" && "code" in data ? String(data.code) : undefined;
        throw new ApiError(message, res.status, code);
      }
      return schema.parse(data);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    /** Token lama ikut dikirim kalau ada, supaya HP yang sama tidak dianggap HP baru. */
    login: (input: LoginRequest): Promise<LoginResponse> => request("/api/login", loginResponse, input),
    logout: (): Promise<LogoutResponse> => request("/api/logout", logoutResponse, {}),
    store: (): Promise<StoreResponse> => request("/api/store", storeResponse),
    /** `after` = `next` dari halaman sebelumnya. */
    catalog: (after: string | null): Promise<CatalogPage> =>
      request(`/api/catalog${after ? `?after=${after}` : ""}`, catalogPage),
    setProductImage: (productId: string, image: string | null): Promise<ProductImageResponse> =>
      request(`/api/products/${productId}/image`, productImageResponse, { image }),
    verifyPin: (staffId: string, pin: string): Promise<VerifyPinResponse> =>
      request("/api/pin/verify", verifyPinResponse, { staffId, pin }),
    changePin: (staffId: string, currentPin: string, newPin: string): Promise<ChangePinResponse> =>
      request("/api/pin/change", changePinResponse, { staffId, currentPin, newPin }),
    sync: (events: Array<SyncEvent>): Promise<SyncResponse> => request("/api/sync", syncResponse, { events }),
  };
}
export type ApiClient = ReturnType<typeof createApiClient>;
