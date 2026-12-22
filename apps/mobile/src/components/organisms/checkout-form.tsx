import { calculateTotals, formatRupiah, suggestCash } from "@lakubos/core";
import { router } from "expo-router";
import * as Speech from "expo-speech";
import { useState } from "react";
import { View } from "react-native";
import { createSale } from "../../data/sales";
import { getSetting } from "../../data/settings";
import { useAppMutation } from "../../hooks/use-app-mutation";
import { useApp } from "../../providers/app-provider";
import { Button } from "../atoms/button";
import { Card } from "../atoms/card";
import { Text } from "../atoms/text";
import { Amount } from "../molecules/amount";
import { Choices } from "../molecules/choices";
import { ListRow } from "../molecules/list-row";
import { MoneyField } from "../molecules/money-field";
import { QuantityStepper } from "../molecules/quantity-stepper";
import { ScreenTemplate } from "../templates/screen-template";

export function CheckoutForm() {
  const { ctx, user, cart, saleId, setQty, clearCart } = useApp();
  const [discount, setDiscount] = useState(0);
  const [paid, setPaid] = useState(0);

  const { subtotal } = calculateTotals(cart.map((line) => ({ price: line.product.price, qty: line.qty })));
  const total = Math.max(0, subtotal - discount);
  const problem =
    discount > subtotal ? "Diskon lebih besar dari belanjaan" : paid < total ? "Uang belum cukup" : null;

  const pay = useAppMutation(
    async () => {
      await createSale(ctx, {
        id: saleId,
        userId: user!.id,
        lines: cart.map((line) => ({ productId: line.product.id, qty: line.qty })),
        discount,
        paid,
        shownTotal: total,
      });
      if ((await getSetting(ctx, "voice")) !== "off") Speech.speak("Laku, Bos!", { language: "id-ID" });
    },
    {
      sync: true,
      onSuccess: () => {
        router.replace({ pathname: "/sale/[id]", params: { id: saleId, fresh: "1" } });
        clearCart();
      },
    },
  );

  return (
    <ScreenTemplate
      footer={
        <>
          <View className="flex-row items-baseline justify-between">
            <Text tone="muted">{problem ?? "Kembalian"}</Text>
            {!problem && (
              <Text size="lg" bold>
                {formatRupiah(paid - total)}
              </Text>
            )}
          </View>
          <Button title="Terima uang" onPress={pay.run} disabled={pay.busy || problem !== null} />
        </>
      }
    >
      <Card>
        {cart.map(({ product, qty }) => (
          <ListRow
            key={product.id}
            title={product.name}
            note={`${formatRupiah(product.price)} × ${qty} = ${formatRupiah(product.price * qty)}`}
            right={
              <QuantityStepper
                name={product.name}
                qty={qty}
                max={product.stock}
                onChange={(next) => setQty(product, next)}
              />
            }
          />
        ))}
      </Card>
      <Amount label="Total" value={total} />
      <MoneyField label="Uang diterima" value={paid} onChange={setPaid} />
      <Choices
        options={suggestCash(total).map((cash) => ({
          value: String(cash),
          label: cash === total ? "Uang pas" : formatRupiah(cash),
        }))}
        value={String(paid)}
        onChange={(cash) => setPaid(Number(cash))}
      />
      <MoneyField label="Diskon" value={discount} onChange={setDiscount} />
    </ScreenTemplate>
  );
}
