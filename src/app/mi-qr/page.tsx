import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/server/guard";
import { QrView } from "./qr-view";

export const metadata: Metadata = { title: "Mi QR" };

export default async function MyQrPage() {
  const user = await requireUser("intern");
  return (
    <AppShell user={user} title="Mi QR">
      <QrView name={user.name} />
    </AppShell>
  );
}
