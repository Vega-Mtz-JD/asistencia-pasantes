"use server";

import { refresh } from "next/cache";
import { run } from "@/server/action";
import { setDescription } from "@/server/attendance";
import { requireUser } from "@/server/guard";
import { seenNotice } from "@/server/notice";

export async function setDescriptionAction(data: FormData) {
  const intern = await requireUser("intern");
  return run(() => setDescription(intern.id, String(data.get("description") ?? ""), String(data.get("date") ?? "")));
}

export async function seenNoticeAction() {
  const intern = await requireUser("intern");
  const result = await run(() => seenNotice(intern.id));
  refresh();
  return result;
}
