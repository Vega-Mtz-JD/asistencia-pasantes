import { expect, test } from "vitest";
import { validateSchedule } from "@/lib/schedule";

const b = (weekday: number, startTime: string, endTime: string) => ({ weekday, startTime, endTime });

test("acepta varios tramos en un día, aunque se toquen", () => {
  expect(validateSchedule([b(1, "08:00", "12:00"), b(1, "14:00", "18:00")])).toBeNull();
  expect(validateSchedule([b(1, "08:00", "12:00"), b(1, "12:00", "14:00")])).toBeNull();
  expect(validateSchedule([b(1, "08:00", "12:00"), b(2, "08:00", "12:00")])).toBeNull();
});

test("rechaza una salida anterior o igual a la entrada", () => {
  const message = "La salida debe ser después de la entrada.";
  expect(validateSchedule([b(1, "12:00", "08:00")])).toBe(message);
  expect(validateSchedule([b(1, "08:00", "08:00")])).toBe(message);
});

test("rechaza tramos que se cruzan, en cualquier orden", () => {
  const message = "Hay dos horarios que se cruzan el lunes.";
  expect(validateSchedule([b(1, "08:00", "12:00"), b(1, "11:00", "15:00")])).toBe(message);
  expect(validateSchedule([b(1, "11:00", "15:00"), b(1, "08:00", "12:00")])).toBe(message);
});

test("rechaza un horario vacío o con datos mal escritos", () => {
  expect(validateSchedule([])).toBe("Agrega al menos un día.");
  for (const block of [b(8, "08:00", "12:00"), b(1, "8:00", "12:00"), b(1, "08:00", "25:00"), b(1, "", "")])
    expect(validateSchedule([block])).toBe("Revisa los días y las horas del horario.");
});
