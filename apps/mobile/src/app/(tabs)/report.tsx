import { formatRupiah, recapText } from "@lakubos/core";
import { useState } from "react";
import { Share } from "react-native";
import { Button } from "../../components/atoms/button";
import { Card } from "../../components/atoms/card";
import { Text } from "../../components/atoms/text";
import { Toggle } from "../../components/atoms/toggle";
import { Amount } from "../../components/molecules/amount";
import { DayPicker } from "../../components/molecules/day-picker";
import { EmptyState } from "../../components/molecules/empty-state";
import { ListRow } from "../../components/molecules/list-row";
import { ScreenTemplate } from "../../components/templates/screen-template";
import { dailyReport } from "../../data/sales";
import { useAppMutation } from "../../hooks/use-app-mutation";
import { useLocalQuery } from "../../hooks/use-local-query";
import { dateText } from "../../lib/dates";
import { useApp } from "../../providers/app-provider";

const REVENUE_LABEL = "Tampilkan omzet di rekap";

export default function Report() {
  const { storeName } = useApp();
  const [day, setDay] = useState(() => new Date());
  const [showRevenue, setShowRevenue] = useState(false);
  const { data: report } = useLocalQuery(["report", dateText(day)], (ctx) => dailyReport(ctx, day));
  const share = useAppMutation(async () => {
    if (!report) return;
    const recap = { ...report, storeName: storeName ?? "", dateText: dateText(day) };
    await Share.share({ message: recapText(recap, showRevenue) });
  });
  if (!report) return null;

  return (
    <ScreenTemplate>
      <DayPicker day={day} onChange={setDay} />
      <Amount label="Omzet" value={report.revenue} note={`Laba kotor ${formatRupiah(report.grossProfit)}`} />
      <Card>
        <ListRow title="Transaksi" right={String(report.transactions)} />
        <ListRow title="Barang laku" right={String(report.itemsSold)} />
        <ListRow title="Dibatalkan" right={String(report.voids)} />
      </Card>
      <Text size="lg" bold>
        Paling laris
      </Text>
      {report.top.length === 0 ? (
        <EmptyState>Belum ada penjualan.</EmptyState>
      ) : (
        <Card>
          {report.top.map((item) => (
            <ListRow key={item.product_id} title={item.name} right={String(item.qty)} />
          ))}
        </Card>
      )}
      <Card>
        <ListRow
          title={REVENUE_LABEL}
          right={<Toggle label={REVENUE_LABEL} value={showRevenue} onChange={setShowRevenue} />}
        />
      </Card>
      <Button
        title="Bagikan rekap"
        icon="share"
        onPress={share.run}
        disabled={share.busy || report.transactions === 0}
      />
    </ScreenTemplate>
  );
}
