// Ambil cuma ikon yang ada di icon-names.json, supaya web tidak mengunduh dari API Iconify.
// Jalankan lagi setiap daftar ikon berubah: pnpm --filter @lakubos/design icons
import { readFile, writeFile } from "node:fs/promises";
import { getIconData } from "@iconify/utils";

const read = async (url) => JSON.parse(await readFile(url, "utf8"));
const names = await read(new URL("icon-names.json", import.meta.url));
const solar = await read(new URL(import.meta.resolve("@iconify-json/solar/icons.json")));

const icons = Object.fromEntries(
  Object.entries(names).map(([name, id]) => {
    const [prefix, key] = id.split(":");
    const data = prefix === "solar" ? getIconData(solar, key) : null;
    if (!data) throw new Error(`Ikon ${id} tidak ditemukan`);
    return [name, data];
  }),
);
await writeFile(new URL("icons.generated.json", import.meta.url), `${JSON.stringify(icons, null, 2)}\n`);
