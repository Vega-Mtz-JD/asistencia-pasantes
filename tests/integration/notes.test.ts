import { beforeEach, expect, test } from "vitest";
import { db } from "@/db";
import { auditLogs, notes } from "@/db/schema";
import { getNotes, saveNote } from "@/server/notes";
import { makeUser, resetDb } from "./helpers";

beforeEach(resetDb);

test("guarda, cambia y borra una nota por día, también en el futuro", async () => {
  const ana = (await makeUser("intern")).id;
  await saveNote(ana, "2027-01-05", " Llevar el informe\r\nmensual ");
  await saveNote(ana, "2099-12-31", "Fin");
  expect(await getNotes(ana, "2027-01")).toEqual({ "2027-01-05": "Llevar el informe\nmensual" });
  await saveNote(ana, "2027-01-05", "Reunión a las 10");
  expect(await getNotes(ana, "2027-01")).toEqual({ "2027-01-05": "Reunión a las 10" });
  await saveNote(ana, "2027-01-05", "  ");
  await saveNote(ana, "2027-01-05", "");
  expect(await getNotes(ana, "2027-01")).toEqual({});
  expect(await db.$count(notes)).toBe(1);
});

test("cada quien ve solo las suyas, y la auditoría no las copia", async () => {
  const [ana, eva] = [(await makeUser("intern")).id, (await makeUser("supervisor")).id];
  await saveNote(ana, "2027-01-05", "Secreto de Ana");
  await saveNote(eva, "2027-01-05", "De Eva");
  expect(await getNotes(ana, "2027-01")).toEqual({ "2027-01-05": "Secreto de Ana" });
  expect(await getNotes(eva, "2027-01")).toEqual({ "2027-01-05": "De Eva" });
  expect(JSON.stringify(await db.select().from(auditLogs))).not.toContain("Secreto");
});

test("rechaza textos largos y fechas que no existen", async () => {
  const ana = (await makeUser("intern")).id;
  await expect(saveNote(ana, "2027-01-05", "x".repeat(501))).rejects.toThrow("Usa como máximo 500 caracteres.");
  for (const date of ["2027-02-30", "basura"])
    await expect(saveNote(ana, date, "x")).rejects.toThrow("Recarga la página e intenta de nuevo.");
  await saveNote(ana, "2027-01-05", "x".repeat(500));
});
