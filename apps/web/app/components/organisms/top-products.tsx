import { Panel } from "../atoms/panel";
import { EmptyState } from "../molecules/empty-state";

export function TopProducts({ items }: { items: Array<{ id: string; name: string; qty: number }> }) {
  const most = Math.max(...items.map((item) => item.qty));
  return (
    <Panel>
      {items.length === 0 ? (
        <EmptyState>Belum ada penjualan di rentang tanggal ini.</EmptyState>
      ) : (
        <ol className="divide-y divide-line">
          {items.map((item) => (
            <li key={item.id} className="grid gap-1.5 px-4 py-3">
              <div className="flex justify-between gap-4">
                <span>{item.name}</span>
                <span className="tabular-nums">{item.qty}</span>
              </div>
              <div className="h-2 rounded-r bg-chart" style={{ width: `${(item.qty / most) * 100}%` }} />
            </li>
          ))}
        </ol>
      )}
    </Panel>
  );
}
