import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { assignments, user, workdays } from "@/db/schema";
import { formatDay } from "@/lib/time";
import { respond } from "@/server/corrections";
import { createQr } from "@/server/qr";
import { sign } from "@/server/signed";
import { decide, getReview } from "@/server/review";
import {
  askCorrection, db, enter, expectNoSidewaysScroll, onlySeededDays, pastMonth, resetDb, seedAccount, seedDay, seedIntern,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await resetDb();
  await page.setViewportSize({ width: 375, height: 812 });
});

const date = (day: number) => `${pastMonth}-${String(day).padStart(2, "0")}`;
const main = (page: Page) => page.getByRole("main");
const row = (page: Page, day: number) =>
  main(page).getByRole("listitem").filter({ has: page.getByRole("heading", { name: formatDay(date(day)) }) });
const button = (page: Page, name: string) => main(page).getByRole("button", { name, exact: true });

/** Ana: 4, 5 y 6 completos, 7 sin registro, 8 sin salida. */
async function setup() {
  const ana = await seedIntern("Ana");
  const eva = await seedAccount("supervisor", "Eva");
  await onlySeededDays(ana.userId);
  await seedDay(ana.userId, date(4), ["08:00", "12:00"], { description: "Ordené el archivo" });
  await seedDay(ana.userId, date(5), ["08:25", "12:00"]);
  await seedDay(ana.userId, date(6), ["08:00", "12:00"]);
  await seedDay(ana.userId, date(7), []);
  await seedDay(ana.userId, date(8), ["08:00"]);
  await db.insert(assignments).values({ assigneeId: eva.userId, internId: ana.userId });
  const days = async () => (await getReview(eva.userId, ana.userId))!.days;
  return { ana, eva, days };
}

test("acepta todo lo que está claro y deja a la vista lo que no", async ({ page }) => {
  const { eva } = await setup();
  await enter(page, eva);
  await page.getByRole("navigation", { name: "Principal" }).getByRole("link", { name: "Revisión" }).click();
  await expect(page).toHaveURL("/revision");
  const link = main(page).getByRole("link", { name: /Ana/ });
  await expect(link).toContainText("5 días por revisar");
  await link.click();
  await expect(row(page, 4)).toContainText("08:00 a 12:00");
  await expect(row(page, 4)).toContainText("Ordené el archivo");
  await expect(row(page, 7)).toContainText("Sin registro");
  await expect(row(page, 8)).toContainText("sin salida");
  await expectNoSidewaysScroll(page);
  await button(page, "Aceptar todo").click();
  await expect(main(page).getByText("Se aceptarán 3 días.")).toBeVisible();
  await button(page, "Sí, aceptar").click();
  await expect(main(page).getByRole("status")).toHaveText("3 días aceptados.");
  await expect(main(page).getByRole("heading", { level: 2 })).toBeFocused();
  await expect(main(page).getByRole("listitem")).toHaveCount(2);

  await button(page, `No vino, ${formatDay(date(7))}`).click();
  await expect(row(page, 7)).toHaveCount(0);
  await button(page, `Aceptar, ${formatDay(date(8))}`).click();
  await expect(main(page).getByText(`Todo revisado hasta el ${formatDay(date(8))}.`)).toBeVisible();
  const saved = await db.select().from(workdays);
  expect(saved.map((day) => day.status).sort()).toEqual(["absent", "accepted", "accepted", "accepted", "accepted"]);
});

