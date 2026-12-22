const WINDOW_MS = 15 * 60_000;

/**
 * Batasi percobaan login per kunci, misalnya email.
 * Cukup buat satu proses server. Kalau nanti lebih dari satu instance, pindahin ke Redis/DB.
 */
export function createLimiter(maxFailures: number) {
  const failures = new Map<string, { count: number; resetAt: number }>();
  const active = (key: string) => {
    const entry = failures.get(key);
    return entry && entry.resetAt > Date.now() ? entry : undefined;
  };
  return {
    locked: (key: string) => (active(key)?.count ?? 0) >= maxFailures,
    fail(key: string) {
      const entry = active(key);
      if (failures.size > 10_000) failures.clear();
      failures.set(key, {
        count: (entry?.count ?? 0) + 1,
        resetAt: entry?.resetAt ?? Date.now() + WINDOW_MS,
      });
    },
    clear: (key: string) => void failures.delete(key),
  };
}
