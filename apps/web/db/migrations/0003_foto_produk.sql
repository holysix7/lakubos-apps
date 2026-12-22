CREATE TABLE "inventory"."product_images" (
	"store_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"id" uuid NOT NULL,
	"data" "bytea" NOT NULL,
	CONSTRAINT "product_images_store_id_product_id_pk" PRIMARY KEY("store_id","product_id"),
	CONSTRAINT "product_images_id_unique" UNIQUE("id")
);
--> statement-breakpoint
ALTER TABLE "inventory"."product_images" ADD CONSTRAINT "product_images_store_id_product_id_products_store_id_id_fk" FOREIGN KEY ("store_id","product_id") REFERENCES "inventory"."products"("store_id","id") ON DELETE cascade ON UPDATE no action;