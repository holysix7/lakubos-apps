import { Text } from "../atoms/text";

export function EmptyState({ children }: { children: string }) {
  return (
    <Text tone="muted" className="p-6 text-center">
      {children}
    </Text>
  );
}
