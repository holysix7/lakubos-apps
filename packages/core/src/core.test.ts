import { describe, expect, it } from "vitest";
import {
  activePlan,
  calculateChange,
  calculateTotals,
  can,
  encodeEscPos,
  expectedCash,
  formatRupiah,
  parseRupiah,
  recapText,
  receiptLines,
  suggestCash,
} from "./index";

describe("uang", () => {
  it("format dan parse rupiah", () => {
    expect(formatRupiah(1234567)).toBe("Rp1.234.567");
    expect(formatRupiah(-5000)).toBe("-Rp5.000");
    expect(parseRupiah("Rp1.234.567")).toBe(1234567);
    expect(parseRupiah("")).toBe(0);
  });
});

describe("keranjang", () => {
  it("hitung subtotal, diskon, dan kembalian", () => {
    const t = calculateTotals(
      [
        { price: 3500, qty: 3 },
        { price: 12000, qty: 1 },
      ],
      500,
    );
    expect(t).toEqual({ subtotal: 22500, discount: 500, total: 22000 });
    expect(calculateChange(t.total, 50000)).toBe(28000);
  });
  it("tolak input yang tidak masuk akal", () => {
    expect(() => calculateTotals([{ price: 1000, qty: 0 }])).toThrow();
    expect(() => calculateTotals([{ price: 10.5, qty: 1 }])).toThrow();
    expect(() => calculateTotals([{ price: 1000, qty: 1 }], 2000)).toThrow();
    expect(() => calculateChange(10000, 9000)).toThrow();
  });
  it("saran uang tunai", () => {
    expect(suggestCash(22000)).toEqual([22000, 25000, 30000, 40000]);
    expect(suggestCash(100000)).toEqual([100000]);
  });
});

it("kas seharusnya", () => {
  expect(expectedCash({ openingCash: 100000, cashSales: 250000, cashIn: 20000, cashOut: 35000 })).toBe(
    335000,
  );
});

it("kasir tidak bisa lihat modal atau void", () => {
  expect(can("CASHIER", "cost:view")).toBe(false);
  expect(can("CASHIER", "sale:void")).toBe(false);
  expect(can("ADMIN", "report:view")).toBe(false);
  expect(can("OWNER", "report:view")).toBe(true);
});

it("masa aktif Pro dan toleransi offline", () => {
  const e = { plan: "PRO", expiresAt: 1000 } as const;
  expect(activePlan(e, 999)).toBe("PRO");
  expect(activePlan(e, 1000)).toBe("FREE");
  expect(activePlan(e, 1000, 500)).toBe("PRO");
  expect(activePlan({ plan: "FREE", expiresAt: null }, 0)).toBe("FREE");
});

describe("struk", () => {
  const data = {
    storeName: "Toko Berkah Jaya Makmur Sentosa Abadi",
    number: "20261222-0001",
    dateText: "22/12/2026 10.00",
    cashier: "Siti",
    items: [{ name: "Beras Premium Cap Dua Ikan Mas Karung 5 Kilogram", qty: 2, price: 78000 }],
    subtotal: 156000,
    discount: 1000,
    total: 155000,
    paid: 200000,
    change: 45000,
    branding: true,
  };
  it("tidak melebihi lebar kertas", () => {
    for (const w of [32, 48] as const) {
      const lines = receiptLines(data, w);
      expect(Math.max(...lines.map((l) => l.length))).toBeLessThanOrEqual(w);
    }
    expect(receiptLines(data).join("\n")).toContain("Laku, Bos!");
    expect(receiptLines({ ...data, branding: false }).join("\n")).not.toContain("Lakubos");
  });
  it("encode ESC/POS", () => {
    const b = encodeEscPos(["A→"]);
    expect([...b.slice(0, 5)]).toEqual([0x1b, 0x40, 0x41, 0x3f, 0x0a]);
  });
});

it("rekap menyembunyikan omzet secara default", () => {
  const r = {
    storeName: "T",
    dateText: "d",
    itemsSold: 87,
    transactions: 20,
    revenue: 900000,
    topProduct: "Kopi",
  };
  expect(recapText(r)).not.toContain("900.000");
  expect(recapText(r, true)).toContain("Rp900.000");
});
