import type { ComponentProps, ReactNode } from "react";
import { fieldClass, Input } from "../atoms/input";

export function Field({ label, ...props }: { label: string } & ComponentProps<typeof Input>) {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: Input di dalamnya merender <input>
    <label className="grid gap-1 font-medium">
      {label}
      <Input {...props} />
    </label>
  );
}

export function SelectField({
  label,
  children,
  ...props
}: { label: string; children: ReactNode } & Omit<ComponentProps<"select">, "className">) {
  return (
    <label className="grid gap-1 font-medium">
      {label}
      <select className={fieldClass} {...props}>
        {children}
      </select>
    </label>
  );
}

export function FormError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p role="alert" className="font-medium text-danger">
      {message}
    </p>
  );
}
