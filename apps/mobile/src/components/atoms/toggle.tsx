import { Switch } from "react-native";

export function Toggle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <Switch
      accessibilityLabel={label}
      value={value}
      onValueChange={onChange}
      trackColorOnClassName="accent-laku"
      thumbColorClassName="accent-ink"
    />
  );
}
