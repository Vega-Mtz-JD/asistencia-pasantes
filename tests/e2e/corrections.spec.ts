import { expect, test, type Page } from "@playwright/test";
import { assignments } from "@/db/schema";
import { addDays, formatDay, laPazDate } from "@/lib/time";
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
const button = (page: Page, name: string) => main(page).getByRole("button", { name, exact: true });

/** Ana: 5 completo, 6 sin salida, 7 sin registro. */
async function setup() {
  const ana = await seedIntern("Ana");
  const eva = await seedAccount("supervisor", "Eva");
  await onlySeededDays(ana.userId);
  await seedDay(ana.userId, date(5), ["08:25", "12:00"]);
  await seedDay(ana.userId, date(6), ["08:00"]);
  await seedDay(ana.userId, date(7), []);
  await db.insert(assignments).values({ assigneeId: eva.userId, internId: ana.userId });
  const day = async (number: number) => (await getReview(eva.userId, ana.userId))!.days.find((d) => d.date === date(number))!;
  const observe = async (number: number) =>
    decide(eva.userId, ana.userId, [await day(number)], { decision: "observe", reason: "late", comment: "¿Hubo algo?" });
  return { ana, eva, day, observe };
}

test("el inicio avisa de una pregunta y el pasante responde", async ({ page }) => {
  const { ana, day, observe } = await setup();
  await observe(5);
  await observe(6);
  await enter(page, ana);
  await expect(button(page, "Llegué")).toBeInViewport();
  const question = (number: number) =>
    main(page).getByRole("link", { name: `Tu supervisor te pide corregir el ${formatDay(date(number))}` });
  await expectNoSidewaysScroll(page);
  await question(5).click();
  await expect(main(page)).toContainText("Eva: Llegó tarde. ¿Hubo algo?");
  await expectNoSidewaysScroll(page);
  await button(page, "Es correcto").click();
  await expect(main(page).getByRole("status")).toHaveText("Respuesta enviada.");
  await expect(main(page).getByText("Respondido")).toBeVisible();
  expect(await day(5)).toMatchObject({ status: "answered", lastReview: { response: null } });

  await page.goto("/inicio");
  await expect(question(5)).toHaveCount(0);
  await question(6).click();
  await button(page, "Responder").click();
  await expect(main(page).getByRole("alert")).toHaveText("Escribe tu respuesta.");
  await main(page).getByLabel("O explica qué pasó").fill("Se acabó la batería");
  await button(page, "Responder").click();
  await expect(main(page).getByText("Respuesta: Se acabó la batería")).toBeVisible();
});

test("agrega una salida olvidada y el supervisor la acepta", async ({ page }) => {
  const { ana, eva, day } = await setup();
  await enter(page, ana);
  await page.goto(`/asistencia?mes=${pastMonth}`);
  await main(page).getByRole("link", { name: formatDay(date(6)) }).click();
  await expect(page).toHaveURL(`/asistencia/${date(6)}`);
  await button(page, "Corregir este día").click();
  await main(page).getByLabel("Salida 1").fill("12:10");
  await expectNoSidewaysScroll(page);
  await button(page, "Enviar a mi supervisor").click();
  await expect(main(page).getByRole("alert")).toHaveText("Escribe el motivo.");

  // Sin internet no se pierde lo escrito.
  await main(page).getByLabel("Motivo").fill("Olvidé marcar la salida");
  await page.route("**/asistencia/**", (route) => route.request().method() === "POST" ? route.abort() : route.continue());
  await button(page, "Enviar a mi supervisor").click();
  await expect(main(page).getByRole("alert")).toContainText("No pudimos confirmar si se guardó.");
  await expect(main(page).getByLabel("Salida 1")).toHaveValue("12:10");
  await expect(main(page).getByLabel("Motivo")).toHaveValue("Olvidé marcar la salida");
  await page.unroute("**/asistencia/**");
  await button(page, "Enviar a mi supervisor").click();
  await expect(main(page).getByRole("status")).toHaveText("Enviado. Tu supervisor lo revisará.");
  await expect(main(page)).toContainText("Después: 08:00 a 12:10");
  await expect(button(page, "Corregir este día")).toHaveCount(0);
  await page.goto(`/asistencia?mes=${pastMonth}`);
  const row = main(page).getByRole("listitem").filter({ hasText: formatDay(date(6)) });
  await expect(row).toContainText("En revisión");

  await decide(eva.userId, ana.userId, [await day(6)], { decision: "accept" });
  await page.reload();
  await expect(row).toContainText("08:00 a 12:10");
  await expect(row).toContainText("Corregido");
});

