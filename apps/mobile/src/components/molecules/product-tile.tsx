import { formatRupiah } from "@lakubos/core";
import { Pressable, View } from "react-native";
import type { Product } from "../../data/products";
import { Text } from "../atoms/text";
import { ProductImage } from "./product-image";

export function ProductTile({
  product,
  qty,
  onAdd,
  onRemove,
}: {
  product: Product;
  qty: number;
  onAdd: () => void;
  onRemove: () => void;
}) {
  const soldOut = product.stock <= 0;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${product.name}, ${formatRupiah(product.price)}, stok ${product.stock}, di keranjang ${qty}`}
      accessibilityHint="Tekan untuk menambah, tahan untuk mengurangi"
      disabled={soldOut}
      onPress={onAdd}
      onLongPress={onRemove}
      className={`min-h-29 max-w-[49%] flex-1 justify-between gap-2 rounded-2xl border-2 bg-surface p-3 ${qty > 0 ? "border-laku" : "border-line"} ${soldOut ? "opacity-50" : "active:opacity-70"}`}
    >
      <ProductImage imageId={product.image_id} />
      <Text bold numberOfLines={2}>
        {product.name}
      </Text>
      <View className="flex-row items-end justify-between">
        <View>
          <Text>{formatRupiah(product.price)}</Text>
          <Text size="sm" tone="muted">
            {soldOut ? "Habis" : `Stok ${product.stock}`}
          </Text>
        </View>
        {qty > 0 && (
          <Text size="lg" bold>
            {qty}
          </Text>
        )}
      </View>
    </Pressable>
  );
}
