import { Alert, Platform } from "react-native";

// Alert bawaan React Native tidak menampilkan apa-apa di browser, jadi di sana pakai dialog browser.

export function notify(title: string, message: string) {
  if (Platform.OS === "web") window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}

export function confirm(title: string, message: string, yes: string, onYes: () => void) {
  if (Platform.OS === "web") {
    if (window.confirm(`${title}\n\n${message}`)) onYes();
    return;
  }
  Alert.alert(title, message, [
    { text: "Cek lagi", style: "cancel" },
    { text: yes, onPress: onYes },
  ]);
}
