CREATE TABLE "ledger_totals" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"exchange" text NOT NULL,
	"wallet" text NOT NULL,
	"source" text NOT NULL,
	"day" text NOT NULL,
	"symbol" text NOT NULL,
	"coin" text NOT NULL,
	"pnl" double precision NOT NULL,
	"fee" double precision NOT NULL,
	"pnl_usd" double precision NOT NULL,
	"fee_usd" double precision NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "ledger_totals_key_idx" ON "ledger_totals" USING btree ("user_id","exchange","wallet","source","day","symbol","coin");