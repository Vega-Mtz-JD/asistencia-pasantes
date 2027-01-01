CREATE TYPE "public"."review_status" AS ENUM('pending', 'observed', 'answered', 'accepted', 'absent', 'justified');--> statement-breakpoint
ALTER TABLE "interns" ADD COLUMN "synced_through" date;--> statement-breakpoint
ALTER TABLE "workdays" ADD COLUMN "status" "review_status" DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE "workdays" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "workdays" ADD COLUMN "schedule" jsonb;