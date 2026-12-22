CREATE SCHEMA "billing";
--> statement-breakpoint
CREATE SCHEMA "identity";
--> statement-breakpoint
CREATE SCHEMA "integration";
--> statement-breakpoint
CREATE SCHEMA "inventory";
--> statement-breakpoint
CREATE SCHEMA "pos";
--> statement-breakpoint
CREATE TABLE "identity"."devices" (
	"id" uuid PRIMARY KEY NOT NULL,
	"store_id" uuid NOT NULL,
	"name" text NOT NULL,
	"token_hash" text NOT NULL,
	"created_at" timestamp (3) with time zone NOT NULL,
	"last_seen_at" timestamp (3) with time zone,
	CONSTRAINT "devices_tokenHash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "identity"."owners" (
	"id" uuid PRIMARY KEY NOT NULL,
	"store_id" uuid NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"created_at" timestamp (3) with time zone NOT NULL,
	CONSTRAINT "owners_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "identity"."pairing_codes" (
	"code_hash" text PRIMARY KEY NOT NULL,
	"store_id" uuid NOT NULL,
	"expires_at" timestamp (3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "inventory"."products" (
	"store_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"sku" text,
	"name" text NOT NULL,
	"price" bigint NOT NULL,
	"cost" bigint NOT NULL,
	"active" boolean NOT NULL,
	CONSTRAINT "products_store_id_id_pk" PRIMARY KEY("store_id","id")
);
--> statement-breakpoint
CREATE TABLE "pos"."sale_items" (
	"store_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"sale_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"name" text NOT NULL,
	"price" bigint NOT NULL,
	"cost" bigint NOT NULL,
	"qty" bigint NOT NULL,
	CONSTRAINT "sale_items_store_id_id_pk" PRIMARY KEY("store_id","id")
);
--> statement-breakpoint
CREATE TABLE "pos"."sales" (
	"store_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"number" text NOT NULL,
	"shift_id" uuid NOT NULL,
	"cashier_name" text NOT NULL,
	"status" text NOT NULL,
	"subtotal" bigint NOT NULL,
	"discount" bigint NOT NULL,
	"total" bigint NOT NULL,
	"paid" bigint NOT NULL,
	"created_at" timestamp (3) with time zone NOT NULL,
	"void_reason" text,
	"voided_by" text,
	"voided_at" timestamp (3) with time zone,
	CONSTRAINT "sales_store_id_id_pk" PRIMARY KEY("store_id","id"),
	CONSTRAINT "sales_status_check" CHECK ("pos"."sales"."status" IN ('PAID', 'VOID'))
);
--> statement-breakpoint
CREATE TABLE "pos"."shifts" (
	"store_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"cashier_name" text NOT NULL,
	"opening_cash" bigint NOT NULL,
	"opened_at" timestamp (3) with time zone NOT NULL,
	"expected_cash" bigint,
	"counted_cash" bigint,
	"note" text,
	"closed_at" timestamp (3) with time zone,
	CONSTRAINT "shifts_store_id_id_pk" PRIMARY KEY("store_id","id")
);
--> statement-breakpoint
CREATE TABLE "inventory"."stock_movements" (
	"store_id" uuid NOT NULL,
	"id" text NOT NULL,
	"product_id" uuid NOT NULL,
	"type" text NOT NULL,
	"qty" bigint NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"created_at" timestamp (3) with time zone NOT NULL,
	CONSTRAINT "stock_movements_store_id_id_pk" PRIMARY KEY("store_id","id")
);
--> statement-breakpoint
CREATE TABLE "identity"."stores" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"utc_offset_minutes" integer DEFAULT 420 NOT NULL,
	"created_at" timestamp (3) with time zone NOT NULL
);
--> statement-breakpoint
CREATE TABLE "billing"."subscriptions" (
	"store_id" uuid PRIMARY KEY NOT NULL,
	"plan" text NOT NULL,
	"expires_at_ms" bigint,
	"last_event_at_ms" bigint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "integration"."sync_events" (
	"store_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"type" text NOT NULL,
	"device_id" uuid NOT NULL,
	"received_at" timestamp (3) with time zone NOT NULL,
	CONSTRAINT "sync_events_store_id_id_pk" PRIMARY KEY("store_id","id")
);
--> statement-breakpoint
CREATE TABLE "integration"."webhook_events" (
	"id" text PRIMARY KEY NOT NULL,
	"type" text NOT NULL,
	"received_at" timestamp (3) with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "identity"."devices" ADD CONSTRAINT "devices_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "identity"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."owners" ADD CONSTRAINT "owners_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "identity"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "identity"."pairing_codes" ADD CONSTRAINT "pairing_codes_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "identity"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory"."products" ADD CONSTRAINT "products_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "identity"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos"."sale_items" ADD CONSTRAINT "sale_items_store_id_sale_id_sales_store_id_id_fk" FOREIGN KEY ("store_id","sale_id") REFERENCES "pos"."sales"("store_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos"."sales" ADD CONSTRAINT "sales_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "identity"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pos"."shifts" ADD CONSTRAINT "shifts_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "identity"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "inventory"."stock_movements" ADD CONSTRAINT "stock_movements_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "identity"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "billing"."subscriptions" ADD CONSTRAINT "subscriptions_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "identity"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "integration"."sync_events" ADD CONSTRAINT "sync_events_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "identity"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "devices_store_id_index" ON "identity"."devices" USING btree ("store_id");--> statement-breakpoint
CREATE INDEX "owners_store_id_index" ON "identity"."owners" USING btree ("store_id");--> statement-breakpoint
CREATE INDEX "pairing_codes_store_id_index" ON "identity"."pairing_codes" USING btree ("store_id");--> statement-breakpoint
CREATE INDEX "sale_items_store_id_sale_id_index" ON "pos"."sale_items" USING btree ("store_id","sale_id");--> statement-breakpoint
CREATE INDEX "sales_store_id_created_at_index" ON "pos"."sales" USING btree ("store_id","created_at");--> statement-breakpoint
CREATE INDEX "shifts_store_id_opened_at_index" ON "pos"."shifts" USING btree ("store_id","opened_at");--> statement-breakpoint
CREATE INDEX "stock_movements_store_id_product_id_index" ON "inventory"."stock_movements" USING btree ("store_id","product_id");