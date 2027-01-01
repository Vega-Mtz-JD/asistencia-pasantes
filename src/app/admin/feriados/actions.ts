"use server";

import { revalidatePath } from "next/cache";
import { run } from "@/server/action";
import { requireUser } from "@/server/guard";
import { removeHoliday, saveHoliday } from "@/server/organization";

export async function saveHolidayAction(data: FormData) {
  const admin = await requireUser("admin");
  const result = await run(() =>
    saveHoliday(admin.id, {
      date: String(data.get("date") ?? ""), name: String(data.get("name") ?? ""),
    }),
  );
  revalidatePath("/admin/feriados");
  return result;
}

export async function removeHolidayAction(data: FormData) {
  const admin = await requireUser("admin");
  const result = await run(() => removeHoliday(admin.id, String(data.get("date") ?? "")));
  revalidatePath("/admin/feriados");
  return result;
}