test("agrega la mañana que faltaba, aunque la escriba al final", async ({ page }) => {
  const { ana } = await setup();
  await seedDay(ana.userId, date(9), ["14:00", "18:00"]);
  await enter(page, ana);
  await page.goto(`/asistencia/${date(9)}`);
  await button(page, "Corregir este día").click();
  await button(page, "Agregar tramo").click();
  await main(page).getByLabel("Llegada 2").fill("08:00");
  await main(page).getByLabel("Salida 2").fill("12:00");
  await main(page).getByLabel("Motivo").fill("No tenía celular");
  await button(page, "Enviar a mi supervisor").click();
  await expect(main(page)).toContainText("Después: 08:00 a 12:00, 14:00 a 18:00");
});

test("quita una marca equivocada, o agrega un día que falta", async ({ page }) => {
  const { ana } = await setup();
  await enter(page, ana);
  await page.goto(`/asistencia/${date(6)}`);
  await button(page, "Corregir este día").click();
  await button(page, "Quitar tramo 1").click();
  await main(page).getByLabel("Motivo").fill("Marqué por error");
  await button(page, "Enviar a mi supervisor").click();
  await expect(main(page)).toContainText("Después: sin registro");

  await page.goto("/asistencia");
  await main(page).getByLabel("¿Falta un día en que viniste?").fill(date(20));
  await button(page, "Abrir ese día").click();
  await expect(page).toHaveURL(`/asistencia/${date(20)}`);
  await expect(main(page).getByText("Sin registro")).toBeVisible();
  await button(page, "Llenar este día").click();
  await main(page).getByLabel("Llegada 1").fill("09:00");
  await main(page).getByLabel("Salida 1").fill("11:00");
  await button(page, "Agregar tramo").click();
  await main(page).getByLabel("Llegada 2").fill("10:00");
  await main(page).getByLabel("Qué hiciste ese día").fill("Apoyé en el inventario");
  await button(page, "Enviar a mi supervisor").click();
  await expect(main(page).getByRole("alert")).toHaveText("Cada tramo debe empezar después de que termina el anterior.");
  await button(page, "Quitar tramo 2").click();
  await button(page, "Enviar a mi supervisor").click();
  await expect(main(page)).toContainText("Horas: 09:00 a 11:00");
  await page.goto(`/asistencia?mes=${pastMonth}`);
  await expect(main(page).getByRole("listitem").filter({ hasText: formatDay(date(20)) })).toContainText("En revisión");
});

test("un día cerrado, el de hoy y las fechas imposibles", async ({ page }) => {
  const { ana, eva, day } = await setup();
  await decide(eva.userId, ana.userId, [await day(5)], { decision: "accept" });
  await enter(page, ana);
  await page.goto(`/asistencia/${date(5)}`);
  await expect(main(page).getByText("Aceptado")).toBeVisible();
  await expect(main(page).getByText("Este día ya está cerrado. Si hay un error, pide a tu supervisor que lo reabra.")).toBeVisible();
  await expect(button(page, "Corregir este día")).toHaveCount(0);
  const today = laPazDate(new Date());
  await page.goto(`/asistencia/${today}`);
  await expect(main(page).getByText("Podrás corregir este día desde mañana.")).toBeVisible();
  for (const wrong of ["basura", "2027-02-30", addDays(today, 1), "2024-12-30"]) {
    await page.goto(`/asistencia/${wrong}`);
    await expect(page.getByText("No encontramos esa página")).toBeVisible();
  }
});

