import {
  type EntitlementResponse,
  entitlementResponse,
  type PairResponse,
  pairResponse,
  type SyncEvent,
  type SyncResponse,
  syncResponse,
} from "@lakubos/schema";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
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
        throw new ApiError(message, res.status);
      }
      return schema.parse(data);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    pair: (code: string, deviceName: string): Promise<PairResponse> =>
      request("/api/pair", pairResponse, { code, deviceName }),
    sync: (events: Array<SyncEvent>): Promise<SyncResponse> => request("/api/sync", syncResponse, { events }),
    entitlement: (): Promise<EntitlementResponse> => request("/api/entitlement", entitlementResponse),
  };
}
export type ApiClient = ReturnType<typeof createApiClient>;
