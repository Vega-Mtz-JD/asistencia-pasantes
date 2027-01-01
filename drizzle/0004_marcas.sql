CREATE TYPE "public"."location_result" AS ENUM('office', 'far', 'imprecise', 'none');--> statement-breakpoint
CREATE TYPE "public"."mark_kind" AS ENUM('in', 'out');--> statement-breakpoint
CREATE TABLE "marks" (
	"id" text PRIMARY KEY NOT NULL,
	"workday_id" text NOT NULL,
	"kind" "mark_kind" NOT NULL,
	"marked_at" timestamp with time zone NOT NULL,
	"location" "location_result",
	"distance_meters" integer,
	"accuracy_meters" integer,
	"office_network" boolean,
	"device_id" text NOT NULL,
	"request_id" text NOT NULL,
	CONSTRAINT "marks_request_id_unique" UNIQUE("request_id")
);
--> statement-breakpoint
CREATE TABLE "workdays" (
	"id" text PRIMARY KEY NOT NULL,
	"intern_id" text NOT NULL,
	"date" date NOT NULL,
	"description" text
);
--> statement-breakpoint
ALTER TABLE "marks" ADD CONSTRAINT "marks_workday_id_workdays_id_fk" FOREIGN KEY ("workday_id") REFERENCES "public"."workdays"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workdays" ADD CONSTRAINT "workdays_intern_id_interns_user_id_fk" FOREIGN KEY ("intern_id") REFERENCES "public"."interns"("user_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "mark_workday" ON "marks" USING btree ("workday_id","marked_at");--> statement-breakpoint
CREATE UNIQUE INDEX "workday_intern_date" ON "workdays" USING btree ("intern_id","date");