import { Image } from "expo-image";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { type Ctx, UserError } from "../data/context";
import { outboxStatus } from "../data/outbox";
import { requireProductManager, saveImageId } from "../data/products";
import { pairedApi, rethrow } from "./api";
import { syncNow } from "./sync";

export interface Photo {
  /** Buat ditampilkan sebelum terkirim. */
  uri: string;
  base64: string;
}

const SIDE = 1024;
const PICKER: ImagePicker.ImagePickerOptions = {
  mediaTypes: ["images"],
  allowsEditing: true,
  aspect: [1, 1],
  exif: false,
};

/** null = batal memilih. */
export async function pickPhoto(from: "camera" | "gallery"): Promise<Photo | null> {
  if (from === "camera" && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
    throw new UserError("Izinkan kamera untuk Lakubos di Pengaturan HP, lalu coba lagi.");
  }
  const picked = await (from === "camera"
    ? ImagePicker.launchCameraAsync(PICKER)
    : ImagePicker.launchImageLibraryAsync(PICKER));
  const asset = picked.assets?.[0];
  if (!asset) return null;
  try {
    // Dikecilkan di HP supaya hemat kuota. Server tetap mengompres dan mengeceknya lagi.
    const context = ImageManipulator.manipulate(asset.uri);
    if (Math.max(asset.width, asset.height) > SIDE) {
      context.resize(asset.width >= asset.height ? { width: SIDE } : { height: SIDE });
    }
    const image = await context.renderAsync();
    const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8, base64: true });
    if (!saved.base64) throw new Error("Hasil kompres kosong");
    return { uri: saved.uri, base64: saved.base64.replace(/^data:[^,]*,/, "") };
  } catch (error) {
    if (__DEV__) console.warn("Gagal mengompres foto", error);
    throw new UserError("Foto ini tidak bisa dibaca. Coba foto lain.");
  }
}

/** Butuh internet. `photo` null = hapus foto. */
export async function uploadPhoto(
  ctx: Ctx,
  actorId: string,
  productId: string,
  photo: Photo | null,
): Promise<void> {
  await requireProductManager(ctx, actorId);
  try {
    // Produknya harus sudah ada di server. Sync yang sedang jalan bisa saja mulai sebelum produk ini disimpan.
    await syncNow(ctx);
    if ((await outboxStatus(ctx)).pending > 0) await syncNow(ctx);
    const { imageId } = await (await pairedApi()).setProductImage(productId, photo?.base64 ?? null);
    await saveImageId(ctx, productId, imageId);
  } catch (error) {
    rethrow(error, "Foto butuh internet. Cek koneksi, lalu coba lagi.");
  }
}

export const clearPhotoCache = () => Image.clearDiskCache().catch(() => false);
