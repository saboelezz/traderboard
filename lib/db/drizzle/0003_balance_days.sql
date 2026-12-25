CREATE TABLE "balance_days" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"exchange" text NOT NULL,
	"account" text NOT NULL,
	"day" text NOT NULL,
	"total" double precision NOT NULL,
	"coins" jsonb NOT NULL,
	"unpriced" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"read_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX "balance_days_user_account_day_idx" ON "balance_days" USING btree ("user_id","exchange","account","day");