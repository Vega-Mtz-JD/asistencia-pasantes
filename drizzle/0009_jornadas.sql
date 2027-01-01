ALTER TABLE "workdays" ADD COLUMN "half_days" smallint;--> statement-breakpoint
ALTER TABLE "workdays" ADD CONSTRAINT "workday_half_days" CHECK ("workdays"."half_days" between 1 and 3);