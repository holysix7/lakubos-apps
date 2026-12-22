import type { Plan } from "@lakubos/core";
import { Form, NavLink } from "react-router";
import { Icon, type IconName } from "../atoms/icon";
import { RefreshButton } from "../molecules/refresh-button";

const LINKS: Array<{ to: string; label: string; icon: IconName }> = [
  { to: "/dashboard", label: "Ringkasan", icon: "chart" },
  { to: "/sales", label: "Transaksi", icon: "bill" },
  { to: "/products", label: "Produk", icon: "product" },
  { to: "/staff", label: "Pengguna", icon: "users" },
  { to: "/devices", label: "HP kasir", icon: "phone" },
];

export function SiteHeader({ storeName, plan }: { storeName: string; plan: Plan }) {
  return (
    <header className="border-line border-b bg-surface">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
        <p className="font-extrabold">
          {storeName}
          {plan === "PRO" && <span className="ml-2 rounded bg-laku px-2 py-0.5 text-sm">Pro</span>}
        </p>
        <nav className="flex flex-wrap gap-1">
          {LINKS.map(({ to, label, icon }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `inline-flex items-center gap-2 rounded-xl px-3 py-2 ${isActive ? "bg-paper font-semibold" : "text-muted hover:text-ink"}`
              }
            >
              <Icon name={icon} size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-5">
          <RefreshButton />
          <Form method="post" action="/logout">
            <button
              type="submit"
              className="inline-flex cursor-pointer items-center gap-2 py-2 text-muted hover:text-ink"
            >
              <Icon name="logout" size={18} />
              Keluar
            </button>
          </Form>
        </div>
      </div>
    </header>
  );
}
