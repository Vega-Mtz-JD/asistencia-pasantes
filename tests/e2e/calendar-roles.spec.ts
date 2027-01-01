import { expect, test } from "@playwright/test";
import { holidays, marks, verifications, workdays } from "@/db/schema";
import { formatDay, laPazDate } from "@/lib/time";
import type { Role } from "@/lib/roles";
import { db, enter, expectNoSidewaysScroll, pastMonth, resetDb, seedAccount, seedIntern } from "./helpers";

test.beforeEach(async ({ page }) => {
  await resetDb();
  await page.setViewportSize({ width: 320, height: 800 });
});

const holiday = `${pastMonth}-12`;

for (const role of ["staff", "supervisor", "viewer", "admin"] as Role[])
  test(`${role}: feriados y notas propias desde el menú`, async ({ page }) => {
    await db.insert(holidays).values({ date: holiday, name: "Aniversario" });
    await enter(page, await seedAccount(role, "Eva"));
    await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Calendario" }).click();
    await expect(page).toHaveURL("/calendario");
    const main = page.getByRole("main");
    await main.getByRole("link", { name: "Mes anterior" }).click();
    await main.getByRole("button", { name: `${formatDay(holiday)}, Feriado` }).click();
    await expect(main).toContainText("Feriado: Aniversario");
    await expect(main.getByRole("link", { name: "Cambiar feriados" })).toHaveCount(role === "admin" ? 1 : 0);
    await main.getByRole("button", { name: "Agregar nota" }).click();
    await main.getByLabel("Mi nota").fill("Cerrar temprano");
    await main.getByRole("button", { name: "Guardar nota" }).click();
    await expect(main.getByRole("status")).toHaveText("Nota guardada.");
    await expect(main.getByRole("button", { name: `${formatDay(holiday)}, Feriado, con nota` })).toBeVisible();
    await expectNoSidewaysScroll(page);
  });

test("el funcionario ve a quiénes verificó; el pasante usa el calendario de su inicio", async ({ page, browser, baseURL }) => {
  const ana = await seedIntern("Ana");
  const luis = await seedAccount("staff", "Luis");
  const [day] = await db.insert(workdays).values({ internId: ana.userId, date: laPazDate(new Date()) }).returning();
  const [mark] = await db.insert(marks)
    .values({ workdayId: day.id, kind: "in", markedAt: new Date(), requestId: crypto.randomUUID() }).returning();
  await enter(page, luis);
  await expect(page.getByText("Todavía no verificaste a nadie.")).toBeVisible();
  await db.insert(verifications).values({ markId: mark.id, verifierId: luis.userId, verifiedAt: new Date() });
  await page.reload();
  await expect(page.getByRole("main").getByRole("listitem")).toContainText(/Ana.*Llegada, verificada a las \d\d:\d\d/);
  await expectNoSidewaysScroll(page);
  const other = await browser.newPage({ baseURL });
  await enter(other, ana);
  await other.goto("/calendario");
  await expect(other).toHaveURL("/sin-permiso");
  await other.close();
});