test("confirma cuánto suma un día distinto y cambia uno normal; el pasante lo ve", async ({ page }) => {
  const { ana, eva } = await setup();
  await seedDay(ana.userId, date(9), ["08:00", "12:00", "14:00", "17:10"]);
  await enter(page, eva);
  await page.goto(`/revision/${ana.userId}`);
  const pick = (day: number, name: string) => row(page, day).getByRole("radio", { name });
  await expect(row(page, 9)).toContainText("Distinto a su horario. Sugerencia: día completo.");
  await expect(pick(9, "Día completo")).toBeChecked();
  await expect(row(page, 4)).toContainText("Suma medio día.");
  await expect(row(page, 4).getByRole("radio")).toHaveCount(0);
  await expect(row(page, 8)).toContainText("Falta la salida. Sugerencia: medio día.");
  await expectNoSidewaysScroll(page);

  await button(page, `Cambiar la jornada, ${formatDay(date(4))}`).click();
  await pick(4, "Día y medio").check();
  await button(page, "Aceptar todo").click();
  await expect(main(page).getByText("Se aceptarán 2 días.")).toBeVisible();
  await button(page, "Cancelar").click();
  await button(page, `Aceptar, ${formatDay(date(4))}`).click();
  await expect(row(page, 4)).toHaveCount(0);
  await button(page, `Aceptar, ${formatDay(date(9))}`).click();
  await expect(row(page, 9)).toHaveCount(0);
  const saved = await db.select().from(workdays);
  expect(saved.filter((day) => day.status === "accepted").map((day) => [day.date, day.halfDays]).sort())
    .toEqual([[date(4), 3], [date(9), 2]]);

  await page.context().clearCookies();
  await enter(page, ana);
  await page.goto(`/asistencia?mes=${pastMonth}`);
  await expect(main(page).getByRole("listitem").filter({ hasText: formatDay(date(9)) })).toContainText(/Aceptado.*Suma día completo/);
});

test("observa varios días con un motivo", async ({ page }) => {
  const { ana, eva } = await setup();
  await enter(page, eva);
  await page.goto(`/revision/${ana.userId}`);
  await main(page).getByRole("checkbox", { name: `Elegir ${formatDay(date(5))}` }).check();
  await main(page).getByRole("checkbox", { name: `Elegir ${formatDay(date(6))}` }).check();
  await expect(main(page).getByText("2 días elegidos")).toBeVisible();
  await expectNoSidewaysScroll(page);
  await button(page, "Pedir corrección").click();
  await button(page, "Enviar al pasante").click();
  await expect(main(page).getByRole("alert")).toHaveText("Elige un motivo.");
  await main(page).getByLabel("Motivo").selectOption("Llegó tarde");
  await main(page).getByLabel("Comentario (opcional)").fill("¿Qué pasó?");
  await button(page, "Enviar al pasante").click();
  await expect(main(page).getByRole("status")).toHaveText("Corrección pedida.");
  await expect(row(page, 5)).toContainText("Por corregir");
  await expect(row(page, 5)).toContainText("Llegó tarde");
  await expect(row(page, 6)).toContainText("¿Qué pasó?");
  await expect(main(page).getByText("elegidos")).toHaveCount(0);
});

test("lo que cambió mientras tanto no se acepta", async ({ page }) => {
  const { ana, eva } = await setup();
  await enter(page, eva);
  await page.goto(`/revision/${ana.userId}`);
  await expect(row(page, 5)).toBeVisible();
  await askCorrection(ana.userId, date(5), [{ start: "08:00", end: "12:00" }], "Marqué tarde");
  await button(page, "Aceptar todo").click();
  await button(page, "Sí, aceptar").click();
  await expect(main(page).getByRole("alert")).toHaveText("2 días aceptados. Un día cambió mientras lo revisabas: míralo de nuevo.");
  await expect(row(page, 5)).toContainText("Marqué tarde");
});

test("resuelve correcciones y muestra respuestas primero", async ({ page }) => {
  const { ana, eva, days } = await setup();
  const beto = await seedIntern("Aaron");
  await onlySeededDays(beto.userId);
  await seedDay(beto.userId, date(4), ["08:00", "12:00"]);
  await db.insert(assignments).values({ assigneeId: eva.userId, internId: beto.userId });
  const observed = (await days()).filter((day) => day.date === date(5));
  await decide(eva.userId, ana.userId, observed, { decision: "observe", reason: "late" });
  await respond(ana.userId, (await days()).find((day) => day.date === date(5))!, "Hubo paro");
  await askCorrection(ana.userId, date(8), [{ start: "08:00", end: "11:30" }], "Olvidé la salida");
  await askCorrection(ana.userId, date(7), [{ start: "08:00", end: "12:00" }], "No tenía celular");
  await enter(page, eva);
  await page.goto("/revision");
  await expect(main(page).getByRole("link")).toHaveText([/Ana.*3 con respuesta/, /Aaron.*1 día por revisar/]);
  await main(page).getByRole("link", { name: /Ana/ }).click();
  await expect(row(page, 5)).toContainText("Hubo paro");
  await expect(row(page, 8)).toContainText("Antes: 08:00 sin salida");
  await expect(row(page, 8)).toContainText("Después: 08:00 a 11:30");
  await expect(row(page, 8)).toContainText("Olvidé la salida");
  await button(page, `Aceptar, ${formatDay(date(8))}`).click();
  await expect(main(page).getByRole("status")).toHaveText("Aceptado.");
  await expect(row(page, 8)).toHaveCount(0);
  await button(page, `Pedir corrección, ${formatDay(date(7))}`).click();
  await main(page).getByLabel("Qué debe corregir").fill("Ese día no te vi");
  await button(page, "Enviar al pasante").click();
  await expect(main(page).getByRole("status")).toHaveText("Corrección pedida.");
  await expect(row(page, 7)).toContainText("Por corregir");
  await button(page, `Aceptar, ${formatDay(date(5))}`).click();
  await expect(row(page, 5)).toHaveCount(0);
});

