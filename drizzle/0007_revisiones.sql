CREATE TYPE "public"."review_decision" AS ENUM('accept', 'observe', 'absent', 'justify', 'reopen');--> statement-breakpoint
CREATE TYPE "public"."review_reason" AS ENUM('late', 'absent', 'left-early', 'other');--> statement-breakpoint
CREATE TABLE "reviews" (
	"id" text PRIMARY KEY NOT NULL,
	"workday_id" text NOT NULL,
	"supervisor_id" text NOT NULL,
	"decision" "review_decision" NOT NULL,
	"reason" "review_reason",
	"comment" text,
	"created_at" timestamp with time zone NOT NULL,
	"response" text,
	"responded_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_workday_id_workdays_id_fk" FOREIGN KEY ("workday_id") REFERENCES "public"."workdays"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_supervisor_id_user_id_fk" FOREIGN KEY ("supervisor_id") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "review_workday" ON "reviews" USING btree ("workday_id","created_at");