import { pin, username } from "@lakubos/schema";
import { z } from "zod";
import { PageTitle } from "~/components/atoms/heading";
import { FormError } from "~/components/molecules/field";
import { NewPinNotice } from "~/components/molecules/new-pin-notice";
import { OwnerPinForm } from "~/components/organisms/owner-pin-form";
import { StaffForm } from "~/components/organisms/staff-form";
import { StaffList } from "~/components/organisms/staff-list";
import { storeContext } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import {
  addStaff,
  listStaff,
  resetStaffPin,
  StaffError,
  setOwnerPin,
  setStaffActive,
} from "~/lib/staff.server";
import type { Route } from "./+types/staff";

export const meta: Route.MetaFunction = () => [{ title: "Pengguna | Lakubos" }];

export async function loader({ context }: Route.LoaderArgs) {
  return { staff: await listStaff(getDb(), context.get(storeContext).id) };
}

const input = z.discriminatedUnion("intent", [
  z.object({
    intent: z.literal("add"),
    name: z.string().trim().min(1, "Nama wajib diisi").max(80),
    username,
    role: z.enum(["CASHIER", "ADMIN"]),
  }),
  z.object({ intent: z.literal("reset"), id: z.uuid() }),
  z.object({ intent: z.literal("activate"), id: z.uuid() }),
  z.object({ intent: z.literal("deactivate"), id: z.uuid() }),
  z.object({ intent: z.literal("owner-pin"), pin }),
]);

interface Result {
  error?: string;
  newPin?: { name: string; pin: string };
  ownerPinSaved?: boolean;
}

export async function action({ request, context }: Route.ActionArgs): Promise<Result> {
  const { id: storeId } = context.get(storeContext);
  const parsed = input.safeParse(Object.fromEntries(await request.formData()));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Data belum lengkap" };
  const db = getDb();
  try {
    switch (parsed.data.intent) {
      case "add": {
        const { intent, ...member } = parsed.data;
        return { newPin: { name: member.name, pin: (await addStaff(db, storeId, member)).pin } };
      }
      case "reset":
        return { newPin: await resetStaffPin(db, storeId, parsed.data.id) };
      case "owner-pin":
        await setOwnerPin(db, storeId, parsed.data.pin);
        return { ownerPinSaved: true };
      default:
        await setStaffActive(db, storeId, parsed.data.id, parsed.data.intent === "activate");
        return {};
    }
  } catch (error) {
    if (error instanceof StaffError) return { error: error.message };
    throw error;
  }
}

export default function Staff({ loaderData, actionData }: Route.ComponentProps) {
  return (
    <div className="grid gap-6">
      <PageTitle note="Akun buat masuk di app kasir. Perubahan sampai ke HP saat HP online.">
        Pengguna
      </PageTitle>
      <FormError message={actionData?.error} />
      {actionData?.newPin && <NewPinNotice {...actionData.newPin} />}
      <StaffList staff={loaderData.staff} />
      <div className="grid items-start gap-6 md:grid-cols-2">
        <StaffForm />
        <OwnerPinForm saved={actionData?.ownerPinSaved ?? false} />
      </div>
    </div>
  );
}
