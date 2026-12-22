import { Icon } from "./icon";

/** Tanpa `src`, yang tampil gambar default. */
export function ProductImage({ src, size = 40 }: { src: string | null; size?: number }) {
  return (
    <span
      className="inline-flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-line bg-paper text-muted"
      style={{ width: size, height: size }}
    >
      {src ? (
        // Nama produknya selalu tertulis di sebelah gambar.
        <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
      ) : (
        <Icon name="product" size={size / 2} />
      )}
    </span>
  );
}

export const imageUrl = (imageId: string | null) => imageId && `/images/${imageId}`;
