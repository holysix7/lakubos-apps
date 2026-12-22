import type { ReactNode } from "react";
import { KeyboardAvoidingView, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Text } from "../atoms/text";

const HEADER_HEIGHT = 56;

/** Kerangka hampir semua layar: isi bisa di-scroll, tombol utama nempel di bawah. */
export function ScreenTemplate({ children, footer }: { children: ReactNode; footer?: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      behavior="padding"
      className="flex-1 bg-paper"
      keyboardVerticalOffset={insets.top + HEADER_HEIGHT}
    >
      <ScrollView contentContainerClassName="gap-4 p-4 pb-8" keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
      {footer && (
        <View
          className="gap-2.5 border-line border-t bg-surface px-3 pt-3"
          style={{ paddingBottom: insets.bottom + 12 }}
        >
          {footer}
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

/** Layar tanpa header navigasi: setup dan login. */
export function WelcomeTemplate({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <ScreenTemplate footer={footer}>
      <View className="gap-1" style={{ paddingTop: insets.top + 16 }}>
        <Text size="xl" bold>
          {title}
        </Text>
        <Text tone="muted">{subtitle}</Text>
      </View>
      {children}
    </ScreenTemplate>
  );
}
