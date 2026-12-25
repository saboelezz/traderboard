CREATE TABLE "account_flows" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"flow_key" text NOT NULL,
	"exchange" text NOT NULL,
	"wallet" text NOT NULL,
	"at" timestamp with time zone NOT NULL,
	"kind" text NOT NULL,
	"via" text NOT NULL,
	"coin" text NOT NULL,
	"amount" double precision NOT NULL,
	"usd" double precision,
	"symbol" text
);
--> statement-breakpoint
ALTER TABLE "trades" ADD COLUMN "funding" real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "trades" ADD COLUMN "liquidated" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "account_flows_user_key_idx" ON "account_flows" USING btree ("user_id","flow_key");--> statement-breakpoint
CREATE INDEX "account_flows_user_at_idx" ON "account_flows" USING btree ("user_id","at");--> statement-breakpoint
CREATE INDEX "account_flows_user_symbol_idx" ON "account_flows" USING btree ("user_id","symbol");