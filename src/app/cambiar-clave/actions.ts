"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { changeOwnPassword } from "@/server/accounts";
import { run } from "@/server/action";
import { getSessionUser } from "@/server/guard";
import { landing } from "@/server/qr";

export async function changePassword(data: FormData) {
  const user = await getSessionUser();
  if (!user?.active) redirect("/ingresar");
  const requestHeaders = await headers();
  const result = await run(() =>
    changeOwnPassword(user.id, requestHeaders, {
      current: String(data.get("current") ?? ""),
      next: String(data.get("next") ?? ""),
      repeat: String(data.get("repeat") ?? ""),
    }),
  );
  if (result.ok) redirect(await landing());
  return result;
}
