import { pin } from "@lakubos/schema";
import { Form, Link, useNavigation } from "react-router";
import { z } from "zod";
import { Button } from "~/components/atoms/button";
import { Field, FormError, SelectField } from "~/components/molecules/field";
import { registerOwner, startSession } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import type { Route } from "./+types/register";

export const meta: Route.MetaFunction = () => [{ title: "Daftar | Lakubos" }];

const input = z.object({
  storeName: z.string().trim().min(1, "Nama toko wajib diisi").max(80),
  ownerName: z.string().trim().min(1, "Nama kamu wajib diisi").max(80),
  email: z.email("Email tidak valid"),
  password: z.string().min(10, "Password minimal 10 karakter").max(200),
  pin,
  utcOffsetMinutes: z.coerce.number().pipe(z.union([z.literal(420), z.literal(480), z.literal(540)])),
});

export async function action({ request }: Route.ActionArgs) {
  const parsed = input.safeParse(Object.fromEntries(await request.formData()));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Data belum lengkap" };
  const ownerId = await registerOwner(getDb(), parsed.data);
  if (!ownerId) return { error: "Email ini sudah terdaftar" };
  return startSession(ownerId);
}

export default function Register({ actionData }: Route.ComponentProps) {
  const busy = useNavigation().state !== "idle";
  return (
    <>
      <h1 className="text-muted">Daftarkan toko</h1>
      <Form method="post" className="grid gap-4">
        <Field label="Nama toko" name="storeName" autoComplete="organization" maxLength={80} required />
        <Field label="Nama kamu" name="ownerName" autoComplete="name" maxLength={80} required />
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field
          label="Password (minimal 10 karakter)"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
        />
        <Field
          label="PIN 6 angka buat masuk di HP"
          name="pin"
          type="password"
          inputMode="numeric"
          autoComplete="off"
          pattern="[0-9]{6}"
          maxLength={6}
          title="6 angka"
          required
        />
        <SelectField label="Zona waktu" name="utcOffsetMinutes" defaultValue="420">
          <option value="420">WIB</option>
          <option value="480">WITA</option>
          <option value="540">WIT</option>
        </SelectField>
        <FormError message={actionData?.error} />
        <Button disabled={busy}>Daftar</Button>
      </Form>
      <p>
        Sudah punya akun?{" "}
        <Link className="font-semibold underline" to="/login">
          Masuk
        </Link>
      </p>
    </>
  );
}
