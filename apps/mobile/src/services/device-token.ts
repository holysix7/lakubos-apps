import * as SecureStore from "expo-secure-store";

const KEY = "lakubos.deviceToken";

export const deviceToken = {
  get: () => SecureStore.getItemAsync(KEY),
  set: (token: string) => SecureStore.setItemAsync(KEY, token),
  clear: () => SecureStore.deleteItemAsync(KEY),
};
