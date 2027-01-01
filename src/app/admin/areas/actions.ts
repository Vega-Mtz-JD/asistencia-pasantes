"use server";

import { revalidatePath } from "next/cache";
import { run } from "@/server/action";
import { requireUser } from "@/server/guard";
import { saveArea } from "@/server/organization";

export async function saveAreaAction(data: FormData) {
  const admin = await requireUser("admin");
  const id = data.get("id");
  const result = await run(() =>
    saveArea(admin.id, {
      id: id ? String(id) : undefined,
      name: String(data.get("name") ?? ""),
      floor: String(data.get("floor") ?? ""),
    }),
  );
  revalidatePath("/admin", "layout");
  return result;
}
