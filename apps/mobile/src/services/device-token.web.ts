const KEY = "lakubos.deviceToken";

/** SecureStore tidak ada di browser. Versi ini cuma buat development dan tes Playwright. */
export const deviceToken = {
  get: async () => localStorage.getItem(KEY),
  set: async (token: string) => localStorage.setItem(KEY, token),
  clear: async () => localStorage.removeItem(KEY),
};
