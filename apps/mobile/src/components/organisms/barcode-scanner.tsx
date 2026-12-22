import { CameraView, useCameraPermissions } from "expo-camera";
import { useRef } from "react";
import { Modal, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "../atoms/button";
import { Text } from "../atoms/text";

const REPEAT_MS = 1500;

export function BarcodeScanner({
  visible,
  onScan,
  onClose,
  status,
}: {
  visible: boolean;
  onScan: (code: string) => void;
  onClose: () => void;
  status?: string;
}) {
  const [permission, ask] = useCameraPermissions();
  const insets = useSafeAreaInsets();
  const last = useRef({ code: "", at: 0 });

  return (
    <Modal visible={visible} onRequestClose={onClose} animationType="slide">
      <View className="flex-1 bg-paper" style={{ paddingTop: insets.top }}>
        {permission?.granted ? (
          <CameraView
            style={{ flex: 1 }}
            barcodeScannerSettings={{
              barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e", "code128", "code39", "qr"],
            }}
            onBarcodeScanned={({ data }) => {
              const now = Date.now();
              // Kamera membaca barcode yang sama berkali-kali per detik.
              if (data === last.current.code && now - last.current.at < REPEAT_MS) return;
              last.current = { code: data, at: now };
              onScan(data);
            }}
          />
        ) : (
          <View className="flex-1 justify-center gap-4 p-6">
            <Text className="text-center">Izinkan kamera buat scan barcode produk.</Text>
            {permission?.canAskAgain === false ? (
              <Text tone="muted" className="text-center">
                Aktifkan izin kamera Lakubos di Pengaturan HP.
              </Text>
            ) : (
              <Button title="Izinkan kamera" onPress={() => void ask()} />
            )}
          </View>
        )}
        <View className="gap-3 px-4 pt-4" style={{ paddingBottom: insets.bottom + 16 }}>
          {status && (
            <Text bold className="text-center">
              {status}
            </Text>
          )}
          <Button title="Selesai" kind="quiet" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}
