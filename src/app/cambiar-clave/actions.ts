"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { changeOwnPassword } from "@/server/accounts";
import { UserError } from "@/server/errors";
import { getSessionUser } from "@/server/guard";

export async function changePassword(
  _previous: string | null,
  data: FormData,
): Promise<string | null> {
  const user = await getSessionUser();
  if (!user?.active) redirect("/ingresar");
  try {
    await changeOwnPassword(user.id, await headers(), {
      current: String(data.get("current") ?? ""),
      next: String(data.get("next") ?? ""),
      repeat: String(data.get("repeat") ?? ""),
    });
  } catch (error) {
    if (error instanceof UserError) return error.message;
    throw error;
  }
  redirect("/inicio");
}
