import { Form } from "react-router";
import { Button } from "~/components/atoms/button";
import { PageTitle } from "~/components/atoms/heading";
import { Panel } from "~/components/atoms/panel";
import { type Device, DeviceList } from "~/components/organisms/device-list";
import { createPairingCode, requireStore } from "~/lib/auth.server";
import { getDb } from "~/lib/db.server";
import type { Route } from "./+types/devices";

export const meta: Route.MetaFunction = () => [{ title: "HP kasir | Lakubos" }];

export async function loader({ request }: Route.LoaderArgs) {
  const store = await requireStore(request);
  const devices = getDb()
    .prepare("SELECT id, name, last_seen_at FROM devices WHERE store_id = ? ORDER BY created_at")
    .all(store.id) as unknown as Device[];
  return { offset: store.utc_offset_minutes, devices: devices.map((d) => ({ ...d })) };
}

export async function action({ request }: Route.ActionArgs) {
  const store = await requireStore(request);
  const form = await request.formData();
  if (form.get("intent") === "remove") {
    getDb()
      .prepare("DELETE FROM devices WHERE id = ? AND store_id = ?")
      .run(String(form.get("id")), store.id);
    return { code: null };
  }
  return { code: createPairingCode(getDb(), store.id) };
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
