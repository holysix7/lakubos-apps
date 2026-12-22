import { can } from "@lakubos/core";
import { Tabs } from "expo-router/js-tabs";
import type { ColorValue } from "react-native";
import { Icon, type IconName } from "../../components/atoms/icon";
import { RefreshButton } from "../../components/organisms/refresh-button";
import { useHeaderStyle } from "../../hooks/use-header-style";
import { useApp } from "../../providers/app-provider";

const tabIcon = (name: IconName) =>
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Icon name={name} color={String(color)} size={size} />;
  };

export default function TabLayout() {
  const { user } = useApp();
  const { header, background, ink, muted, font } = useHeaderStyle();
  if (!user) return null;
  return (
    <Tabs
      screenOptions={{
        ...header,
        headerRight: () => <RefreshButton />,
        sceneStyle: { backgroundColor: background },
        tabBarActiveTintColor: ink,
        tabBarInactiveTintColor: muted,
        tabBarLabelStyle: { fontFamily: font },
        tabBarHideOnKeyboard: true,
      }}
    >
      <Tabs.Screen name="index" options={{ title: "Jualan", tabBarIcon: tabIcon("shop") }} />
      <Tabs.Screen name="history" options={{ title: "Transaksi", tabBarIcon: tabIcon("bill") }} />
      <Tabs.Protected guard={can(user.role, "product:manage")}>
        <Tabs.Screen name="products" options={{ title: "Produk", tabBarIcon: tabIcon("product") }} />
      </Tabs.Protected>
      <Tabs.Protected guard={can(user.role, "report:view")}>
        <Tabs.Screen name="report" options={{ title: "Laporan", tabBarIcon: tabIcon("chart") }} />
      </Tabs.Protected>
      <Tabs.Screen name="more" options={{ title: "Lainnya", tabBarIcon: tabIcon("menu") }} />
    </Tabs>
  );
}
