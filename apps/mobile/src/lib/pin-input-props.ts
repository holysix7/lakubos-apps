import type { TextInputProps } from "react-native";

/** Properti yang sama untuk semua input PIN. */
export const pinInputProps = {
  keyboardType: "number-pad",
  secureTextEntry: true,
  maxLength: 6,
} satisfies TextInputProps;
