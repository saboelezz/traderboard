CREATE TABLE "coin_months" (
	"pair" text NOT NULL,
	"month" bigint NOT NULL,
	"closes" double precision[] NOT NULL,
	CONSTRAINT "coin_months_pair_month_pk" PRIMARY KEY("pair","month")
);
