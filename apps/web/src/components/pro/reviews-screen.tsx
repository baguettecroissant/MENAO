import { reviewFigures, reviewMatches, type ValueForMoney } from "@menao/core";
import { BadgeCheck, HelpCircle, MessageSquare } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { formatProfileDay } from "@/components/artisan-profile/profile-view";
import { EmptyState } from "@/components/empty-state";
import { Ring } from "@/components/pro/live/live-kit";
import { ReviewSection } from "@/components/pro/review-section";
import { StatusBadge, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";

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
 * trois chiffres en cartes, filtres en pastilles, avis en cartes (chantier en vignette, critères
 * en barres, champ de réponse ouvert tant qu'il n'y a pas de réponse), puis à droite la note des
 * clients critère par critère et le fonctionnement des avis.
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
        <section aria-label={t.figuresLabel} className="grid gap-3.5 sm:grid-cols-3">
          <FigureCard
            visual={
              <Ring share={(global ?? 0) / 100} color="var(--color-success)" size={46} stroke={5} />
            }
            label={t.global}
            value={global === null ? "—" : fr.review.percent(global)}
            hint={score ? t.globalHint : t.globalEmpty}
          />
          <FigureCard
            visual={
              <Tile
                icon={<BadgeCheck />}
                fg="var(--color-success)"
                bg="var(--color-success-soft)"
              />
            }
            label={t.count}
            value={String(published)}
            hint={t.countHint}
          />
          <FigureCard
            visual={
              <Tile
                icon={<MessageSquare />}
                fg={toAnswer > 0 ? "var(--color-danger)" : "var(--color-label)"}
                bg={toAnswer > 0 ? "var(--color-danger-soft)" : "var(--color-background)"}
              />
            }
            label={t.unanswered}
            value={String(toAnswer)}
            hint={t.unansweredHint(toAnswer)}
            danger={toAnswer > 0}
          />
        </section>
        <div className="grid grid-cols-1 gap-[1.125rem] lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)] lg:items-start">
          <section aria-labelledby="liste-avis" className="flex min-w-0 flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <h2 id="liste-avis" className="text-xl">
                {t.title}
              </h2>
              <TextLink href={`${base}/profil` as Route} className="text-sm">
                {t.seePublic}
              </TextLink>
            </div>
            {reviews.length > 0 && (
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
                      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.78rem] text-muted-foreground">
                        <span>
                          {t.publishedOn(publishedFormat.format(new Date(review.created_at)))}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {fr.search.profile.receivedOn(formatProfileDay(review.experience_on))}
                        </span>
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
            <section
              aria-labelledby="note-clients"
              className="flex flex-col gap-3 rounded-card border border-border bg-surface p-[1.125rem] shadow-card"
            >
              <h2 id="note-clients" className="font-sans text-[0.9375rem] font-semibold">
                {t.scoreTitle}
              </h2>
              {score ? (
                <dl className="flex flex-col gap-2.5">
                  {(
                    [
                      [fr.review.criteria.quality, score.quality],
                      [fr.review.criteria.delays, score.delays],
                      [fr.review.criteria.communication, score.communication],
                      [fr.review.valueTitle, score.value_for_money],
                    ] as const
                  ).map(([label, value]) => (
                    <div key={label} className="flex flex-col gap-1">
                      <div className="flex justify-between gap-3 text-[0.8125rem]">
                        <dt className="text-muted-foreground">{label}</dt>
                        <dd className="font-bold tabular-nums">
                          {fr.review.percent(Math.round(value))}
                        </dd>
                      </div>
                      <span aria-hidden="true" className="block h-1 rounded-pill bg-background">
                        <span
                          className="block h-full rounded-pill bg-success"
                          style={{ width: `${Math.max(0, Math.min(100, value))}%` }}
                        />
                      </span>
                    </div>
                  ))}
                </dl>
              ) : (
                <p className="text-sm text-muted-foreground">{t.scoreEmpty}</p>
              )}
              {reviews.length > 0 && (
                <p
                  className={`rounded-input px-3 py-2 text-xs font-medium ${
                    toAnswer > 0 ? "bg-danger-soft text-danger" : "bg-success-soft text-success"
                  }`}
                >
                  {t.toAnswer(toAnswer)}
                </p>
              )}
              <section
                aria-labelledby="fonctionnement-avis"
                className="flex gap-2.5 rounded-[0.875rem] bg-background p-3 text-[0.8125rem] text-label"
              >
                <HelpCircle
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-primary-strong"
                />
                <div className="flex flex-col gap-1.5">
                  <h3 id="fonctionnement-avis" className="font-sans font-semibold text-foreground">
                    {t.howTitle}
                  </h3>
                  <ul className="flex flex-col gap-1.5">
                    {t.how.map((line) => (
                      <li key={line}>{line}</li>
                    ))}
                  </ul>
                </div>
              </section>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}

const card = "rounded-card border border-border bg-surface shadow-card";

function FigureCard({
  visual,
  label,
  value,
  hint,
  danger = false,
}: {
  visual: ReactNode;
  label: string;
  value: string;
  hint: string;
  danger?: boolean;
}) {
  return (
    <div className={`${card} flex items-center gap-3.5 px-[1.125rem] py-4`}>
      {visual}
      <dl className="flex min-w-0 flex-col gap-0.5">
        <dt className="text-[0.8125rem] font-semibold text-label">{label}</dt>
        <dd
          className={`font-display text-[1.75rem] leading-none font-extrabold tabular-nums ${danger ? "text-danger" : ""}`}
        >
          {value}
        </dd>
        <dd className="text-[0.78rem] text-muted-foreground">{hint}</dd>
      </dl>
    </div>
  );
}

function Tile({ icon, fg, bg }: { icon: ReactNode; fg: string; bg: string }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-[2.875rem] shrink-0 items-center justify-center rounded-[0.9rem] [&>svg]:size-[1.375rem]"
      style={{ color: fg, backgroundColor: bg }}
    >
      {icon}
    </span>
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
      href={href as Route}
      aria-current={active ? "page" : undefined}
      className={`inline-flex h-9 items-center gap-1.5 rounded-pill px-3.5 text-sm font-semibold whitespace-nowrap focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
        active
          ? "bg-foreground text-surface"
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
