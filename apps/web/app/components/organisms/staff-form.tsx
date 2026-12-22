import { Form, useNavigation } from "react-router";
import { Button } from "../atoms/button";
import { SectionTitle } from "../atoms/heading";
import { Field, SelectField } from "../molecules/field";

export function StaffForm() {
  const busy = useNavigation().state !== "idle";
  return (
    <section>
      <SectionTitle>Tambah pengguna</SectionTitle>
      <Form method="post" className="grid gap-4">
        <input type="hidden" name="intent" value="add" />
        <Field label="Nama" name="name" maxLength={80} autoComplete="off" required />
        <Field
          label="Username"
          name="username"
          placeholder="Contoh: siti"
          maxLength={20}
          autoCapitalize="none"
          autoComplete="off"
          required
        />
        <SelectField label="Peran" name="role" defaultValue="CASHIER">
          <option value="CASHIER">Kasir</option>
          <option value="ADMIN">Admin</option>
        </SelectField>
        <Button icon="add" disabled={busy}>
          Tambah
        </Button>
      </Form>
    </section>
  );
}
