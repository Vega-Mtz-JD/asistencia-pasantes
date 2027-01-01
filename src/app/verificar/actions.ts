"use server";

import { revalidatePath } from "next/cache";
import { run } from "@/server/action";
import { UserError } from "@/server/errors";
import { requireUser } from "@/server/guard";
import { readScan } from "@/server/qr";
import { verify } from "@/server/verifications";

/** El pasante sale del escaneo firmado. `shownId` solo confirma que es el que está en pantalla. */
export async function verifyAction(shownId: string) {
  const user = await requireUser("staff", "supervisor");
  const result = await run(async () => {
    const internId = await readScan();
    if (!internId) throw new UserError("Pasó mucho tiempo. Escanea el QR de nuevo.");
    if (internId !== shownId)
      throw new UserError("Después escaneaste a otra persona. Escanea el QR de nuevo.");
    await verify(user.id, internId);
  });
  if (result.ok) revalidatePath("/verificar");
  return result;
}
