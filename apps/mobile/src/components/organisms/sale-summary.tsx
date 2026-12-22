import { formatRupiah } from "@lakubos/core";
import type { Sale, SaleItem } from "../../data/sales";
import { Card } from "../atoms/card";
import { ListRow } from "../molecules/list-row";

export function SaleSummary({ sale }: { sale: Sale & { items: Array<SaleItem> } }) {
  return (
    <Card>
      {sale.items.map((item) => (
        <ListRow
          key={item.id}
          title={item.name}
          note={`${item.qty} × ${formatRupiah(item.price)}`}
          right={formatRupiah(item.qty * item.price)}
        />
      ))}
      {sale.discount > 0 && <ListRow title="Diskon" right={`-${formatRupiah(sale.discount)}`} />}
      <ListRow title="Total" right={formatRupiah(sale.total)} />
      <ListRow title="Tunai" right={formatRupiah(sale.paid)} tone="muted" />
      <ListRow title="Kembalian" right={formatRupiah(sale.change)} tone="muted" />
    </Card>
  );
}
