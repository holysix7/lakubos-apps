import { PLAN_LIMITS } from "@lakubos/core";
import { Card } from "../components/atoms/card";
import { Text } from "../components/atoms/text";
import { ListRow } from "../components/molecules/list-row";
import { PlanOffers } from "../components/organisms/plan-offers";
import { ScreenTemplate } from "../components/templates/screen-template";
import { getSetting } from "../data/settings";
import { useLocalQuery } from "../hooks/use-local-query";
import { useApp } from "../providers/app-provider";

export default function Pro() {
  const { plan } = useApp();
  const { data: storeId } = useLocalQuery(["remote-store"], (ctx) => getSetting(ctx, "remoteStoreId"));
  return (
    <ScreenTemplate>
      <Text size="xl" bold>
        {plan === "PRO" ? "Pro aktif, Bos!" : "Naik ke Pro"}
      </Text>
      <Card>
        <ListRow
          icon="product"
          title="Produk tanpa batas"
          note={`Free: ${PLAN_LIMITS.FREE.maxProducts} produk aktif`}
        />
        <ListRow
          icon="users"
          title="Kasir tanpa batas"
          note={`Free: ${PLAN_LIMITS.FREE.maxCashiers} kasir`}
        />
        <ListRow icon="download" title="Export laporan ke CSV" note="Dari dashboard web" />
        <ListRow icon="bill" title="Struk tanpa tulisan Lakubos" />
      </Card>
      {plan === "FREE" && storeId !== undefined && <PlanOffers storeId={storeId} />}
    </ScreenTemplate>
  );
}
