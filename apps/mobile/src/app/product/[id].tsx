import { useLocalSearchParams } from "expo-router";
import { EmptyState } from "../../components/molecules/empty-state";
import { ProductForm } from "../../components/organisms/product-form";
import { ScreenTemplate } from "../../components/templates/screen-template";
import { getProduct } from "../../data/products";
import { useLocalQuery } from "../../hooks/use-local-query";

export default function ProductPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === "new";
  const { data: product } = useLocalQuery(["product", id], async (ctx) =>
    isNew ? null : getProduct(ctx, id),
  );
  if (product === undefined) return null;
  if (product || isNew) return <ProductForm product={product} />;
  return (
    <ScreenTemplate>
      <EmptyState>Produk tidak ditemukan.</EmptyState>
    </ScreenTemplate>
  );
}
