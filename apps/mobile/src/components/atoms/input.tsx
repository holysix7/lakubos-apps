import { TextInput, type TextInputProps } from "react-native";

export function Input({ className = "", invalid = false, ...props }: TextInputProps & { invalid?: boolean }) {
  return (
    <TextInput
      placeholderTextColorClassName="accent-muted"
      {...props}
      className={`min-h-13 min-w-0 rounded-xl border bg-surface px-4 font-sans text-base text-ink ${invalid ? "border-danger" : "border-line"} ${className}`}
    />
  );
}
