import { type ReceiptData, receiptLines } from "@lakubos/core";
import { Share } from "react-native";

/**
 * Layar kasir cuma kenal interface ini.
 * Driver Bluetooth/LAN nanti: kirim encodeEscPos(receiptLines(data)) ke printernya,
 * lalu ganti nilai `printer` di bawah. Tidak ada layar yang perlu diubah.
 */
export interface PrinterService {
  readonly label: string;
  print(receipt: ReceiptData): Promise<void>;
}

const sharePrinter: PrinterService = {
  label: "Bagikan struk",
  async print(receipt) {
    // Tiga backtick bikin WhatsApp memakai huruf monospace, jadi kolomnya tetap lurus.
    await Share.share({ message: `\`\`\`${receiptLines(receipt).join("\n")}\`\`\`` });
  },
};

export const printer: PrinterService = sharePrinter;
