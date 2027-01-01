import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { ReviewPanel } from "@/components/review-panel";
import { laPazTime } from "@/lib/time";
import { KIND_LABELS } from "@/lib/workday";
import { requireUser } from "@/server/guard";
import { readScan } from "@/server/qr";
import { getReview } from "@/server/review";
import { getScanned } from "@/server/verifications";
import { HOW_TO_SCAN } from "./how-to-scan";
import { VerifyCard } from "./verify-card";

export const metadata: Metadata = { title: "Verificar" };

export default async function VerifyPage({ searchParams }: PageProps<"/verificar">) {
  const user = await requireUser("staff", "supervisor");
  const { vencido } = await searchParams;
  const internId = await readScan();
  const scanned = internId && (await getScanned(internId, user.id));

  const review = scanned && user.role === "supervisor" ? await getReview(user.id, internId) : null;

  return (
    <AppShell user={user} title="Verificar asistencia">
      {!internId ? (
        <p className="max-w-prose text-lg">
          {vencido ? "El QR ya venció. Pide al pasante que lo muestre de nuevo." : HOW_TO_SCAN}
        </p>
      ) : !scanned ? (
        <p className="max-w-prose text-lg">Esa cuenta no está activa o le faltan datos. Avisa al administrador.</p>
      ) : (
        <div className="grid gap-12">
          <VerifyCard
            key={internId}
            internId={internId}
            name={scanned.name}
            areaName={scanned.areaName}
            last={scanned.last && `${KIND_LABELS[scanned.last.kind]} a las ${laPazTime(scanned.last.at)}`}
            verifiedAt={scanned.verifiedAt && laPazTime(scanned.verifiedAt)}
          />
          {review && <ReviewPanel key={`revision-${internId}`} internId={internId} {...review} />}
        </div>
      )}
    </AppShell>
  );
}
