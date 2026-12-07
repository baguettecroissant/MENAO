import { REVIEW_CRITERIA, type ValueForMoney } from "@menao/core";
import { Hammer } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ExampleLock } from "@/components/pro/examples";
import { ReviewReplyForm } from "@/components/pro/review-reply-form";
import { ReportReview } from "@/components/review/review-list";
import { Stars } from "@/components/review/stars";
import { Alert } from "@/components/ui";
import { initialsOf, toneOf } from "@/components/pro/initials";
import { fr } from "@/i18n/fr";

const t = fr.pro.followUp;
const r = fr.review;

export type ChantierReview = {
  id: string;
  score: number;
  quality: number;
  delays: number;
  communication: number;
  /** Propreté du chantier (ADR 0091) : absente des avis plus anciens. */
  cleanliness: number | null;
  value_for_money: ValueForMoney;
  comment: string;
  status: "publie" | "masque";
  moderation_reason: string | null;
  reply: string | null;
};

/**
 * Avis du client sur le chantier, côté artisan (F-28) : notes, commentaire, réponse publique
 * (une seule fois) et signalement à l'équipe MENAO. Sur la page du chantier comme dans
 * « Mes avis » (titre, sous-titre et identifiant propres à chaque avis).
 * Lot 103 (F-247, ADR 0445) : carte avec les initiales du client, le chantier en vignette, les
 * critères en barres et, tant qu'il n'a pas de réponse, un liseré rouge et le champ ouvert.
 */
export function ReviewSection({
  review,
  chantierId,
  heading,
  meta,
  chantier,
  example = false,
  canReply = true,
}: {
  review: ChantierReview;
  chantierId: string;
  heading: string;
  /** Ligne sous le titre (date, « Sans réponse »). */
  meta?: ReactNode;
  /** Chantier noté, en vignette (« Mes avis ») : titre, lien et photo. */
  chantier?: { title: string; href?: string; photo?: string | null };
  /** Exemple (ADR 0184) : réponse et signalement inactifs. */
  example?: boolean;
  /** Réponse et signalement : le patron seulement (vitrine, ADR 0241). */
  canReply?: boolean;
}) {
  const headingId = `avis-${review.id}`;
  const waiting = canReply && review.status === "publie" && !review.reply;
  const tone = toneOf(heading);
  return (
    <section
      aria-labelledby={headingId}
      className="relative flex flex-col gap-3.5 overflow-hidden rounded-[1.375rem] border border-border bg-surface p-[1.125rem] shadow-card"
    >
      {waiting && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-danger" />}
      <div className="flex items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-[2.625rem] shrink-0 items-center justify-center rounded-full text-[0.9375rem] font-bold"
          style={{ color: tone.fg, backgroundColor: tone.bg }}
        >
          {initialsOf(heading)}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h2 id={headingId} className="font-sans text-[0.9375rem] font-semibold">
            {heading}
          </h2>
          {meta}
        </div>
        <p className="flex shrink-0 flex-col items-end gap-0.5">
          <Stars score={review.score} />
          <b className="text-sm tabular-nums">{r.percent(review.score)}</b>
        </p>
      </div>
      {chantier && (
        <ChantierLine title={chantier.title} href={chantier.href} photo={chantier.photo ?? null} />
      )}
      {review.status === "masque" && review.moderation_reason && (
        <Alert tone="info">{t.reviewHidden(review.moderation_reason)}</Alert>
      )}
      <p className="text-[0.9375rem] leading-relaxed whitespace-pre-line">« {review.comment} »</p>
      <dl className="grid grid-cols-2 gap-x-3 gap-y-2.5 sm:grid-cols-4">
        {REVIEW_CRITERIA.map((criterion) => {
          const value = review[criterion];
          return (
            value !== null && (
              <div key={criterion} className="flex flex-col gap-1">
                <div className="flex justify-between gap-2 text-[0.78rem]">
                  <dt className="truncate text-muted-foreground">
                    {fr.pro.reviews.short[criterion] ?? r.criteria[criterion]}
                  </dt>
                  <dd className="font-bold tabular-nums">{r.percent(value)}</dd>
                </div>
                <span aria-hidden="true" className="block h-1 rounded-pill bg-background">
                  <span
                    className="block h-full rounded-pill bg-success"
                    style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
                  />
                </span>
              </div>
            )
          );
        })}
      </dl>
      <p className="text-[0.8125rem] text-muted-foreground">
        {fr.pro.reviews.valueForMoney(r.values[review.value_for_money])}
      </p>
      {review.reply ? (
        <div className="flex flex-col gap-0.5 rounded-2xl bg-background px-3.5 py-3">
          <p className="text-[0.8125rem] font-semibold">{t.yourReply}</p>
          <p className="text-sm whitespace-pre-line">{review.reply}</p>
        </div>
      ) : (
        waiting && (
          <ExampleLock locked={example} note>
            <ReviewReplyForm
              reviewId={review.id}
              chantierId={chantierId}
              firstName={heading.split(/\s+/)[0] ?? heading}
            />
          </ExampleLock>
        )
      )}
      {canReply && review.status === "publie" && (
        <ExampleLock locked={example}>
          <ReportReview reviewId={review.id} />
        </ExampleLock>
      )}
    </section>
  );
}

function ChantierLine({
  title,
  href,
  photo,
}: {
  title: string;
  href?: string;
  photo: string | null;
}) {
  const body = (
    <>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire, sans optimisation payante (règle 13)
        <img src={photo} alt="" className="size-10 shrink-0 rounded-[0.625rem] object-cover" />
      ) : (
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-[0.625rem] bg-primary-soft text-primary-strong"
        >
          <Hammer className="size-[1.125rem]" />
        </span>
      )}
      <span className="min-w-0 text-[0.8125rem]">
        <span className="text-muted-foreground">{fr.pro.reviews.received}</span> ·{" "}
        <b className="font-semibold">{title}</b>
      </span>
    </>
  );
  const className = "flex items-center gap-2.5 rounded-[0.875rem] bg-background p-2";
  return href ? (
    <Link
      href={href as Route}
      className={`${className} hover:bg-primary-softer focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none`}
    >
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}
