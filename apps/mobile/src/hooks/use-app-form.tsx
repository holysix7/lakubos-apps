import { createFormHook, createFormHookContexts } from "@tanstack/react-form";
import type { ComponentProps } from "react";
import { Field } from "../components/molecules/field";
import { MoneyField } from "../components/molecules/money-field";

const { fieldContext, formContext, useFieldContext } = createFormHookContexts();

function useFieldError(): string | undefined {
  const { meta } = useFieldContext().state;
  const first: unknown = meta.isTouched ? meta.errors[0] : undefined;
  if (typeof first === "string") return first;
  return first && typeof first === "object" && "message" in first ? String(first.message) : undefined;
}

function FormTextField(props: Omit<ComponentProps<typeof Field>, "value" | "onChangeText" | "error">) {
  const field = useFieldContext<string>();
  const error = useFieldError();
  return <Field {...props} value={field.state.value} onChangeText={field.handleChange} error={error} />;
}

function FormMoneyField({ label }: { label: string }) {
  const field = useFieldContext<number>();
  const error = useFieldError();
  return <MoneyField label={label} value={field.state.value} onChange={field.handleChange} error={error} />;
}

export const { useAppForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: { TextField: FormTextField, MoneyField: FormMoneyField },
  formComponents: {},
});
