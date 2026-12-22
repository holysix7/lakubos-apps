import { formatRupiah, PLAN_LIMITS } from "@lakubos/core";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { Button } from "../../components/atoms/button";
import { Text } from "../../components/atoms/text";
import { EmptyState } from "../../components/molecules/empty-state";
import { SaleSummary } from "../../components/organisms/sale-summary";
import { VoidSaleForm } from "../../components/organisms/void-sale-form";
import { ScreenTemplate } from "../../components/templates/screen-template";
import { getSale } from "../../data/sales";
import { useAppMutation } from "../../hooks/use-app-mutation";
import { useLocalQuery } from "../../hooks/use-local-query";
import { dateText, timeText } from "../../lib/dates";
import { useApp } from "../../providers/app-provider";
import { printer } from "../../services/printer";

export default function SaleDetail() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const { storeName, plan } = useApp();
  const { data: sale } = useLocalQuery(["sale", id], (ctx) => getSale(ctx, id));
  const [voiding, setVoiding] = useState(false);
  const time = sale ? `${dateText(sale.created_at)} ${timeText(sale.created_at)}` : "";

  const print = useAppMutation(async () => {
    if (!sale) return;
    await printer.print({
      ...sale,
      storeName: storeName ?? "",
      dateText: time,
      voided: sale.status === "VOID",
      branding: !PLAN_LIMITS[plan].removeReceiptBranding,
    });
  });

  if (sale === undefined) return null;
  if (sale === null) {
    return (
      <ScreenTemplate>
        <EmptyState>Transaksi tidak ditemukan.</EmptyState>
      </ScreenTemplate>
    );
  }
  const justPaid = Boolean(fresh) && sale.status === "PAID";

  return (
    <ScreenTemplate
      footer={
        <>
          <Button
            title={printer.label}
            icon="share"
            kind={fresh ? "quiet" : "primary"}
            onPress={print.run}
            disabled={print.busy}
          />
          {fresh && <Button title="Transaksi baru" onPress={() => router.dismissTo("/")} />}
        </>
      }
    >
      <View>
        <Text size="display" bold>
          {justPaid ? "Laku, Bos!" : formatRupiah(sale.total)}
        </Text>
        {justPaid && <Text size="lg">Kembalian {formatRupiah(sale.change)}</Text>}
        <Text tone="muted">
          {sale.number}, {time}, kasir {sale.cashier}
        </Text>
      </View>
      {sale.status === "VOID" && (
        <Text bold tone="danger">
          Dibatalkan: {sale.void_reason}
        </Text>
      )}
      <SaleSummary sale={sale} />
      {sale.canVoid &&
        (voiding ? (
          <VoidSaleForm saleId={sale.id} onDone={() => setVoiding(false)} />
        ) : (
          <Button title="Batalkan transaksi" kind="danger" onPress={() => setVoiding(true)} />
        ))}
    </ScreenTemplate>
  );
}
