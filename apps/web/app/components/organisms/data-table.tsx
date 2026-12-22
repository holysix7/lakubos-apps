import {
  type ColumnDef,
  createSortedRowModel,
  type OnChangeFn,
  rowSortingFeature,
  type SortingState,
  sortFns,
  tableFeatures,
  useTable,
} from "@tanstack/react-table";
import { Icon } from "../atoms/icon";
import { Panel } from "../atoms/panel";
import { EmptyState } from "../molecules/empty-state";

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
});

// biome-ignore lint/suspicious/noExplicitAny: tipe nilai tiap kolom memang berbeda
export type Column<Row extends object> = ColumnDef<typeof features, Row, any>;

const ARIA_SORT = { asc: "ascending", desc: "descending" } as const;

/** Tabel yang bisa diurutkan. Kolom di `numeric` rata kanan. `columns` harus konstanta di luar komponen. */
export function DataTable<Row extends { id: string }>({
  columns,
  data,
  empty,
  numeric = [],
  serverSort,
}: {
  columns: Array<Column<Row>>;
  data: Array<Row>;
  empty: string;
  numeric?: ReadonlyArray<string>;
  /** Isi kalau datanya cuma satu halaman, jadi pengurutannya harus dikerjakan server. */
  serverSort?: { sorting: SortingState; onSortingChange: OnChangeFn<SortingState> };
}) {
  const table = useTable({
    features,
    columns,
    data,
    getRowId: (row) => row.id,
    ...(serverSort && {
      state: { sorting: serverSort.sorting },
      onSortingChange: serverSort.onSortingChange,
      manualSorting: true,
    }),
  });
  const align = (id: string) => (numeric.includes(id) ? "text-right tabular-nums" : "text-left");

  if (data.length === 0) {
    return (
      <Panel>
        <EmptyState>{empty}</EmptyState>
      </Panel>
    );
  }
  return (
    <Panel>
      <table className="w-full">
        <thead>
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                return (
                  <th
                    key={header.id}
                    aria-sort={sorted ? ARIA_SORT[sorted] : undefined}
                    className={`px-4 py-2 font-medium text-muted text-sm ${align(header.column.id)}`}
                  >
                    {header.column.getCanSort() ? (
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className="inline-flex min-h-8 cursor-pointer items-center gap-1 whitespace-nowrap hover:text-ink"
                      >
                        <table.FlexRender header={header} />
                        <Icon name={sorted ? `sort-${sorted}` : "sort"} size={14} />
                      </button>
                    ) : (
                      <table.FlexRender header={header} />
                    )}
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody className="divide-y divide-line">
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id}>
              {row.getAllCells().map((cell) => (
                <td key={cell.id} className={`px-4 py-3 ${align(cell.column.id)}`}>
                  <table.FlexRender cell={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}
