import type { ComponentProps } from "react";
import { Icon, type IconName } from "./icon";

const KIND = {
  primary: "bg-laku font-semibold hover:brightness-95",
  quiet: "border border-line bg-surface font-medium hover:bg-paper",
  danger: "border border-line bg-surface font-medium text-danger hover:bg-paper",
} as const;

export type ButtonKind = keyof typeof KIND;

export const buttonClass = (kind: ButtonKind) =>
  `inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 disabled:opacity-50 ${KIND[kind]}`;

export function Button({
  kind = "primary",
  icon,
  children,
  type = "submit",
  ...props
}: Omit<ComponentProps<"button">, "className"> & { kind?: ButtonKind; icon?: IconName }) {
  return (
    <button type={type} className={buttonClass(kind)} {...props}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}
