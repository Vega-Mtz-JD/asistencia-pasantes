"use server";

import { run } from "@/server/action";
import { setDescription } from "@/server/attendance";
import { requireUser } from "@/server/guard";

export async function setDescriptionAction(data: FormData) {
  const intern = await requireUser("intern");
  return run(() => setDescription(intern.id, String(data.get("description") ?? ""), String(data.get("date") ?? "")));
}
