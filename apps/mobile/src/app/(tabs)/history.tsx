import { formatRupiah } from "@lakubos/core";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, View } from "react-native";
import { DayPicker } from "../../components/molecules/day-picker";
import { EmptyState } from "../../components/molecules/empty-state";
import { ListRow } from "../../components/molecules/list-row";
import { ListTemplate } from "../../components/templates/list-template";
import { listSales } from "../../data/sales";
import { useLocalPages } from "../../hooks/use-local-pages";
import { dateText, timeText } from "../../lib/dates";

const Separator = () => <View className="h-px bg-line" />;

export default function History() {
  const [day, setDay] = useState(() => new Date());
  const { rows: sales, loadMore } = useLocalPages(["sales", dateText(day)], (ctx, page) =>
    listSales(ctx, day, page),
  );
  return (
    <ListTemplate tools={<DayPicker day={day} onChange={setDay} />}>
      <FlatList
        data={sales ?? []}
        onEndReached={loadMore}
        keyExtractor={(sale) => sale.id}
        className="bg-surface"
        ItemSeparatorComponent={Separator}
        ListEmptyComponent={sales && <EmptyState>Belum ada transaksi di hari ini.</EmptyState>}
        renderItem={({ item: sale }) => (
          <ListRow
            title={sale.number}
            note={`${timeText(sale.created_at)}, ${sale.cashier}${sale.status === "VOID" ? ", dibatalkan" : ""}`}
            tone={sale.status === "VOID" ? "muted" : "ink"}
            right={formatRupiah(sale.total)}
            onPress={() => router.push({ pathname: "/sale/[id]", params: { id: sale.id } })}
          />
        )}
      />
    </ListTemplate>
  );
}
