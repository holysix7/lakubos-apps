import { type ChangeEvent, useEffect, useRef, useState } from "react";
import { shrinkPhoto } from "~/lib/shrink-photo";
import { Button } from "../atoms/button";
import { ProductImage } from "../atoms/product-image";
import { Field, FormError } from "./field";

/** Mengisi `photo` dan `removePhoto` di form. */
export function PhotoField({ current }: { current: string | null }) {
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const field = event.currentTarget;
    const file = field.files?.[0];
    setError(undefined);
    setPreview(null);
    if (!file) return;
    try {
      const small = await shrinkPhoto(file);
      // Isi input diganti dengan versi kecilnya, jadi form mengirim yang sudah dikompres.
      const files = new DataTransfer();
      files.items.add(small);
      field.files = files.files;
      setPreview(URL.createObjectURL(small));
      setRemoved(false);
    } catch {
      field.value = "";
      setError("Foto tidak bisa dibaca. Pakai file JPG, PNG, atau WebP.");
    }
  }

  const src = preview ?? (removed ? null : current);
  return (
    <div className="flex items-start gap-4">
      <ProductImage src={src} size={96} />
      <div className="grid flex-1 gap-2">
        <Field
          ref={input}
          label="Foto (boleh kosong)"
          name="photo"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={choose}
        />
        <FormError message={error} />
        {removed && <input type="hidden" name="removePhoto" value="1" />}
        {src && (
          <Button
            type="button"
            kind="danger"
            onClick={() => {
              if (input.current) input.current.value = "";
              setPreview(null);
              setRemoved(true);
            }}
          >
            Hapus foto
          </Button>
        )}
      </div>
    </div>
  );
}
