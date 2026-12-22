import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router";
import { Input } from "../atoms/input";

const DELAY_MS = 300;

/** Mencari sendiri setelah berhenti mengetik. Enter mencari saat itu juga. */
export function ProductSearch({ value }: { value: string }) {
  const [, setSearch] = useSearchParams();
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  // Tombol Back dan menu juga mengganti pencarian. Yang sedang diketik jangan ditimpa.
  useEffect(() => {
    if (input.current && input.current !== document.activeElement) input.current.value = value;
  }, [value]);

  function search() {
    clearTimeout(timer.current);
    const next = input.current?.value.trim() ?? "";
    if (next === value) return;
    setSearch(
      (old) => {
        const params = new URLSearchParams(old);
        params.delete("page");
        if (next) params.set("q", next);
        else params.delete("q");
        return params;
      },
      { replace: true, preventScrollReset: true },
    );
  }

  return (
    <search className="max-w-md">
      <Input
        ref={input}
        type="search"
        defaultValue={value}
        placeholder="Cari nama atau SKU"
        aria-label="Cari produk"
        maxLength={120}
        onChange={() => {
          clearTimeout(timer.current);
          timer.current = setTimeout(search, DELAY_MS);
        }}
        onKeyDown={(event) => event.key === "Enter" && search()}
      />
    </search>
  );
}
