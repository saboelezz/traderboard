CREATE TABLE "access" (
	"user_id" text PRIMARY KEY NOT NULL,
	"asked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"let_in_at" timestamp with time zone,
	"invited_by" text,
	"code" text,
	"invites_left" integer DEFAULT 3 NOT NULL,
	"language" text DEFAULT 'en' NOT NULL,
	CONSTRAINT "access_code_unique" UNIQUE("code")
);
--> statement-breakpoint
-- Whoever used the site before invitations stays in.
INSERT INTO "access" ("user_id", "let_in_at")
SELECT "user_id", now() FROM "settings" WHERE "user_id" LIKE 'user\_%'
UNION SELECT "user_id", now() FROM "trades" WHERE "user_id" LIKE 'user\_%'
UNION SELECT "user_id", now() FROM "exchange_links" WHERE "user_id" LIKE 'user\_%'
UNION SELECT "user_id", now() FROM "feedback" WHERE "user_id" LIKE 'user\_%';
