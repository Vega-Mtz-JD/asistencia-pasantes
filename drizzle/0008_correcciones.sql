CREATE TYPE "public"."correction_status" AS ENUM('pending', 'accepted', 'rejected');--> statement-breakpoint
CREATE TABLE "corrections" (
	"id" text PRIMARY KEY NOT NULL,
	"workday_id" text NOT NULL,
	"proposed" jsonb NOT NULL,
	"reason" text NOT NULL,
	"status" "correction_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone NOT NULL,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"comment" text
);
--> statement-breakpoint
ALTER TABLE "marks" ALTER COLUMN "device_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "marks" ADD COLUMN "correction_id" text;--> statement-breakpoint
ALTER TABLE "marks" ADD COLUMN "voided_by" text;--> statement-breakpoint
ALTER TABLE "corrections" ADD CONSTRAINT "corrections_workday_id_workdays_id_fk" FOREIGN KEY ("workday_id") REFERENCES "public"."workdays"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "corrections" ADD CONSTRAINT "corrections_decided_by_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "correction_workday" ON "corrections" USING btree ("workday_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "correction_one_pending" ON "corrections" USING btree ("workday_id") WHERE "corrections"."status" = 'pending';--> statement-breakpoint
ALTER TABLE "marks" ADD CONSTRAINT "marks_correction_id_corrections_id_fk" FOREIGN KEY ("correction_id") REFERENCES "public"."corrections"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "marks" ADD CONSTRAINT "marks_voided_by_corrections_id_fk" FOREIGN KEY ("voided_by") REFERENCES "public"."corrections"("id") ON DELETE no action ON UPDATE no action;