import { reviewFigures, reviewMatches, type ValueForMoney } from "@menao/core";
import { HelpCircle, Star } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatProfileDay } from "@/components/artisan-profile/format";
import { EmptyState } from "@/components/empty-state";
import { Fold, FoldGroup, FoldLine } from "@/components/pro/fold";
import { MeterRow } from "@/components/pro/live/figure-card";
import { ReviewSection } from "@/components/pro/review-section";
import { StatusBadge, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.reviews;
const publishedFormat = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "long",
  timeZone: "Europe/Paris",
});

export type ArtisanReviewRow = {
  id: string;
  chantier_id: string;
  author_name: string;
  score: number;
  quality: number;
  delays: number;
  communication: number;
  cleanliness: number | null;
  value_for_money: string;
  comment: string;
  experience_on: string;
  status: "publie" | "masque";
  moderation_reason: string | null;
  reply: string | null;
  created_at: string;
};
export type ArtisanScore = {
  review_count: number;
  quality: number;
  delays: number;
  communication: number;
  value_for_money: number;
  global_score: number;
};

/**
 * Écran « Mes avis » (F-28), lot 103 (F-247, ADR 0445 ; avant : refonte « Nette », ADR 0250) :
 * filtres en pastilles, avis en cartes (chantier en vignette, critères en barres, champ de réponse
 * ouvert tant qu'il n'y a pas de réponse). F-454 (ADR 0616) : la note et ce qui attend une réponse
 * en une phrase ; la note critère par critère et le fonctionnement des avis, une ligne chacun.
 */
