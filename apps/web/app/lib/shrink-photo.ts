const SIDE = 1024;

/** Kecilkan foto di browser sebelum dikirim, supaya hemat kuota. Server tetap mengompres dan mengeceknya lagi. */
export async function shrinkPhoto(file: File): Promise<File> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const draw = canvas.getContext("2d")!;
  // JPEG tidak punya transparan. Tanpa ini latar PNG jadi hitam.
  draw.fillStyle = "#fff";
  draw.fillRect(0, 0, canvas.width, canvas.height);
  draw.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.85));
  if (!blob) throw new Error("Foto tidak bisa dikecilkan");
  return new File([blob], "foto.jpg", { type: "image/jpeg" });
}
