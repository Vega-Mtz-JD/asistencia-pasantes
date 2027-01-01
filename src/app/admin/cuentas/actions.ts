"use server";

import { revalidatePath } from "next/cache";
import type { Role } from "@/lib/roles";
import { createAccount, resetPassword, setAccountActive } from "@/server/accounts";
import { run } from "@/server/action";
import { requireUser } from "@/server/guard";

export async function createAccountAction(data: FormData) {
  const admin = await requireUser("admin");
  return run(async () => {
    const email = String(data.get("email") ?? "");
    const created = await createAccount(admin.id, {
      name: String(data.get("name") ?? ""),
      email,
      role: String(data.get("role") ?? "") as Role, // createAccount lo valida
    });
    return { ...created, email: email.trim().toLowerCase() };
  });
}

export async function setActiveAction(userId: string, active: boolean) {
  const admin = await requireUser("admin");
  const result = await run(() => setAccountActive(admin.id, userId, active));
  revalidatePath("/admin/cuentas", "layout");
  return result;
}

export async function resetPasswordAction(userId: string) {
  const admin = await requireUser("admin");
  return run(() => resetPassword(admin.id, userId));
}
