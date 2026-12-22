import { useQuery } from "@tanstack/react-query";
import { Form } from "react-router";
import { salesQuery } from "~/lib/live-queries";
import { Button, buttonClass } from "../atoms/button";
import { PageTitle } from "../atoms/heading";
import { Icon } from "../atoms/icon";
import { Input } from "../atoms/input";
import { LiveStatus } from "../molecules/live-status";
import { Pagination } from "../molecules/pagination";
import { SalesTable } from "./sales-table";

export function SalesOverview({ storeId, query: params }: { storeId: string; query: string }) {
  const query = useQuery(salesQuery(storeId, params));
  if (!query.data) return null;
  const { day, sales, info, offset, canExport, isToday } = query.data;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <PageTitle>Transaksi</PageTitle>
        <div className="flex flex-wrap items-center gap-3">
          <Form className="flex gap-2">
            <Input key={day} type="date" name="day" defaultValue={day} aria-label="Tanggal" />
            <Button kind="quiet">Lihat</Button>
          </Form>
          {canExport ? (
            <a className={buttonClass("primary")} href={`/sales.csv?day=${day}`}>
              <Icon name="download" />
              Export CSV
            </a>
          ) : (
            <span className="inline-flex items-center gap-2 text-muted">
              <Icon name="crown" size={18} />
              Export CSV ada di Pro
            </span>
          )}
        </div>
      </div>
      {isToday && <LiveStatus query={query} offset={offset} />}
      <SalesTable sales={sales} offset={offset} />
      <Pagination {...info} />
    </div>
  );
}
