ALTER TABLE "settings" ADD COLUMN "plan" jsonb;--> statement-breakpoint
ALTER TABLE "alert_settings" ADD COLUMN "plan_drift" boolean DEFAULT false NOT NULL;