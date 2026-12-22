import { Form, useNavigation } from "react-router";
import { Button } from "../atoms/button";
import { SectionTitle } from "../atoms/heading";
import { Field } from "../molecules/field";

export function OwnerPinForm({ saved }: { saved: boolean }) {
  const busy = useNavigation().state !== "idle";
  return (
    <section>
      <SectionTitle>PIN kamu di HP</SectionTitle>
      <Form method="post" className="grid gap-4">
        <input type="hidden" name="intent" value="owner-pin" />
        <Field
          label="PIN baru"
          name="pin"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          pattern="[0-9]{6}"
          maxLength={6}
          title="6 angka"
          required
        />
        {saved && <p role="status">PIN baru tersimpan.</p>}
        <Button kind="quiet" disabled={busy}>
          Simpan PIN
        </Button>
      </Form>
    </section>
  );
}
