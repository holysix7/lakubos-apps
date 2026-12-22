CREATE TABLE "identity"."staff" (
	"id" uuid PRIMARY KEY NOT NULL,
	"store_id" uuid NOT NULL,
	"username" text NOT NULL,
	"name" text NOT NULL,
	"role" text NOT NULL,
	"pin_hash" text NOT NULL,
	"pin_version" integer DEFAULT 1 NOT NULL,
	"must_change_pin" boolean NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp (3) with time zone NOT NULL,
	CONSTRAINT "staff_storeId_username_unique" UNIQUE("store_id","username"),
	CONSTRAINT "staff_role_check" CHECK ("identity"."staff"."role" IN ('OWNER', 'ADMIN', 'CASHIER'))
);
--> statement-breakpoint
ALTER TABLE "identity"."stores" ADD COLUMN "code" text;--> statement-breakpoint
-- Warung yang sudah ada: 6 huruf dari namanya + 6 karakter dari ID supaya unik.
UPDATE "identity"."stores" SET "code" = left(coalesce(nullif(regexp_replace(upper("name"), '(WARUNG|TOKO|KIOS|[^A-Z])', '', 'g'), ''), 'WARUNG'), 6) || upper(left("id"::text, 6));--> statement-breakpoint
ALTER TABLE "identity"."stores" ALTER COLUMN "code" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "identity"."staff" ADD CONSTRAINT "staff_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "identity"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."stores" ADD CONSTRAINT "stores_code_unique" UNIQUE("code");--> statement-breakpoint
-- Owner lama belum punya PIN di server. Mereka membuatnya di web, halaman Pengguna.
INSERT INTO "identity"."staff" ("id", "store_id", "username", "name", "role", "pin_hash", "must_change_pin", "created_at")
SELECT gen_random_uuid(), "id", 'owner', 'Owner', 'OWNER', '', false, now() FROM "identity"."stores";
