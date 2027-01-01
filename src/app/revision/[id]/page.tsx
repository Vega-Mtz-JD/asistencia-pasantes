import type { Metadata } from "next";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { MonthNav } from "@/components/month-nav";
import { ReviewPanel } from "@/components/review-panel";
import { currentMonth, readMonth } from "@/lib/month";
import { requireUser } from "@/server/guard";
import { getReview } from "@/server/review";

export const metadata: Metadata = { title: "Revisión" };

const link = "font-semibold text-primary underline underline-offset-4";

export default async function ReviewPage({ params, searchParams }: PageProps<"/revision/[id]">) {
  const user = await requireUser("supervisor");
  const { id } = await params;
  const { mes } = await searchParams;
  const month = mes === undefined ? undefined : readMonth(mes);
  const review = await getReview(user.id, id, month);
  // Igual si no existe. También llega aquí quien lo estaba revisando cuando se lo quitaron.
  if (!review)
    return (
      <AppShell user={user} title="Revisión">
        <p className="mb-4 text-lg">Este pasante no está asignado a ti.</p>
        <Link href="/revision" className={link}>Volver a la revisión</Link>
      </AppShell>
    );

  return (
    <AppShell user={user} title={review.name}>
      <div className="grid gap-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {month ? (
            <>
              <Link href={`/revision/${id}`} className={link}>Ver solo lo que falta revisar</Link>
              <MonthNav path={`/revision/${id}`} month={month} />
            </>
          ) : (
            <Link href={`/revision/${id}?mes=${currentMonth()}`} className={link}>Ver por mes</Link>
          )}
        </div>
        <ReviewPanel key={month} internId={id} month={month} {...review} />
      </div>
    </AppShell>
  );
}
