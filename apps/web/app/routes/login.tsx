import { Form, Link, useNavigation } from "react-router";
import { Button } from "~/components/atoms/button";
import { Field, FormError } from "~/components/molecules/field";
import { AuthTemplate } from "~/components/templates/auth-template";
import { loginOwner, startSession } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import type { Route } from "./+types/login";

export const meta: Route.MetaFunction = () => [{ title: "Masuk | Lakubos" }];

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const result = await loginOwner(
    getDb(),
    String(form.get("email") ?? ""),
    String(form.get("password") ?? ""),
  );
  if (result === "LOCKED") return { error: "Terlalu banyak percobaan. Coba lagi 15 menit lagi." };
  if (!result) return { error: "Email atau password salah" };
  return startSession(result);
}

export default function Login({ actionData }: Route.ComponentProps) {
  const busy = useNavigation().state !== "idle";
  return (
    <AuthTemplate title="Masuk ke dashboard toko">
      <Form method="post" className="grid gap-4">
        <Field label="Email" name="email" type="email" autoComplete="email" required />
        <Field label="Password" name="password" type="password" autoComplete="current-password" required />
        <FormError message={actionData?.error} />
        <Button disabled={busy}>Masuk</Button>
      </Form>
      <p>
        Belum punya toko?{" "}
        <Link className="font-semibold underline" to="/register">
          Daftar
        </Link>
      </p>
    </AuthTemplate>
  );
}
