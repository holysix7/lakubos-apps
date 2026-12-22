import { and, eq } from "drizzle-orm";
import { Link } from "react-router";
import { z } from "zod";
import { PageTitle } from "~/components/atoms/heading";
import { Panel } from "~/components/atoms/panel";
import { DeviceList } from "~/components/organisms/device-list";
import { storeContext } from "~/lib/auth.server";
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
  return { code: store.code, offset: store.utcOffsetMinutes, devices: rows };
}

export async function action({ request, context }: Route.ActionArgs) {
  const store = context.get(storeContext);
  const form = await request.formData();
  const id = z.uuid().safeParse(form.get("id")).data;
  if (id) {
    await getDb()
      .delete(devices)
      .where(and(eq(devices.id, id), eq(devices.storeId, store.id)));
  }
  return null;
}

export default function Devices({ loaderData }: Route.ComponentProps) {
  return (
    <div className="grid gap-6">
      <PageTitle note="Satu warung memakai satu HP kasir.">HP kasir</PageTitle>
      <Panel>
        <div className="grid gap-2 p-6">
          <h2 className="text-muted">Kode warung</h2>
          <p data-testid="store-code" className="font-bold font-mono text-4xl tracking-widest">
            {loaderData.code}
          </p>
          <p className="text-muted">
            Buka app Lakubos di HP, lalu isi kode ini, username, dan PIN. Username dan PIN ada di halaman{" "}
            <Link className="font-semibold underline" to="/staff">
              Pengguna
            </Link>
            .
          </p>
        </div>
      </Panel>
      <DeviceList devices={loaderData.devices} offset={loaderData.offset} />
    </div>
  );
}
