import { expect, test } from "vitest";
import { z } from "zod";
import { newRequestId } from "@/lib/request-id";

test("crea identificadores válidos y distintos", () => {
  const ids = Array.from({ length: 500 }, newRequestId);
  for (const id of ids) expect(z.uuidv4().safeParse(id).success, id).toBe(true);
  expect(new Set(ids).size).toBe(500);
});
