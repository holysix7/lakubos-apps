import { calculateTotals } from "@lakubos/core";
import { router } from "expo-router";
import { useState } from "react";
import { FlatList, View } from "react-native";
import { findBySku, listProducts, type Product } from "../../data/products";
import { useDebounced } from "../../hooks/use-debounced";
import { useLocalPages } from "../../hooks/use-local-pages";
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
  const [typed, setTyped] = useState("");
  const search = useDebounced(typed);
  const [scanning, setScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState("");
  const { rows: products, loadMore } = useLocalPages(["products", "active", search], (c, page) =>
    listProducts(c, search, false, page),
  );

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
            value={typed}
            onChangeText={setTyped}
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
        onEndReached={loadMore}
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
