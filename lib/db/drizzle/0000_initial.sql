CREATE TABLE "trade_fills" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"fill_key" text NOT NULL,
	"exchange" text NOT NULL,
	"market" text NOT NULL,
	"symbol" text NOT NULL,
	"asset" text NOT NULL,
	"position_side" text DEFAULT '' NOT NULL,
	"executed_at" timestamp with time zone NOT NULL,
	"side" text NOT NULL,
	"quantity" double precision NOT NULL,
	"price" double precision NOT NULL,
	"fee" double precision DEFAULT 0 NOT NULL,
	"fee_in_coin" double precision DEFAULT 0 NOT NULL,
	"pnl" double precision,
	"closes" boolean DEFAULT false NOT NULL,
	"leverage" double precision,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trades" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text,
	"timestamp" timestamp with time zone DEFAULT now() NOT NULL,
	"exchange" text DEFAULT 'manual' NOT NULL,
	"instrument_type" text DEFAULT 'spot' NOT NULL,
	"closed_at" timestamp with time zone,
	"asset" text NOT NULL,
	"symbol" text NOT NULL,
	"direction" text NOT NULL,
	"position_size" real NOT NULL,
	"entry_price" real NOT NULL,
	"exit_price" real,
	"fees" real DEFAULT 0 NOT NULL,
	"funding_rate" real,
	"realized_pnl" real,
	"remarks" text,
	"leverage" real DEFAULT 1 NOT NULL,
	"margin_used" real,
	"is_open" boolean DEFAULT true NOT NULL,
	"expiry" text,
	"strike_price" real,
	"option_type" text,
	"source_key" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text,
	"language" text DEFAULT 'en' NOT NULL,
	"theme" text DEFAULT 'dark' NOT NULL,
	"currency" text DEFAULT 'USD' NOT NULL,
	"alert_unrealized_pnl_threshold" real,
	"alert_funding_cost_threshold" real,
	"privacy_mode" boolean DEFAULT false NOT NULL,
	"report_seen_at" timestamp with time zone,
	"guide_hidden_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "day_notes" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text,
	"date" text NOT NULL,
	"notes" text,
	"emotional_state" text,
	"plan_followed" boolean,
	"sleep_quality" text,
	"market_context" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "trade_tags" (
	"id" serial PRIMARY KEY NOT NULL,
	"trade_id" integer NOT NULL,
	"tag" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "alert_log" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"local_date" text NOT NULL,
	"delivered" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "alert_settings" (
	"user_id" text PRIMARY KEY NOT NULL,
	"time_zone" text DEFAULT 'UTC' NOT NULL,
	"check_in_time" text,
	"check_in_days" integer DEFAULT 127 NOT NULL,
	"pattern_time" text,
	"pattern_days" integer DEFAULT 127 NOT NULL,
	"import_time" text,
	"import_days" integer DEFAULT 64 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "push_devices" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_sent_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "trade_tags" ADD CONSTRAINT "trade_tags_trade_id_trades_id_fk" FOREIGN KEY ("trade_id") REFERENCES "public"."trades"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "trade_fills_user_key_idx" ON "trade_fills" USING btree ("user_id","fill_key");--> statement-breakpoint
CREATE INDEX "trade_fills_user_symbol_idx" ON "trade_fills" USING btree ("user_id","exchange","market","symbol");--> statement-breakpoint
CREATE INDEX "trades_user_timestamp_idx" ON "trades" USING btree ("user_id","timestamp");--> statement-breakpoint
CREATE UNIQUE INDEX "trades_user_source_idx" ON "trades" USING btree ("user_id","source_key");--> statement-breakpoint
CREATE UNIQUE INDEX "settings_user_idx" ON "settings" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "day_notes_user_date_idx" ON "day_notes" USING btree ("user_id","date");--> statement-breakpoint
CREATE UNIQUE INDEX "alert_log_once_idx" ON "alert_log" USING btree ("user_id","kind","local_date");--> statement-breakpoint
CREATE UNIQUE INDEX "push_devices_endpoint_idx" ON "push_devices" USING btree ("endpoint");--> statement-breakpoint
CREATE INDEX "push_devices_user_idx" ON "push_devices" USING btree ("user_id");