import Link from "next/link";
import { connection } from "next/server";
import { MessagePage } from "@/components/message-page";
import { buttonVariants } from "@/components/ui/button";
import { laPazHour } from "@/lib/time";

export default async function NotFound() {
  // Sin esto quedaría la hora en que se publicó el sistema.
  await connection();
  return (
    <MessagePage title="No encontramos esa página" hour={laPazHour(new Date())}>
      <p data-on-photo="" className="text-lg">Puede que la dirección esté mal escrita o que ya no exista.</p>
      <Link href="/inicio" className={buttonVariants({ variant: "sun", className: "h-12 w-fit px-6 text-base" })}>Volver al inicio</Link>
    </MessagePage>
  );
}
