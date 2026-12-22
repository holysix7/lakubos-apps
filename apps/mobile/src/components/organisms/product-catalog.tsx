import { calculateTotals } from "@lakubos/core";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, View } from "react-native";
import { findBySku, listProducts, type Product } from "../../data/products";
import { useLocalQuery } from "../../hooks/use-local-query";
import { showError } from "../../lib/show-error";
import { useApp } from "../../providers/app-provider";
import { Button } from "../atoms/button";
import { Input } from "../atoms/input";
import { CartBar } from "../molecules/cart-bar";
import { EmptyState } from "../molecules/empty-state";
import { ProductTile } from "../molecules/product-tile";
import { ListTemplate } from "../templates/list-template";
import { BarcodeScanner } from "./barcode-scanner";

const NO_PRODUCTS = "Belum ada produk. Owner atau admin bisa menambahkannya di tab Produk.";

export function ProductCatalog() {
  const { ctx, cart, setQty } = useApp();
  const [search, setSearch] = useState("");
  const [scanning, setScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState("");
  const { data: products } = useLocalQuery(["products", "active", search], (c) => listProducts(c, search));

  const qtyOf = (id: string) => cart.find((line) => line.product.id === id)?.qty ?? 0;
  const count = cart.reduce((sum, line) => sum + line.qty, 0);
  const { total } = calculateTotals(cart.map((line) => ({ price: line.product.price, qty: line.qty })));

  const add = (product: Product): string => {
    const qty = qtyOf(product.id);
    if (qty >= product.stock) return `Stok ${product.name} tinggal ${product.stock}`;
    setQty(product, qty + 1);
    return `${product.name} masuk keranjang`;
  };
  const scan = (code: string) => {
    findBySku(ctx, code).then(
      (product) => setScanStatus(product ? add(product) : `Barcode ${code} belum terdaftar`),
      showError,
    );
  };

  return (
    <ListTemplate
      tools={
        <View className="flex-row gap-2.5">
          <Input
            accessibilityLabel="Cari produk"
            placeholder="Cari nama atau barcode"
            value={search}
            onChangeText={setSearch}
            className="flex-1"
          />
          <Button
            title="Scan"
            kind="quiet"
            icon="scan"
            onPress={() => {
              setScanStatus("Arahkan kamera ke barcode");
              setScanning(true);
            }}
          />
        </View>
      }
      footer={count > 0 && <CartBar count={count} total={total} onPress={() => router.push("/checkout")} />}
    >
      <FlatList
        data={products ?? []}
        numColumns={2}
        keyExtractor={(product) => product.id}
        keyboardShouldPersistTaps="handled"
        columnWrapperClassName="gap-2.5"
        contentContainerClassName="gap-2.5 px-4 pb-4"
        ListEmptyComponent={
          products && <EmptyState>{search ? "Produk tidak ketemu." : NO_PRODUCTS}</EmptyState>
        }
        renderItem={({ item }) => (
          <ProductTile
            product={item}
            qty={qtyOf(item.id)}
            onAdd={() => add(item)}
            onRemove={() => setQty(item, qtyOf(item.id) - 1)}
          />
        )}
      />
      <BarcodeScanner
        visible={scanning}
        status={scanStatus}
        onScan={scan}
        onClose={() => setScanning(false)}
      />
    </ListTemplate>
  );
}
