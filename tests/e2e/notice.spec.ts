import { expect, test, type Page } from "@playwright/test";
import { eq } from "drizzle-orm";
import { marks, user } from "@/db/schema";
import { db, enter, expectNoSidewaysScroll, resetDb, seedAccount, seedIntern } from "./helpers";

test.beforeEach(async ({ page }) => {
  await resetDb();
  await page.setViewportSize({ width: 375, height: 812 });
});

const main = (page: Page) => page.getByRole("main");
const notice = (page: Page) => main(page).getByRole("region", { name: "Qué se guarda y quién lo ve" });

/** Como una cuenta que ya existía antes del aviso. */
async function newcomer(name: string) {
  const account = await seedIntern(name);
  await db.update(user).set({ noticeSeenAt: null }).where(eq(user.id, account.userId));
  return account;
}

test("el aviso sale una vez y no impide marcar", async ({ page }) => {
  await enter(page, await newcomer("Ana"));
  await expect(notice(page)).toBeVisible();
  await expect(main(page).getByRole("button", { name: "Llegué" })).toBeInViewport({ ratio: 1 });
  await expectNoSidewaysScroll(page);
  await main(page).getByRole("button", { name: "Llegué" }).click();
  await expect(main(page).getByText(/Llegada registrada a las/)).toBeVisible();
  expect(await db.$count(marks)).toBe(1);
  await page.reload();
  await notice(page).getByRole("button", { name: "Entendido" }).click();
  await expect(notice(page)).toHaveCount(0);
  await expect(main(page).getByRole("heading", { name: "Hola, Ana" })).toBeFocused();
  await page.reload();
  await expect(main(page).getByRole("button", { name: "Me voy" })).toBeVisible();
  await expect(notice(page)).toHaveCount(0);
});

test("leer todo no lo da por leído; después sigue a mano en el inicio", async ({ page }) => {
  await enter(page, await newcomer("Ana"));
  await notice(page).getByRole("link", { name: "Leer todo" }).click();
  await expect(page).toHaveURL("/que-se-guarda");
  await expect(main(page)).toContainText("No se guarda el punto exacto");
  await expectNoSidewaysScroll(page);
  await main(page).getByRole("link", { name: "Volver" }).click();
  await expect(page).toHaveURL("/inicio");
  await notice(page).getByRole("button", { name: "Entendido" }).click();
  await expect(main(page).getByRole("link", { name: "Qué se guarda y quién lo ve" })).toBeVisible();
});

test("sin sesión se puede leer desde el ingreso", async ({ page }) => {
  await page.goto("/ingresar");
  await page.getByRole("link", { name: "Qué se guarda y quién lo ve" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Qué se guarda y quién lo ve");
  await main(page).getByRole("link", { name: "Volver" }).click();
  await expect(page).toHaveURL("/ingresar");
});

test("otros roles no lo ven en su inicio", async ({ page }) => {
  const eva = await seedAccount("supervisor", "Eva");
  await db.update(user).set({ noticeSeenAt: null }).where(eq(user.id, eva.userId));
  await enter(page, eva);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hola, Eva");
  await expect(notice(page)).toHaveCount(0);
});
