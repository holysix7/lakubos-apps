import { formatRupiah } from "@lakubos/core";
import { router } from "expo-router";
import { useState } from "react";
import { Card } from "../../components/atoms/card";
import { DayPicker } from "../../components/molecules/day-picker";
import { EmptyState } from "../../components/molecules/empty-state";
import { ListRow } from "../../components/molecules/list-row";
import { ScreenTemplate } from "../../components/templates/screen-template";
import { listSales } from "../../data/sales";
import { useLocalQuery } from "../../hooks/use-local-query";
import { dateText, timeText } from "../../lib/dates";

export default function History() {
  const [day, setDay] = useState(() => new Date());
  const { data: sales } = useLocalQuery(["sales", dateText(day)], (ctx) => listSales(ctx, day));
  return (
    <ScreenTemplate>
      <DayPicker day={day} onChange={setDay} />
      {sales?.length === 0 && <EmptyState>Belum ada transaksi di hari ini.</EmptyState>}
      {sales && sales.length > 0 && (
        <Card>
          {sales.map((sale) => (
            <ListRow
              key={sale.id}
              title={sale.number}
              note={`${timeText(sale.created_at)}, ${sale.cashier}${sale.status === "VOID" ? ", dibatalkan" : ""}`}
              tone={sale.status === "VOID" ? "muted" : "ink"}
              right={formatRupiah(sale.total)}
              onPress={() => router.push({ pathname: "/sale/[id]", params: { id: sale.id } })}
            />
          ))}
        </Card>
      )}
    </ScreenTemplate>
  );
}
