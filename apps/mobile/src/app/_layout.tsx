import "../global.css";
import "../lib/fonts";
import { can, type Permission } from "@lakubos/core";
import { QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useHeaderStyle } from "../hooks/use-header-style";
import { queryClient } from "../lib/query-client";
import { AppProvider, useApp } from "../providers/app-provider";

void SplashScreen.preventAutoHideAsync();
const hideSplash = () => void SplashScreen.hideAsync();

// Penanda di bawah ini tempat react-native-iconify menanam data ikon. Jangan dihapus.
// @@iconify-code-gen
export default function RootLayout() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppProvider onReady={hideSplash}>
        <StatusBar style="dark" />
        <Navigator />
      </AppProvider>
    </QueryClientProvider>
  );
}

function Navigator() {
  const { connected, temporaryPin, user } = useApp();
  const { header, background } = useHeaderStyle();
  const allowed = (permission: Permission) => connected && user !== null && can(user.role, permission);
  return (
    <Stack
      screenOptions={{
        ...header,
        headerBackButtonDisplayMode: "minimal",
        contentStyle: { backgroundColor: background },
      }}
    >
      <Stack.Protected guard={!connected}>
        <Stack.Screen name="activate" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={connected && user === null && temporaryPin === null}>
        <Stack.Screen name="login" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={connected && user === null && temporaryPin !== null}>
        <Stack.Screen name="new-pin" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={connected && user !== null}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="checkout" options={{ title: "Bayar" }} />
        <Stack.Screen name="sale/[id]" options={{ title: "Transaksi" }} />
        <Stack.Screen name="cash" options={{ title: "Kas masuk/keluar" }} />
        <Stack.Screen name="close-shift" options={{ title: "Tutup shift" }} />
      </Stack.Protected>
      <Stack.Protected guard={allowed("product:manage")}>
        <Stack.Screen name="product/[id]" options={{ title: "Produk" }} />
      </Stack.Protected>
      <Stack.Protected guard={allowed("user:manage")}>
        <Stack.Screen name="sync" options={{ title: "Status sync" }} />
        <Stack.Screen name="pro" options={{ title: "Lakubos Pro" }} />
      </Stack.Protected>
    </Stack>
  );
}
