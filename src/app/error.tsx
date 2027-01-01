"use client";

import { MessagePage } from "@/components/message-page";
import { Button } from "@/components/ui/button";
import { laPazHour } from "@/lib/time";

export default function ErrorPage() {
  return (
    <MessagePage title="No pudimos mostrar esta página" hour={laPazHour(new Date())}>
      <p data-on-photo="" className="text-lg">Revisa tu internet y vuelve a intentarlo. Si sigue fallando, avisa al administrador.</p>
      <Button variant="sun" className="h-12 w-fit px-6 text-base" onClick={() => window.location.reload()}>Recargar</Button>
    </MessagePage>
  );
}
