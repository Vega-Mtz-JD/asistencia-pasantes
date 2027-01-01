"use server";

import { revalidatePath } from "next/cache";
import { run } from "@/server/action";
import { requireUser } from "@/server/guard";
import { saveOffice } from "@/server/office";

export async function saveOfficeAction(data: FormData) {
  const admin = await requireUser("admin");
  const result = await run(() =>
    saveOffice(admin.id, {
      coordinates: String(data.get("coordinates") ?? ""),
      radiusMeters: Number(data.get("radiusMeters") || NaN),
      networks: String(data.get("networks") ?? "").split("\n"),
    }),
  );
  revalidatePath("/admin/oficina");
  return result;
}
