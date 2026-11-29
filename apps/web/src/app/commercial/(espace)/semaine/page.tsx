import { parseWeeklyTips } from "@menao/core";
import { ArrowLeft, Sparkles } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { z } from "zod";
import { TipsFeedback } from "@/components/commercial/coach/tips-feedback";
import { EmptyState } from "@/components/empty-state";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { getCommercialSpace } from "@/lib/commercial/space";
import { formatDayMonth } from "@/lib/format";

const t = fr.commercialCoach.week;

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

const reviewSchema = z.object({
  week_start: z.string(),
  tips: z.unknown(),
  stats: z.record(z.string(), z.number()).catch({}),
  feedback: z.string().nullable(),
});

/** AAAA-MM-JJ décalé de n jours. */
const shift = (date: string, days: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/**
 * Bilan du lundi (F-198, lot 87, ADR 0398) : la semaine passée en chiffres et, s'il a dicté des
 * comptes rendus, 3 conseils tirés d'eux, chacun avec sa source.
 */
export default async function CommercialWeekPage() {
  const space = await getCommercialSpace("/commercial/semaine");
  const { data } = space.active
    ? await space.supabase.rpc("commercial_week_review")
    : { data: null };
  const parsed = reviewSchema.safeParse(data);
  const review = parsed.success ? parsed.data : null;
  const tips = review ? parseWeeklyTips(review.tips) : [];
  const from = review ? shift(review.week_start, -7) : null;

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href={"/commercial/journee" as Route}
          className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight sm:text-[2rem]">
          {t.title}
        </h1>
        {!space.active ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : !review || !from ? (
          <EmptyState illustration="documents">{t.none}</EmptyState>
        ) : (
          <>
            <section className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-card">
              <h2 className="text-[1.0625rem]">
                {t.range(formatDayMonth(from), formatDayMonth(shift(review.week_start, -1)))}
              </h2>
              <dl className="grid grid-cols-3 gap-2">
                {(["visites", "inscrits", "valides"] as const).map((key) => (
                  <div key={key} className="flex flex-col gap-0.5 rounded-input bg-background p-3">
                    <dd className="text-[1.375rem] font-bold tabular-nums">
                      {review.stats[key] ?? 0}
                    </dd>
                    <dt className="text-xs text-muted-foreground">{t.stats[key]}</dt>
                  </div>
                ))}
              </dl>
            </section>
            {tips.length === 0 ? (
              <p className="rounded-card bg-background px-4 py-3 text-sm text-label">{t.noTips}</p>
            ) : (
              <section className="flex flex-col rounded-card border border-border bg-surface p-4 shadow-card">
                <h2 className="flex items-center gap-2 pb-2 text-[1.0625rem]">
                  <Sparkles aria-hidden="true" className="size-4 text-primary-strong" />
                  {t.tipsTitle}
                </h2>
                <ol className="flex flex-col">
                  {tips.map((tip, i) => (
                    <li key={i} className="flex flex-col gap-1.5 border-t border-border py-3.5">
                      <b className="text-[0.9375rem]">
                        {i + 1}. {tip.title}
                      </b>
                      <p className="text-[0.84375rem] leading-relaxed text-label">{tip.text}</p>
                      <p className="text-xs text-muted-foreground italic">{tip.source}</p>
                    </li>
                  ))}
                </ol>
                <TipsFeedback given={review.feedback} />
              </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}
