import { useQuery } from "@tanstack/react-query";
import { savePurchasedEntitlement } from "../../data/settings";
import { useAppMutation } from "../../hooks/use-app-mutation";
import { useApp } from "../../providers/app-provider";
import { billing } from "../../services/billing";
import { Button } from "../atoms/button";
import { Text } from "../atoms/text";
import { EmptyState } from "../molecules/empty-state";

export function PlanOffers({ storeId }: { storeId: string }) {
  const { ctx, refresh } = useApp();
  const { data: offers } = useQuery({
    queryKey: ["offers", storeId],
    // Gagal ambil harga, misalnya karena offline, cukup tampil sebagai "belum tersedia".
    queryFn: () => billing.offers(storeId).catch(() => []),
    enabled: billing.available,
  });
  const buy = useAppMutation(
    async (offerId: string) => {
      const bought = await billing.buy(storeId, offerId);
      if (!bought) return;
      await savePurchasedEntitlement(ctx, bought);
      await refresh();
    },
    { sync: true },
  );
  const restore = useAppMutation(async () => {
    const found = await billing.restore(storeId);
    if (found.plan === "PRO") await savePurchasedEntitlement(ctx, found);
    await refresh();
  });

  if (!billing.available) return <EmptyState>Pembayaran belum diatur di versi ini.</EmptyState>;
  if (!offers) return null;
  if (offers.length === 0) {
    return <EmptyState>Paket belum tersedia. Cek internet, lalu buka lagi halaman ini.</EmptyState>;
  }
  return (
    <>
      {offers.map((offer) => (
        <Button
          key={offer.id}
          title={`${offer.title}, ${offer.price}`}
          onPress={() => buy.run(offer.id)}
          disabled={buy.busy}
        />
      ))}
      <Text size="sm" tone="muted">
        Perpanjang otomatis. Bisa dibatalkan kapan saja lewat Play Store atau App Store.
      </Text>
      <Button title="Pulihkan pembelian" kind="quiet" onPress={restore.run} disabled={restore.busy} />
    </>
  );
}
