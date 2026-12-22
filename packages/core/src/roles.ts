export const ROLES = ["OWNER", "ADMIN", "CASHIER"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  CASHIER: "Kasir",
};

export type Permission =
  | "sale:create"
  | "sale:void"
  | "product:manage"
  | "cost:view"
  | "report:view"
  | "user:manage"
  | "subscription:manage"
  | "device:manage";

const PERMISSIONS: Record<Role, ReadonlyArray<Permission>> = {
  OWNER: [
    "sale:create",
    "sale:void",
    "product:manage",
    "cost:view",
    "report:view",
    "user:manage",
    "subscription:manage",
    "device:manage",
  ],
  ADMIN: ["sale:create", "sale:void", "product:manage", "cost:view"],
  CASHIER: ["sale:create"],
};

export function can(role: Role, permission: Permission): boolean {
  return PERMISSIONS[role].includes(permission);
}