export function ReviewsScreen({
  reviews,
  score,
  chantierTitles,
  chantierPhotos = {},
  base = "/pro",
  example = false,
  filter = "tous",
}: {
  /** Filtre de la liste (?filtre=sans-reponse, ?filtre=note-basse). */
  filter?: "tous" | "sans-reponse" | "note-basse";
  reviews: ArtisanReviewRow[];
  score: ArtisanScore | null;
  /** Titre de chaque chantier, par identifiant. */
  chantierTitles: Record<string, string>;
  /** Dernière photo de chaque chantier noté (URL signée), par identifiant. */
  chantierPhotos?: Record<string, string>;
  /** Début des liens (pages d'exemples, ADR 0184). */
  base?: string;
  /** Exemple : réponse et signalement inactifs. */
  example?: boolean;
}) {
  // Mêmes règles que l'application (@menao/core : reviewFigures, reviewMatches).
  const coreFilter =
    filter === "sans-reponse" ? "sans_reponse" : filter === "note-basse" ? "note_basse" : "tous";
  const figures = reviewFigures(reviews, score?.global_score ?? null);
  const { toAnswer, published } = figures;
  const shown = reviews.filter((r) => reviewMatches(r, coreFilter));
  const global = score ? Math.round(score.global_score) : null;

  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 pt-6 pb-10 sm:px-6">
        <div className="grid grid-cols-1 gap-[1.125rem] xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] xl:items-start">
          <section aria-labelledby="liste-avis" className="flex min-w-0 flex-col gap-3.5">
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
              <div className="flex min-w-0 flex-col gap-0.5">
                <h2 id="liste-avis" className="text-xl">
                  {t.title}
                </h2>
                {reviews.length > 0 && (
                  <p className="text-[0.9375rem] text-label">
                    {global !== null && `${t.summary(fr.review.percent(global), published)} `}
                    <span className={toAnswer > 0 ? "font-semibold text-danger" : ""}>
                      {t.toAnswer(toAnswer)}
                    </span>
                  </p>
                )}
              </div>
              <TextLink href={`${base}/profil` as AnyRoute} className="text-sm">
                {t.seePublic}
              </TextLink>
            </div>
            {(reviews.length > 1 || filter !== "tous") && (
              <nav aria-label={t.filtersLabel} className="flex flex-wrap gap-2">
                <FilterLink href={`${base}/avis`} active={filter === "tous"} count={reviews.length}>
                  {t.filterAll}
                </FilterLink>
                <FilterLink
                  href={`${base}/avis?filtre=sans-reponse`}
                  active={filter === "sans-reponse"}
                  count={toAnswer}
                  danger={toAnswer > 0}
                >
                  {t.filterUnanswered}
                </FilterLink>
                {(figures.counts.note_basse > 0 || filter === "note-basse") && (
                  <FilterLink
                    href={`${base}/avis?filtre=note-basse`}
                    active={filter === "note-basse"}
                    count={figures.counts.note_basse}
                  >
                    {t.filterLow}
                  </FilterLink>
                )}
              </nav>
            )}
            {reviews.length === 0 ? (
              <EmptyState illustration="avis">{t.empty}</EmptyState>
            ) : shown.length === 0 ? (
              <p className="rounded-card border border-dashed border-border px-5 py-8 text-center text-sm text-muted-foreground">
                {filter === "note-basse" ? t.noneLow : t.noneUnanswered}
              </p>
            ) : (
              shown.map((review) => {
                const title = chantierTitles[review.chantier_id];
                return (
                  <ReviewSection
                    key={review.id}
                    review={{
                      ...review,
                      value_for_money: review.value_for_money as ValueForMoney,
                    }}
                    chantierId={review.chantier_id}
                    heading={review.author_name}
                    example={example}
                    chantier={
                      title
                        ? {
                            title,
                            href: `${base}/chantiers/${review.chantier_id}`,
                            photo: chantierPhotos[review.chantier_id] ?? null,
                          }
                        : undefined
                    }
                    meta={
                      <p className="text-[0.8125rem] leading-snug text-muted-foreground">
                        {t.publishedOn(publishedFormat.format(new Date(review.created_at)))}
                        {" · "}
                        {fr.search.profile.receivedOn(formatProfileDay(review.experience_on))}{" "}
                        {review.status === "masque" ? (
                          <StatusBadge tone="neutral">{t.hidden}</StatusBadge>
                        ) : (
                          review.reply === null && (
                            <StatusBadge tone="danger">{t.noReply}</StatusBadge>
                          )
                        )}
                      </p>
                    }
                  />
                );
              })
            )}
          </section>

          <aside className="flex flex-col gap-4">
            <FoldGroup>
              {score ? (
                <Fold
                  icon={Star}
                  title={t.scoreTitle}
                  detail={t.scoreDetail}
                  trailing={
                    <b className="font-display text-xl tabular-nums">
                      {fr.review.percent(Math.round(score.global_score))}
                    </b>
                  }
                >
                  <dl className="flex flex-col gap-2.5">
                    {(
                      [
                        [fr.review.criteria.quality, score.quality],
                        [fr.review.criteria.delays, score.delays],
                        [fr.review.criteria.communication, score.communication],
                        [fr.review.valueTitle, score.value_for_money],
                      ] as const
                    ).map(([label, value]) => (
                      <MeterRow
                        key={label}
                        label={label}
                        value={fr.review.percent(Math.round(value))}
                        percent={value}
                      />
                    ))}
                  </dl>
                </Fold>
              ) : (
                <FoldLine icon={Star} title={t.scoreTitle} detail={t.scoreEmpty} />
              )}
              <Fold
                icon={HelpCircle}
                title={t.howTitle}
                detail={t.howDetail}
                open={reviews.length === 0}
              >
                <ul className="flex flex-col gap-2 text-[0.9375rem] text-label">
                  {t.how.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </Fold>
            </FoldGroup>
          </aside>
        </div>
      </div>
    </main>
  );
}

function FilterLink({
  href,
  active,
  count,
  danger = false,
  children,
}: {
  href: string;
  active: boolean;
  count: number;
  danger?: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      href={href as AnyRoute}
      aria-current={active ? "page" : undefined}
      className={`inline-flex h-9 items-center gap-1.5 rounded-pill px-3.5 text-sm font-semibold whitespace-nowrap focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
        active
          ? "bg-ink text-surface"
          : danger
            ? "bg-danger-soft text-danger"
            : "border border-border bg-surface hover:bg-background"
      }`}
    >
      {children}
      <span className="tabular-nums opacity-70">{count}</span>
    </Link>
  );
}
