import { useEffect, useState } from "react";

/** Nilai terbaru setelah berhenti berubah sebentar, supaya daftar tidak dicari ulang tiap huruf. */
export function useDebounced<T>(value: T, delayMs = 300): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return settled;
}
