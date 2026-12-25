CREATE TABLE "exchange_links" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"exchange" text NOT NULL,
	"market" text NOT NULL,
	"api_key" text NOT NULL,
	"api_secret" text NOT NULL,
	"key_end" text NOT NULL,
	"symbols" text DEFAULT '' NOT NULL,
	"synced_until" timestamp with time zone,
	"last_try_at" timestamp with time zone,
	"last_ok_at" timestamp with time zone,
	"status" text DEFAULT 'waiting' NOT NULL,
	"last_added" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "exchange_links_user_exchange_market_idx" ON "exchange_links" USING btree ("user_id","exchange","market");--> statement-breakpoint
CREATE INDEX "exchange_links_try_idx" ON "exchange_links" USING btree ("last_try_at");