ALTER TABLE "areas" DROP CONSTRAINT "areas_name_unique";--> statement-breakpoint
CREATE UNIQUE INDEX "area_name" ON "areas" USING btree (lower("name"));