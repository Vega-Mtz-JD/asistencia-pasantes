"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Role } from "@/lib/roles";
import { createAccount, resetPassword, setAccountActive, updateAccount } from "@/server/accounts";
import { run } from "@/server/action";
import { UserError } from "@/server/errors";
import { requireUser } from "@/server/guard";
import { saveIntern, setAssignments } from "@/server/organization";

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

export async function updateAccountAction(userId: string, data: FormData) {
  const admin = await requireUser("admin");
  const result = await run(() =>
    updateAccount(admin.id, userId, {
      name: String(data.get("name") ?? ""),
      email: String(data.get("email") ?? ""),
      // En la cuenta propia el formulario no ofrece el rol.
      role: (data.get("role") ?? (userId === admin.id ? admin.role : "")) as Role,
    }),
  );
  revalidatePath("/admin/cuentas", "layout");
  return result;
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

const scheduleJson = z.string().transform((text, context) => {
  try {
    return JSON.parse(text) as unknown;
  } catch {
    context.addIssue("JSON inválido");
    return z.NEVER;
  }
}).pipe(z.array(z.object({ weekday: z.number(), startTime: z.string(), endTime: z.string() })).max(50));

export async function saveInternAction(userId: string, data: FormData) {
  const admin = await requireUser("admin");
  const result = await run(async () => {
    const schedule = scheduleJson.safeParse(data.get("schedule"));
    if (!schedule.success) throw new UserError("Revisa los días y las horas del horario.");
    const tolerance = String(data.get("toleranceMinutes") ?? "").trim();
    await saveIntern(admin.id, {
      userId,
      areaId: String(data.get("areaId") ?? ""),
      career: String(data.get("career") ?? ""),
      startDate: String(data.get("startDate") ?? ""),
      endDate: String(data.get("endDate") ?? "") || undefined,
      toleranceMinutes: tolerance ? Number(tolerance) : NaN,
      schedule: schedule.data,
    });
  });
  revalidatePath("/admin/cuentas", "layout");
  return result;
}

export async function setAssignmentsAction(assigneeId: string, data: FormData) {
  const admin = await requireUser("admin");
  const result = await run(() =>
    setAssignments(admin.id, assigneeId, {
      internIds: data.getAll("internId").map(String), areaIds: data.getAll("areaId").map(String),
    }),
  );
  revalidatePath("/admin/cuentas", "layout");
  return result;
}
