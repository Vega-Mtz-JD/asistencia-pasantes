import { expect, test } from "vitest";
import { alertsOf, describeAlert, type AlertDay } from "@/lib/alert";

const schedule = { toleranceMinutes: 15, blocks: [{ startTime: "08:00", endTime: "12:00" }] };
const day = (number: number, patch: Partial<AlertDay> = {}): AlertDay => ({
  date: `2027-01-${String(number).padStart(2, "0")}`, status: "pending", holiday: null, schedule,
  segments: [{ start: "08:00", end: "12:00", minutes: 240 }], far: false, sharedWith: [], ...patch,
});
const late = { segments: [{ start: "08:20", end: "12:00", minutes: 220 }] };
const texts = (days: AlertDay[], today = "2027-01-09") => alertsOf(days, today).map(describeAlert);

test("cada aviso con su texto, primero el que más importa", () => {
  expect(texts([
    day(4, { sharedWith: ["Luis"] }), day(5, late), day(6, { segments: [] }),
    day(7, { segments: [{ start: "08:00", end: null, minutes: null }] }), day(8, { far: true }),
  ], "2027-01-12")).toEqual([
    "Marcó con el mismo celular o computadora que Luis el lunes 4 de enero. Puede ser prestado.",
    "Tiene días por revisar desde el lunes 4 de enero.",
    "Sin registro el miércoles 6 de enero.",
    "Sin salida marcada el jueves 7 de enero.",
    "Marcó lejos de la oficina el viernes 8 de enero.",
    "Llegó después de su horario el martes 5 de enero.",
  ]);
});

test("varios días del mismo tipo son un solo aviso", () => {
  expect(texts([day(4, late), day(5, late), day(6, late)])).toEqual(["Llegó después de su horario 3 días."]);
  expect(texts([day(4, { sharedWith: ["Luis", "otro pasante"] }), day(5, { sharedWith: ["Luis"] })]))
    .toEqual(["Marcó con el mismo celular o computadora que Luis (2 días) y otro pasante (1 día). Puede ser prestado."]);
  expect(texts([day(4, { sharedWith: ["Luis", "Beto"] }), day(5, { sharedWith: ["Luis", "Beto"] })]))
    .toEqual(["Marcó con el mismo celular o computadora que Luis y Beto 2 días. Puede ser prestado."]);
});

test("un día que no se lo esperaba no avisa que falta el registro", () => {
  expect(texts([day(4, { segments: [], schedule: null, status: "answered" })])).toEqual([]);
});

test("avisa de la demora pasados 7 días, no antes", () => {
  expect(texts([day(4)], "2027-01-11")).toEqual([]);
  expect(texts([day(4)], "2027-01-12")).toEqual(["Tiene días por revisar desde el lunes 4 de enero."]);
});

test.each(["accepted", "absent", "justified"] as const)("un día cerrado (%s) no avisa nada", (status) => {
  expect(texts([day(4, { ...late, status, far: true, sharedWith: ["Luis"] })], "2027-03-01")).toEqual([]);
});
