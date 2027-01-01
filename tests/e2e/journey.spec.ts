import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { assignments, interns, marks, user, verifications, workdays } from "@/db/schema";
import { addDays, formatDay, laPazDate } from "@/lib/time";
import { createQr } from "@/server/qr";
import { db, enter, resetDb, seedAccount, seedIntern } from "./helpers";

test.beforeEach(resetDb);

/** Como si lo de hoy hubiera ocurrido ayer: las marcas pasan a las 08:00 de ayer. */
async function nextDay(internId: string): Promise<string> {
  const yesterday = addDays(laPazDate(new Date()), -1);
  await db.update(workdays).set({ date: yesterday }).where(eq(workdays.internId, internId));
  await db.update(marks).set({ markedAt: new Date(`${yesterday}T08:00:00-04:00`) });
  await db.update(user).set({ createdAt: new Date(`${yesterday}T07:00:00-04:00`) }).where(eq(user.id, internId));
  await db.update(interns).set({ startDate: yesterday }).where(eq(interns.userId, internId));
  return yesterday;
}

test("de la marca a la aceptación", async ({ browser, baseURL }) => {
  test.slow(); // Recorre cuatro cuentas seguidas.
  const ana = await seedIntern("Ana");
  const eva = await seedAccount("supervisor", "Eva");
  await db.insert(assignments).values({ assigneeId: eva.userId, internId: ana.userId });
  const open = async (account: typeof ana): Promise<Page> => {
    const context = await browser.newContext({ baseURL, viewport: { width: 375, height: 812 } });
    const page = await context.newPage();
    await enter(page, account);
    return page;
  };
  const intern = await open(ana);
  const supervisor = await open(eva);
  const staff = await open(await seedAccount("staff", "Luis"));

  await intern.getByRole("button", { name: "Llegué" }).click();
  await expect(intern.getByRole("status")).toHaveText(/^Llegada registrada/);
  await staff.goto(createQr(ana.userId).url);
  await staff.getByRole("button", { name: "Verificar" }).click();
  await expect(staff.getByText(/^Verificado a las/)).toBeVisible();

  const day = formatDay(await nextDay(ana.userId));
  await supervisor.goto("/revision");
  await supervisor.getByRole("link", { name: /Ana/ }).click();
  await expect(supervisor.getByRole("listitem")).toContainText("verificó Luis");
  await supervisor.getByRole("button", { name: `Observar, ${day}` }).click();
  await supervisor.getByLabel("Motivo").selectOption("Otro");
  await supervisor.getByLabel("Comentario (opcional)").fill("¿A qué hora saliste?");
  await supervisor.getByRole("button", { name: "Enviar observación" }).click();
  await expect(supervisor.getByText("Observación enviada.")).toBeVisible();

  await intern.goto("/inicio");
  await intern.getByRole("link", { name: /Tu supervisor tiene una pregunta/ }).click();
  await intern.getByRole("button", { name: "Corregir las horas" }).click();
  await intern.getByLabel("Salida 1").fill("12:30");
  await intern.getByLabel("Motivo").fill("Olvidé marcar");
  await intern.getByRole("button", { name: "Pedir corrección" }).click();
  await expect(intern.getByText("Corrección pedida.")).toBeVisible();

  await supervisor.reload();
  await supervisor.getByRole("button", { name: `Aceptar corrección, ${day}` }).click();
  await expect(supervisor.getByText("Corrección aceptada.")).toBeVisible();
  await supervisor.getByRole("button", { name: `Aceptar, ${day}` }).click();
  await expect(supervisor.getByText(`Todo revisado hasta el ${day}.`)).toBeVisible();

  await intern.reload();
  await expect(intern.getByText("Aceptado")).toBeVisible();
  await expect(intern.getByText("08:00 a 12:30")).toBeVisible();
  await expect(intern.getByText("(4 h 30 min)")).toBeVisible();
  // Quien observa ve las mismas horas en el informe y puede descargarlo.
  const oto = await seedAccount("viewer", "Oto");
  await db.insert(assignments).values({ assigneeId: oto.userId, internId: ana.userId });
  const viewer = await open(oto);
  await viewer.getByRole("main").getByRole("link", { name: /^Informes/ }).click();
  await viewer.getByRole("main").getByRole("link", { name: "Ana" }).filter({ visible: true }).click();
  await expect(viewer.getByText("08:00 a 12:30")).toBeVisible();
  await expect(viewer.getByRole("definition").filter({ hasText: "4 h 30 min" })).toHaveCount(2);
  const download = viewer.waitForEvent("download");
  await viewer.getByRole("link", { name: "Descargar PDF" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.pdf$/);

  // La marca original, con su verificación, sigue siendo la misma.
  expect(await db.select().from(verifications)).toHaveLength(1);
  expect((await db.select().from(marks)).filter((mark) => mark.voidedBy)).toHaveLength(0);
});
