import { Panel } from "../atoms/panel";
import { EmptyState } from "../molecules/empty-state";

export function TopProducts({ items }: { items: Array<{ id: string; name: string; qty: number }> }) {
  return (
    <Panel>
      {items.length === 0 ? (
        <EmptyState>Belum ada penjualan hari ini.</EmptyState>
      ) : (
        <ol className="divide-y divide-line">
          {items.map((item) => (
            <li key={item.id} className="flex justify-between gap-4 px-4 py-3">
              <span>{item.name}</span>
              <span className="tabular-nums">{item.qty}</span>
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