test("llena un día, le piden corregir, lo envía de nuevo y se acepta", async ({ page, browser, baseURL }) => {
  const { ana, eva, day } = await setup();
  await seedDay(ana.userId, date(8), []);
  await enter(page, ana);
  await page.goto(`/asistencia/${date(7)}`);
  await button(page, "Llenar este día").click();
  await main(page).getByLabel("Llegada 1").fill("08:00");
  await main(page).getByLabel("Salida 1").fill("18:00");
  await expect(main(page).getByLabel("Motivo")).toHaveCount(0);
  await button(page, "Enviar a mi supervisor").click();
  await expect(main(page).getByRole("alert")).toHaveText("Escribe qué hiciste.");
  await main(page).getByLabel("Qué hiciste ese día").fill("Instalé impresoras");
  await button(page, "Enviar a mi supervisor").click();
  await expect(main(page).getByRole("status")).toHaveText("Enviado. Tu supervisor lo revisará.");
  await expect(main(page).getByRole("link", { name: `Siguiente día sin llenar: ${formatDay(date(8))}` })).toBeVisible();
  await expectNoSidewaysScroll(page);

  const other = await browser.newPage({ baseURL, viewport: { width: 375, height: 812 } });
  await enter(other, eva);
  await other.goto(`/revision/${ana.userId}`);
  const row = main(other).getByRole("listitem").filter({ hasText: "Instalé impresoras" });
  await expect(row).toContainText("Llenado después");
  await expect(row).toContainText("Sugerencia: día y medio");
  await button(other, `Pedir corrección, ${formatDay(date(7))}`).click();
  await button(other, "Enviar al pasante").click();
  await expect(main(other).getByRole("alert")).toHaveText("Escribe un comentario.");
  await main(other).getByLabel("Qué debe corregir").fill("Saliste a mediodía");
  await button(other, "Enviar al pasante").click();
  await expect(main(other).getByRole("status")).toHaveText("Corrección pedida.");

  await page.goto("/inicio");
  await main(page).getByRole("link", { name: `Tu supervisor te pide corregir el ${formatDay(date(7))}` }).click();
  await expect(main(page)).toContainText("Eva: Saliste a mediodía");
  await expect(main(page).getByText("Saliste a mediodía")).toHaveCount(1);
  // El formulario ya está abierto; responder con texto queda después de cancelar.
  await button(page, "Cancelar").click();
  await expect(button(page, "Es correcto")).toHaveCount(0);
  await expect(button(page, "Responder")).toBeVisible();
  await button(page, "Llenar este día").click();
  await expect(main(page).getByLabel("Qué hiciste ese día")).toHaveValue("Instalé impresoras");
  await expect(main(page).getByLabel("Llegada 1")).toHaveValue("08:00");
  await main(page).getByLabel("Salida 1").fill("12:00");
  await button(page, "Enviar a mi supervisor").click();
  await expect(main(page).getByRole("status")).toHaveText("Enviado. Tu supervisor lo revisará.");

  await other.reload();
  await button(other, `Aceptar, ${formatDay(date(7))}`).click();
  await expect(main(other).getByRole("status")).toHaveText("Aceptado.");
  await expect(row).toHaveCount(0);
  await other.close();
  await page.reload();
  await expect(main(page).getByText("Aceptado. Suma medio día")).toBeVisible();
  await expect(main(page)).toContainText("Instalé impresoras");
  expect(await day(7)).toBeUndefined();
});

test("vuelve a las horas marcadas y envía solo lo que hizo", async ({ page }) => {
  const { ana, eva, day } = await setup();
  const was = await day(6);
  await askCorrection(ana.userId, date(6), [{ start: "08:00", end: "15:00" }], "Olvidé la salida");
  await decide(eva.userId, ana.userId, [await day(6)], { decision: "observe", reason: "other", comment: "Las horas estaban bien" });
  await enter(page, ana);
  await page.goto(`/asistencia/${date(6)}?editar`);
  await expect(main(page).getByLabel("Qué hiciste ese día")).toHaveValue("Soporte");
  await main(page).getByLabel("Salida 1").fill(was.segments[0].end ?? "");
  await main(page).getByLabel("Motivo").fill("Solo falta lo que hice");
  await button(page, "Enviar a mi supervisor").click();
  await expect(main(page).getByRole("status")).toHaveText("Enviado. Tu supervisor lo revisará.");
});

test("solo el pasante abre sus días", async ({ page }) => {
  const { eva } = await setup();
  await enter(page, eva);
  await page.goto(`/asistencia/${date(5)}`);
  await expect(page).toHaveURL("/sin-permiso");
});

test("retira una corrección mal pedida y pide otra, también con teclado", async ({ page }) => {
  const { ana, day } = await setup();
  await enter(page, ana);
  await page.goto(`/asistencia/${date(6)}`);
  await button(page, "Corregir este día").press("Enter");
  await expect(main(page).getByLabel("Llegada 1")).toBeFocused();
  await button(page, "Agregar tramo").press("Enter");
  await expect(main(page).getByLabel("Llegada 2")).toBeFocused();
  await button(page, "Quitar tramo 2").press("Enter");
  await expect(main(page).getByRole("heading", { name: "Cómo debió quedar" })).toBeFocused();
  await button(page, "Cancelar").press("Enter");
  await expect(button(page, "Corregir este día")).toBeFocused();
  await button(page, "Corregir este día").press("Enter");
  await main(page).getByLabel("Salida 1").fill("21:10");
  await main(page).getByLabel("Motivo").fill("Olvidé la salida");
  await button(page, "Enviar a mi supervisor").press("Enter");
  await expect(main(page).getByRole("status")).toBeFocused();
  await button(page, "Retirar lo que envié").press("Enter");
  await expect(main(page).getByRole("status")).toHaveText("Retirado.");
  await expect(main(page).getByRole("status")).toBeFocused();
  await expect(main(page).getByText("Enviaste este día a tu supervisor")).toHaveCount(0);
  await expect(button(page, "Corregir este día")).toBeVisible();
  expect((await day(6)).correction).toMatchObject({ status: "withdrawn" });
});
