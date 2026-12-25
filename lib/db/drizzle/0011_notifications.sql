CREATE TABLE "notification_marks" (
	"user_id" text NOT NULL,
	"note" text NOT NULL,
	"read_at" timestamp with time zone DEFAULT now() NOT NULL,
	"hidden_at" timestamp with time zone,
	CONSTRAINT "notification_marks_user_id_note_pk" PRIMARY KEY("user_id","note")
);
--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "notifications_off" text[] DEFAULT '{}' NOT NULL;