import type { Metadata } from "next";
import { AppShell } from "@/components/app-shell";
import { ReviewPanel } from "@/components/review-panel";
import { laPazTime } from "@/lib/time";
import { KIND_LABELS } from "@/lib/workday";
import { requireUser } from "@/server/guard";
import { readReviewed, readScan } from "@/server/qr";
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
  // La revisión no depende de que el escaneo siga vigente, sino de la asignación.
  const reviewedId = user.role === "supervisor" ? await readReviewed() : null;
  const review = reviewedId && (await getReview(user.id, reviewedId));

  return (
    <AppShell user={user} title="Verificar asistencia">
      <div className="grid gap-12">
        {scanned ? (
          <VerifyCard
            key={internId}
            internId={internId!}
            name={scanned.name}
            areaName={scanned.areaName}
            last={scanned.last && `${KIND_LABELS[scanned.last.kind]} a las ${laPazTime(scanned.last.at)}`}
            verifiedAt={scanned.verifiedAt && laPazTime(scanned.verifiedAt)}
          />
        ) : (
          <div className="grid gap-4">
            {review && <h2 className="text-3xl font-semibold text-balance">{review.name}</h2>}
            <p className="max-w-prose text-lg">
              {internId ? "Esa cuenta no está activa o le faltan datos. Avisa al administrador."
                : vencido ? "El QR ya venció. Pide al pasante que lo muestre de nuevo."
                : review ? "Pasó mucho tiempo. Escanea el QR de nuevo para verificar."
                : HOW_TO_SCAN}
            </p>
          </div>
        )}
        {reviewedId && !review && scanned && (
          <p className="text-muted-foreground">No está asignado a ti: solo puedes verificarlo.</p>
        )}
        {review && <ReviewPanel key={`revision-${reviewedId}`} internId={reviewedId!} {...review} />}
      </div>
    </AppShell>
  );
}
