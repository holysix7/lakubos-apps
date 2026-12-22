import { and, eq } from "drizzle-orm";
import { Form } from "react-router";
import { z } from "zod";
import { Button } from "~/components/atoms/button";
import { PageTitle } from "~/components/atoms/heading";
import { Panel } from "~/components/atoms/panel";
import { DeviceList } from "~/components/organisms/device-list";
import { createPairingCode, storeContext } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import { devices } from "~/lib/schema.server";
import type { Route } from "./+types/devices";

export const meta: Route.MetaFunction = () => [{ title: "HP kasir | Lakubos" }];

export async function loader({ context }: Route.LoaderArgs) {
  const store = context.get(storeContext);
  const rows = await getDb()
    .select({ id: devices.id, name: devices.name, lastSeenAt: devices.lastSeenAt })
    .from(devices)
    .where(eq(devices.storeId, store.id))
    .orderBy(devices.createdAt);
  return { offset: store.utcOffsetMinutes, devices: rows };
}

export async function action({ request, context }: Route.ActionArgs) {
  const store = context.get(storeContext);
  const form = await request.formData();
  if (form.get("intent") === "remove") {
    const id = z.uuid().safeParse(form.get("id")).data;
    if (id) {
      await getDb()
        .delete(devices)
        .where(and(eq(devices.id, id), eq(devices.storeId, store.id)));
    }
    return { code: null };
  }
  return { code: await createPairingCode(getDb(), store.id) };
}

export default function Devices({ loaderData, actionData }: Route.ComponentProps) {
  return (
    <div className="grid gap-6">
      <PageTitle note="Di HP, buka Lainnya, lalu Sync ke web, dan masukkan kodenya.">HP kasir</PageTitle>
      {actionData?.code ? (
        <Panel>
          <div className="p-6">
            <p data-testid="pairing-code" className="font-bold font-mono text-4xl tracking-widest">
              {actionData.code}
            </p>
            <p className="mt-2 text-muted">Berlaku 10 menit dan cuma bisa dipakai sekali.</p>
          </div>
        </Panel>
      ) : (
        <Form method="post">
          <Button icon="add">Buat kode untuk HP baru</Button>
        </Form>
      )}
      <DeviceList devices={loaderData.devices} offset={loaderData.offset} />
    </div>
  );
}
