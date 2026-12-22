import type { ComponentProps } from "react";

export const fieldClass = "min-h-11 w-full rounded-xl border border-line bg-surface px-3 font-normal";

export function Input(props: Omit<ComponentProps<"input">, "className">) {
  return <input className={fieldClass} {...props} />;
}
