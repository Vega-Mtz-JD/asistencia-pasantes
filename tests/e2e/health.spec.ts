import { expect, test } from "@playwright/test";

test("la ruta de salud responde sin sesión", async ({ request }) => {
  const response = await request.get("/api/salud", { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ ok: true });
});
