import { formatNumber, parseRupiah } from "@lakubos/core";
import { Field } from "./field";

export function MoneyField({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  error?: string;
}) {
  return (
    <Field
      label={`${label} (Rp)`}
      keyboardType="number-pad"
      placeholder="0"
      value={value === 0 ? "" : formatNumber(value)}
      onChangeText={(text) => onChange(parseRupiah(text))}
      error={error}
    />
  );
}
