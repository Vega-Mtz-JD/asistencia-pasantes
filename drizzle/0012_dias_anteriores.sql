ALTER TABLE "interns" ADD COLUMN "tracked_from" date;--> statement-breakpoint
UPDATE "interns" SET "tracked_from" = least(
  (SELECT min("date") FROM "workdays" WHERE "workdays"."intern_id" = "interns"."user_id" AND "workdays"."schedule" IS NOT NULL),
  "synced_through" + 1
) WHERE "synced_through" IS NOT NULL;
