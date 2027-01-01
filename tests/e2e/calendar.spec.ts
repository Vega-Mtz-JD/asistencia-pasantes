import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { assignments, holidays, notes, workdays } from "@/db/schema";
import { addDays, formatDay, laPazDate, weekdayOf } from "@/lib/time";
import { db, enter, expectNoSidewaysScroll, onlySeededDays, pastMonth, resetDb, seedAccount, seedDay, seedIntern } from "./helpers";

test.beforeEach(async ({ page }) => {
  await resetDb();
  await page.setViewportSize({ width: 320, height: 800 });
});

const date = (day: number) => `${pastMonth}-${String(day).padStart(2, "0")}`;
const calendar = (page: Page) => page.getByRole("region", { name: "Mi calendario" });
const cell = (page: Page, day: number) => calendar(page).getByRole("button", { name: new RegExp(`^${formatDay(date(day))}`) });
const detail = (page: Page) => page.getByRole("region", { name: "Día elegido" });

/** Ana: 4 aceptado, 5 en revisión, 6 sin salida, 7 sin llenar, 8 no vino, 12 feriado. */
async function setup() {
  const ana = await seedIntern("Ana");
  await onlySeededDays(ana.userId);
  await seedDay(ana.userId, date(4), ["08:00", "12:00"], { description: "Ordené el archivo" });
  await seedDay(ana.userId, date(5), ["08:00", "12:00"]);
  await seedDay(ana.userId, date(6), ["08:00"]);
  await seedDay(ana.userId, date(7), []);
  await seedDay(ana.userId, date(8), []);
  await db.update(workdays).set({ status: "accepted", halfDays: 1 }).where(eq(workdays.date, date(4)));
  await db.update(workdays).set({ status: "absent" }).where(eq(workdays.date, date(8)));
  await db.insert(holidays).values({ date: date(12), name: "Aniversario" });
  return ana;
}

test("el mes se ve en colores, y cada día dice su estado a quien no los ve", async ({ page }) => {
  await enter(page, await setup());
  await page.goto(`/inicio?mes=${pastMonth}`);
  for (const [day, state] of [[4, "Aceptado"], [5, "En revisión"], [6, "Por corregir"], [7, "Sin llenar"], [8, "Sin asistencia"], [12, "Feriado"]] as const) {
    await expect(cell(page, day)).toHaveAccessibleName(`${formatDay(date(day))}, ${state}`);
    await expect(cell(page, day)).toHaveText(String(day));
  }
  await expect(calendar(page).getByRole("list", { name: "Qué significa cada color" }).getByRole("listitem")).toHaveCount(7);
  await expectNoSidewaysScroll(page);

  await cell(page, 4).focus();
  await page.keyboard.press("Enter");
  await expect(cell(page, 4)).toHaveAttribute("aria-pressed", "true");
  await expect(detail(page)).toContainText("Suma medio día.");
  await expect(detail(page)).toContainText("Ordené el archivo");
  await cell(page, 6).click();
  await expect(detail(page)).toContainText("Falta la hora de salida.");
  await cell(page, 12).click();
  await expect(detail(page)).toContainText("Feriado: Aniversario");

  const progress = page.getByRole("region", { name: "Mi avance" });
  await expect(progress.getByText("4 h", { exact: true }).first()).toBeVisible();
  await expect(progress).toContainText("y 4 h más en revisión");
  await expect(page.getByText("4 horas aceptadas", { exact: true })).toBeVisible();
});

test("cada semana muestra sus horas al lado", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await enter(page, await setup());
  await page.goto(`/inicio?mes=${pastMonth}`);
  const weeks = calendar(page).locator("[data-week]");
  const monday = (day: number) => weekdayOf(date(day)) === 1;
  const last = Number(addDays(`${laPazDate(new Date()).slice(0, 7)}-01`, -1).slice(8));
  const starts = Array.from({ length: last }, (_, i) => i + 1).filter((day) => day === 1 || monday(day));
  await expect(weeks).toHaveCount(starts.length);
  const week = (day: number) => weeks.nth(starts.findLastIndex((start) => start <= day));
  await expect(week(4)).toContainText("4 h");
  await expect(week(4)).toContainText(/4 horas aceptadas/);
  await expect(week(last)).not.toContainText("4 horas aceptadas");
});

