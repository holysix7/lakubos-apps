import { formatRupiah } from "@lakubos/core";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, View } from "react-native";
import { Button } from "../../components/atoms/button";
import { Input } from "../../components/atoms/input";
import { EmptyState } from "../../components/molecules/empty-state";
import { ListRow } from "../../components/molecules/list-row";
import { ListTemplate } from "../../components/templates/list-template";
import { listProducts } from "../../data/products";
import { useLocalQuery } from "../../hooks/use-local-query";

const Separator = () => <View className="h-px bg-line" />;

export default function Products() {
  const [search, setSearch] = useState("");
  const { data: products } = useLocalQuery(["products", "all", search], (ctx) =>
    listProducts(ctx, search, true),
  );
  const open = (id: string) => router.push({ pathname: "/product/[id]", params: { id } });
  return (
    <ListTemplate
      tools={
        <>
          <Button title="Tambah produk" icon="add" onPress={() => open("new")} />
          <Input
            accessibilityLabel="Cari di daftar produk"
            placeholder="Cari nama atau SKU"
            value={search}
            onChangeText={setSearch}
          />
        </>
      }
    >
      <FlatList
        data={products ?? []}
        keyExtractor={(product) => product.id}
        keyboardShouldPersistTaps="handled"
        className="bg-surface"
        ItemSeparatorComponent={Separator}
        ListEmptyComponent={
          products && <EmptyState>{search ? "Produk tidak ketemu." : "Belum ada produk."}</EmptyState>
        }
        renderItem={({ item }) => (
          <ListRow
            title={item.name}
            note={[item.active ? `Stok ${item.stock}` : "Nonaktif", item.sku].filter(Boolean).join(", ")}
            tone={item.active ? "ink" : "muted"}
            right={formatRupiah(item.price)}
            onPress={() => open(item.id)}
          />
        )}
      />
    </ListTemplate>
  );
}
