CREATE TABLE "office" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"latitude" double precision NOT NULL,
	"longitude" double precision NOT NULL,
	"radius_meters" integer NOT NULL,
	"networks" text[] NOT NULL,
	CONSTRAINT "office_single" CHECK ("office"."id" = 1)
);