test("Te falta lleva a cada día pendiente, y sin pendientes lo dice", async ({ page }) => {
  const ana = await setup();
  await enter(page, ana);
  await page.goto(`/inicio?mes=${pastMonth}`);
  const todo = page.getByRole("region", { name: "Te falta" });
  await expect(todo.getByRole("link")).toHaveCount(2);
  await todo.getByRole("link", { name: `Corregir el ${formatDay(date(6))}` }).click();
  await expect(page).toHaveURL(new RegExp(`/asistencia/${date(6)}`));
  await page.goBack();
  await todo.getByRole("link", { name: `Llenar el ${formatDay(date(7))}` }).click();
  await expect(page).toHaveURL(new RegExp(`/asistencia/${date(7)}`));
  await expect(page.getByLabel("Llegada 1")).toBeVisible();
  // En el mes en curso también se ve lo que quedó del anterior.
  await page.goto("/inicio");
  await expect(todo.getByRole("link", { name: `Llenar el ${formatDay(date(7))}` })).toBeVisible();
  await db.update(workdays).set({ status: "accepted", halfDays: 1 }).where(eq(workdays.internId, ana.userId));
  await page.goto(`/inicio?mes=${pastMonth}`);
  await expect(page.getByText("Estás al día")).toBeVisible();
  await expect(todo.getByRole("link")).toHaveCount(0);
});

for (const colorScheme of ["light", "dark"] as const)
  test(`los números se leen sobre su color (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await enter(page, await setup());
    await page.goto(`/inicio?mes=${pastMonth}`);
    await expect(cell(page, 4)).toBeVisible();
    const ratios = await calendar(page).getByRole("button", { name: /(Aceptado|En revisión|Por corregir|Sin llenar|Sin asistencia|Feriado)$/ })
      .evaluateAll((cells) => {
        const context = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!;
        // Pinta cada color sobre el anterior para tener en cuenta los transparentes.
        const luminance = (colors: string[]) => {
          for (const color of colors) {
            context.fillStyle = color;
            context.fillRect(0, 0, 1, 1);
          }
          const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].slice(0, 3)
            .map((value) => value / 255).map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        return cells.map((element) => {
          const behind: string[] = [];
          for (let at: Element | null = element; at; at = at.parentElement) behind.unshift(getComputedStyle(at).backgroundColor);
          const [light, dark] = [luminance(behind), luminance([...behind, getComputedStyle(element).color])].sort((a, b) => b - a);
          return (light + 0.05) / (dark + 0.05);
        });
      });
    expect(ratios).toHaveLength(6);
    for (const ratio of ratios) expect(ratio).toBeGreaterThanOrEqual(4.5);
  });

test("desde un día sin llenar se completa, y volver atrás conserva el día elegido", async ({ page }) => {
  await enter(page, await setup());
  await page.goto(`/inicio?mes=${pastMonth}`);
  await cell(page, 7).click();
  await detail(page).getByRole("link", { name: "Llenar este día" }).click();
  await expect(page).toHaveURL(new RegExp(`/asistencia/${date(7)}`));
  await expect(page.getByLabel("Llegada 1")).toBeVisible();
  await page.goBack();
  await expect(cell(page, 7)).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("main").getByRole("link", { name: "Mes siguiente" }).click();
  await expect(page).toHaveURL(new RegExp(`/inicio\\?mes=${laPazDate(new Date()).slice(0, 7)}$`));
  await expect(calendar(page).getByRole("button", { name: /hoy/ })).toHaveAttribute("aria-current", "date");
});

test("la nota es personal: se guarda, se marca en el día y se borra", async ({ page, browser, baseURL }) => {
  const ana = await setup();
  await enter(page, ana);
  await page.goto(`/inicio?mes=${pastMonth}&dia=${date(5)}`);
  await detail(page).getByRole("button", { name: "Agregar nota" }).click();
  await detail(page).getByLabel("Mi nota").fill("Pedir el certificado");
  await detail(page).getByRole("button", { name: "Guardar nota" }).click();
  await expect(detail(page).getByRole("status")).toHaveText("Nota guardada.");
  await expect(detail(page)).toContainText("Mi nota: Pedir el certificado");
  await expect(cell(page, 5)).toHaveAccessibleName(/con nota$/);
  await page.goto(`/asistencia?mes=${pastMonth}`);
  await expect(page.getByRole("main")).toContainText("Mi nota: Pedir el certificado");

  const eva = await seedAccount("supervisor", "Eva");
  await db.insert(assignments).values({ assigneeId: eva.userId, internId: ana.userId });
  const other = await browser.newPage({ baseURL });
  await enter(other, eva);
  await other.goto(`/revision/${ana.userId}?mes=${pastMonth}`);
  await expect(other.getByRole("main").getByRole("listitem").first()).toBeVisible();
  expect(await other.content()).not.toContain("certificado");
  await other.close();

  await page.goto(`/inicio?mes=${pastMonth}&dia=${date(5)}`);
  await detail(page).getByRole("button", { name: "Editar nota" }).click();
  await detail(page).getByLabel("Mi nota").fill("");
  await detail(page).getByRole("button", { name: "Guardar nota" }).click();
  await expect(detail(page).getByRole("status")).toHaveText("Nota borrada.");
  expect(await db.$count(notes)).toBe(0);
});
