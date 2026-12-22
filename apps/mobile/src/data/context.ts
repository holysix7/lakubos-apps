export type Param = string | number | null;

/** Lapisan tipis di atas SQLite, supaya logika data bisa dites di Node tanpa HP. */
export interface Db {
  run(sql: string, params?: Array<Param>): Promise<void>;
  all<T>(sql: string, params?: Array<Param>): Promise<Array<T>>;
  first<T>(sql: string, params?: Array<Param>): Promise<T | null>;
}

/** Potongan daftar. Tanpa ini, semua barisnya diambil. */
export interface Page {
  limit: number;
  offset: number;
}
export const ALL_ROWS: Page = { limit: -1, offset: 0 };

export interface Ctx {
  /** Buat baca data. Semua penulisan lewat tx(). */
  db: Db;
  tx<T>(work: (db: Db) => Promise<T>): Promise<T>;
  uuid(): string;
  now(): Date;
  sha256(text: string): Promise<string>;
}

/** Kesalahan yang pesannya aman ditampilkan ke kasir. */
export class UserError extends Error {}

/** Transaksi antre satu per satu, jadi dua proses tidak bisa saling menyela. */
export function createTx(db: Db): Ctx["tx"] {
  let queue: Promise<unknown> = Promise.resolve();
  return (work) => {
    const job = queue.then(async () => {
      await db.run("BEGIN IMMEDIATE");
      try {
        const result = await work(db);
        await db.run("COMMIT");
        return result;
      } catch (error) {
        await db.run("ROLLBACK");
        throw error;
      }
    });
    queue = job.catch(() => undefined);
    return job;
  };
}

/** Awal dan akhir hari menurut jam HP, dalam ISO UTC. */
export function localDayRange(day: Date): [string, string] {
  const start = new Date(day.getFullYear(), day.getMonth(), day.getDate());
  const end = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
  return [start.toISOString(), end.toISOString()];
}