test("aceptar que no hubo horas avisa que el día queda como no vino", async ({ page }) => {
  const { ana, eva } = await setup();
  await askCorrection(ana.userId, date(8), [], "Marqué por error");
  await enter(page, eva);
  await page.goto(`/revision/${ana.userId}`);
  await expect(row(page, 8)).toContainText("Al aceptar, el día queda como «No vino».");
  await button(page, `Aceptar, ${formatDay(date(8))}`).click();
  await expect(main(page).getByRole("status")).toHaveText("Guardado: no vino.");
});

test("ve un mes y reabre un día cerrado", async ({ page }) => {
  const { ana, eva, days } = await setup();
  await decide(eva.userId, ana.userId, (await days()).filter((day) => day.complete), { decision: "accept" });
  await enter(page, eva);
  await page.goto(`/revision/${ana.userId}`);
  await main(page).getByRole("link", { name: "Ver por mes" }).click();
  await main(page).getByRole("link", { name: "Mes anterior" }).click();
  await expect(main(page).getByRole("listitem")).toHaveCount(5);
  await expect(row(page, 4)).toContainText("Aceptado");
  await button(page, `Reabrir, ${formatDay(date(4))}`).click();
  await button(page, "Reabrir día").click();
  await expect(main(page).getByRole("alert")).toHaveText("Escribe un comentario.");
  await main(page).getByLabel("¿Por qué lo reabres?").fill("Era otro día");
  await button(page, "Reabrir día").click();
  await expect(row(page, 4)).toContainText("Por revisar");
  await expect(row(page, 4)).toContainText("Era otro día");
  const [four] = await db.select().from(workdays).where(eq(workdays.date, date(4)));
  expect(four.status).toBe("pending");
});

test("al escanear, el asignado trae su revisión y el ajeno solo verificar", async ({ page }) => {
  const { ana, eva } = await setup();
  const beto = await seedIntern("Beto");
  await enter(page, eva);
  await page.goto(createQr(beto.userId).url);
  await expect(main(page).getByText("Beto todavía no marcó hoy.")).toBeVisible();
  await expect(main(page).getByText("No está asignado a ti: solo puedes verificarlo.")).toBeVisible();
  await expect(button(page, "Aceptar todo")).toHaveCount(0);
  await page.goto(createQr(ana.userId).url);
  await button(page, "Aceptar todo").click();
  await button(page, "Sí, aceptar").click();
  await expect(main(page).getByText("3 días aceptados.")).toBeVisible();
  await page.goto(`/revision/${beto.userId}`);
  await expect(main(page).getByText("Este pasante no está asignado a ti.")).toBeVisible();
});

test("otros roles no revisan, y sin asignados se explica", async ({ page, browser, baseURL }) => {
  await enter(page, await seedAccount("staff", "Luis"));
  await page.goto("/revision");
  await expect(page).toHaveURL("/sin-permiso");
  const other = await browser.newPage({ baseURL });
  await enter(other, await seedAccount("supervisor", "Raul"));
  await other.goto("/revision");
  await expect(other.getByText("Todavía no tienes pasantes asignados. Pide al administrador que te los asigne.")).toBeVisible();
  await other.close();
});

