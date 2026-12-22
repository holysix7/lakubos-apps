import { Form } from "react-router";
import { localTime } from "~/lib/local-time";
import { Button } from "../atoms/button";
import { Icon } from "../atoms/icon";
import { Panel } from "../atoms/panel";
import { EmptyState } from "../molecules/empty-state";

export interface Device {
  id: string;
  name: string;
  last_seen_at: string | null;
}

export function DeviceList({ devices, offset }: { devices: Device[]; offset: number }) {
  if (devices.length === 0) {
    return (
      <Panel>
        <EmptyState>Belum ada HP yang terhubung.</EmptyState>
      </Panel>
    );
  }
  return (
    <Panel>
      <ul className="divide-y divide-line">
        {devices.map((device) => (
          <li key={device.id} className="flex items-center gap-3 px-4 py-3">
            <Icon name="phone" size={24} />
            <span className="flex-1">
              {device.name}
              <span className="block text-muted text-sm">
                {device.last_seen_at
                  ? `Terakhir sync ${localTime(device.last_seen_at, offset)}`
                  : "Belum pernah sync"}
              </span>
            </span>
            <Form method="post">
              <input type="hidden" name="intent" value="remove" />
              <input type="hidden" name="id" value={device.id} />
              <Button kind="danger">Putuskan</Button>
            </Form>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
