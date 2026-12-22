import { Form, useNavigation } from "react-router";
import { Button } from "../atoms/button";
import { SectionTitle } from "../atoms/heading";
import { Field, SelectField } from "../molecules/field";

export function StockForm({ stock, saved }: { stock: number; saved: boolean }) {
  const busy = useNavigation().state !== "idle";
  return (
    <section>
      <SectionTitle>Stok sekarang: {stock}</SectionTitle>
      <Form method="post" className="grid gap-4">
        <input type="hidden" name="intent" value="stock" />
        <SelectField label="Perubahan" name="direction" defaultValue="in">
          <option value="in">Barang masuk</option>
          <option value="out">Kurangi stok</option>
        </SelectField>
        <Field label="Jumlah" name="qty" type="number" inputMode="numeric" min={1} step={1} required />
        <Field label="Catatan (boleh kosong)" name="note" maxLength={200} />
        {saved && <p role="status">Stok sudah diubah.</p>}
        <Button kind="quiet" disabled={busy}>
          Ubah stok
        </Button>
        <p className="text-muted text-sm">
          Penjualan di HP yang belum terkirim belum terhitung di angka ini. Untuk hitung ulang stok fisik,
          pakai HP kasir.
        </p>
      </Form>
    </section>
  );
}