test("si otra persona resolvió la corrección, el formulario abierto lo dice", async ({ page }) => {
  const { ana, eva, days } = await setup();
  await askCorrection(ana.userId, date(8), [{ start: "08:00", end: "11:30" }], "Olvidé la salida");
  await enter(page, eva);
  await page.goto(`/revision/${ana.userId}`);
  await button(page, `Pedir corrección, ${formatDay(date(8))}`).click();
  const eight = async () => (await days()).find((day) => day.date === date(8))!;
  await decide(eva.userId, ana.userId, [await eight()], { decision: "accept" });
  await main(page).getByLabel("Qué debe corregir").fill("Falta la salida");
  await button(page, "Enviar al pasante").click();
  await expect(row(page, 8)).toHaveCount(0);
  await expect(main(page).getByRole("alert")).toHaveText("Un día cambió mientras lo revisabas. Mira la lista de nuevo.");
});

test("la revisión abierta con el QR sigue después de 10 minutos", async ({ page, context, baseURL }) => {
  const { ana, eva } = await setup();
  await enter(page, eva);
  await page.goto(createQr(ana.userId).url);
  await button(page, "Aceptar todo").click();
  const old = sign("scan", ana.userId, new Date(Date.now() - 11 * 60_000));
  await context.addCookies([{ name: "escaneo", url: baseURL!, value: old }]);
  await button(page, "Sí, aceptar").click();
  await expect(main(page).getByText("3 días aceptados.")).toBeVisible();
  await expect(main(page).getByRole("listitem")).toHaveCount(2);
  await expect(main(page).getByText("Pasó mucho tiempo. Escanea el QR de nuevo para verificar.")).toBeVisible();
});

test("si le quitan al pasante mientras revisa, lo dice y deja volver", async ({ page }) => {
  const { ana, eva } = await setup();
  await enter(page, eva);
  await page.goto(`/revision/${ana.userId}`);
  await button(page, "Aceptar todo").click();
  await db.delete(assignments).where(eq(assignments.assigneeId, eva.userId));
  await button(page, "Sí, aceptar").click();
  await expect(main(page).getByText("Este pasante no está asignado a ti.")).toBeVisible();
  await expect(page.getByText("Ana")).toHaveCount(0);
  await main(page).getByRole("link", { name: "Volver a la revisión" }).click();
  await expect(page).toHaveURL("/revision");
});

test("con todos sus asignados inactivos no dice que le faltan asignaciones", async ({ page }) => {
  const { ana, eva, days } = await setup();
  await decide(eva.userId, ana.userId, (await days()).filter((day) => day.marks.length), { decision: "accept" });
  await decide(eva.userId, ana.userId, await days(), { decision: "absent" });
  await db.update(user).set({ active: false }).where(eq(user.id, ana.userId));
  await enter(page, eva);
  const text = "Tus pasantes asignados ya no tienen la cuenta activa. Sus días siguen en Informes.";
  await expect(main(page).getByText(text)).toBeVisible();
  await page.goto("/revision");
  await expect(main(page).getByText(text)).toBeVisible();
});

test("con teclado, el foco queda donde se estaba trabajando", async ({ page }) => {
  const { ana, eva } = await setup();
  await enter(page, eva);
  await page.goto(`/revision/${ana.userId}`);
  await button(page, "Aceptar todo").press("Enter");
  await expect(main(page).getByText("Se aceptarán 3 días.")).toBeFocused();
  await button(page, "Cancelar").press("Enter");
  await expect(main(page).getByRole("heading", { name: "Por revisar" })).toBeFocused();
  await button(page, `Pedir corrección, ${formatDay(date(7))}`).press("Enter");
  await expect(main(page).getByLabel("Motivo")).toBeFocused();
  await button(page, "Cancelar").press("Enter");
  await expect(main(page).getByText("1 día elegido")).toBeFocused();
  await button(page, "Quitar selección").press("Enter");
  await expect(main(page).getByRole("heading", { name: "Por revisar" })).toBeFocused();
  await askCorrection(ana.userId, date(8), [{ start: "08:00", end: "11:30" }], "Olvidé la salida");
  await page.reload();
  await button(page, `Pedir corrección, ${formatDay(date(8))}`).press("Enter");
  await expect(main(page).getByLabel("Qué debe corregir")).toBeFocused();
  await button(page, "Cancelar").press("Enter");
  await expect(main(page).getByText("1 día elegido")).toBeFocused();
});
