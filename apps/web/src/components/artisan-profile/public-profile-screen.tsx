import { settingsHref } from "@/lib/artisan/settings-paths";
import {
  MENAO_SCORE_PARTS,
  MENAO_SCORE_POINTS,
  type AvailabilityStatus,
  type ProfileTip,
} from "@menao/core";
import {
  BadgeCheck,
  Camera,
  Check,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  Star,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { PublicReview } from "@/components/review/review-list";
import { ExampleLock } from "@/components/pro/examples";
import { Fold, FoldGroup, FoldLine, FoldRow } from "@/components/pro/fold";
import { MeterRow } from "@/components/pro/live/figure-card";
import { Ring } from "@/components/pro/live/live-kit";
import { ButtonLink, TextLink, buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDuration } from "@/lib/format";
import type { ArtisanProfile } from "@/lib/project/artisans";
import type { AnyRoute } from "@/lib/route";
import { frenchSpacing } from "@/lib/site/typography";
import { profileTrade, profileTradeCode } from "./format";
import { formatScorePoints } from "./menao-score";
import { ProfileShowcases } from "./profile-showcases";
import { ProfileHeader } from "./profile-view";

const t = fr.pro.publicProfile;
const b = t.board;
const p = fr.search.profile;
/** Présentation conseillée (conseil « presentation », `profileTips`). */
const PRESENTATION_MIN = 300;

/** Réglage où suivre chaque conseil (« Mon entreprise » ou « Ma fiche », F-332, ADR 0515). */
const TIP_HREF: Record<ProfileTip, string> = {
  assure_verifie: settingsHref("documents"),
  photo_profil: settingsHref("profil"),
  realisations: settingsHref("profil"),
  presentation: settingsHref("profil"),
  specialites: settingsHref("metiers"),
  certifications: settingsHref("metiers"),
};
const card = "rounded-card border border-border bg-surface shadow-card";

/**
 * Écran « Ma fiche publique » (F-10), lot 103 (F-247, ADR 0445 ; avant : refonte « Nette »,
 * ADR 0250) : la fiche en grand telle que la voit un particulier (le mur de l'artisan et ses
 * cadres, F-358, puis note, présentation, réalisations) avec des crayons pour la modifier là où on
 * la voit, et à côté la prochaine étape pour la compléter, les suivantes en lignes, puis la note,
 * le temps de réponse et le Score MENAO, une ligne chacun (F-454, ADR 0616).
 */
export function PublicProfileScreen({
  profile,
  avatar,
  photos,
  tips,
  structurallyVisible,
  availability,
  publicHref = null,
  example = false,
  strength,
}: {
  /** Fiche complétée, en % (`profileStrength`). */
  strength: number;
  profile: ArtisanProfile;
  avatar: string | null;
  photos: string[];
  /** Avis publiés (gardés pour l'appel ; l'aperçu n'en montre que la note). */
  reviews?: PublicReview[];
  tips: ProfileTip[];
  /** Validé, abonné, paiements actifs (hors pause et congés). */
  structurallyVisible: boolean;
  availability: AvailabilityStatus;
  /** Adresse de la fiche publique, quand elle est en ligne : « Voir ma fiche » (le partage est dans l'onglet Partager, ADR 0447). */
  publicHref?: string | null;
  /** Exemple (ADR 0184) : liens « Modifier » inactifs. */
  example?: boolean;
}) {
  const status = availability.kind;
  const visible = structurallyVisible && status !== "pause" && status !== "conges";
  const intro = !structurallyVisible
    ? t.previewHidden
    : status === "pause"
      ? t.previewPaused
      : status === "conges"
        ? t.previewConges
        : t.previewVisible;
  const allTips = Object.keys(TIP_HREF) as ProfileTip[];
  // Une étape à la fois (F-454) : la prochaine en grand, les suivantes en lignes.
  const [next, ...later] = allTips.filter((tip) => tips.includes(tip));
  const response = profile.response_minutes;
  const rating = profile.score ? Math.round(profile.score.global) : null;
  const menao = profile.menao_score;
  const presentation = profile.presentation?.trim() ?? "";
  const shortPresentation = presentation.length < PRESENTATION_MIN;

  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 pt-6 pb-10 sm:px-6">
        <div className="grid items-start gap-[1.125rem] xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
          <div className="flex min-w-0 flex-col gap-4">
            <section
              aria-labelledby="fiche-publique"
              className="flex flex-col overflow-hidden rounded-[1.625rem] border border-border bg-surface shadow-[0_30px_60px_-40px_rgb(17_23_40/0.55)]"
            >
              <div
                className={`flex flex-wrap items-start justify-between gap-3 border-b px-4 py-3 ${
                  visible ? "border-border bg-background" : "border-warning/25 bg-warning-soft"
                }`}
              >
                <div className="flex min-w-0 items-start gap-2">
                  {visible ? (
                    <Eye aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-label" />
                  ) : (
                    <EyeOff aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
                  )}
                  <div className="flex flex-col gap-0.5">
                    <h2 id="fiche-publique" className="font-sans text-sm font-semibold">
                      {t.title}
                    </h2>
                    <p className="text-[0.8125rem] text-label">{intro}</p>
                    {!structurallyVisible ? (
                      <TextLink href="/pro/entreprise" className="self-start text-sm">
                        {fr.pro.space.myCompany}
                      </TextLink>
                    ) : (
                      (status === "pause" || status === "conges") && (
                        <TextLink href="/pro/agenda/disponibilites" className="self-start text-sm">
                          {t.manageAvailability}
                        </TextLink>
                      )
                    )}
                  </div>
                </div>
                {visible && publicHref && (
                  <span className="flex flex-wrap gap-2">
                    <ButtonLink
                      href={publicHref as AnyRoute}
                      target="_blank"
                      size="sm"
                      className="gap-2"
                    >
                      <ExternalLink aria-hidden="true" className="size-4" />
                      {b.view}
                    </ButtonLink>
                  </span>
                )}
              </div>

              {/* Le haut de la fiche, tel qu'un particulier le voit (F-358) : le mur de l'artisan. */}
              <ProfileHeader
                profile={profile}
                avatar={avatar}
                photos={photos}
                name={profile.display_name}
                trade={profileTrade(profile)}
                tradeCode={profileTradeCode(profile)}
                titleAs="h2"
                top={
                  <ExampleLock locked={example}>
                    <EditChip href={settingsHref("profil")}>
                      {photos.length > 0 ? b.presentationEdit : b.bannerAdd}
                    </EditChip>
                  </ExampleLock>
                }
              />

              <div className="relative z-10 -mt-8 flex flex-col gap-4 rounded-t-[2rem] bg-surface px-5 pt-5 pb-5 sm:px-6 sm:pt-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  {profile.score && rating !== null && (
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.9375rem] text-label">
                      <span className="inline-flex text-primary" aria-hidden="true">
                        {[0, 1, 2, 3, 4].map((i) => (
                          <Star key={i} className="size-4 fill-current" />
                        ))}
                      </span>
                      <b className="text-foreground">{rating} %</b>
                      <span aria-hidden="true">·</span>
                      <span>{b.reviewsLine(profile.score.review_count)}</span>
                    </p>
                  )}
                  {/* Bouton des particuliers, montré à l'identique mais inactif dans l'aperçu. */}
                  <span
                    aria-hidden="true"
                    className={`${buttonClasses({ block: false })} pointer-events-none`}
                  >
                    {p.request}
                  </span>
                </div>

                <section
                  aria-label={p.about(profile.display_name)}
                  className={`relative flex flex-col gap-1.5 rounded-2xl px-3.5 py-3 text-[0.90625rem] leading-relaxed ${
                    shortPresentation
                      ? "border-[1.5px] border-dashed border-[#b45309] bg-[#fffbeb]"
                      : "bg-background"
                  }`}
                >
                  {presentation ? (
                    <p className="line-clamp-4 text-label">« {presentation} »</p>
                  ) : (
                    <p className="text-label">{b.presentationEmpty}</p>
                  )}
                  <span className="flex flex-wrap items-center justify-between gap-2">
                    {shortPresentation && presentation && (
                      <b className="text-[0.8125rem] text-[#b45309]">
                        {b.presentationShort(presentation.length)}
                      </b>
                    )}
                    <ExampleLock locked={example}>
                      <EditChip href={settingsHref("profil")} className="ml-auto">
                        {b.presentationEdit}
                      </EditChip>
                    </ExampleLock>
                  </span>
                </section>

                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-sans text-[0.9375rem] font-semibold">
                    {b.photos(photos.length)}
                  </h3>
                  <ExampleLock locked={example}>
                    <Link
                      href={settingsHref("profil")}
                      className="inline-flex items-center gap-1.5 text-[0.8125rem] font-semibold text-primary-strong hover:underline"
                    >
                      <Plus aria-hidden="true" className="size-3.5" />
                      {b.addPhotos}
                    </Link>
                  </ExampleLock>
                </div>
                <ul className="flex flex-wrap gap-2.5">
                  {photos.slice(0, 4).map((url) => (
                    <li key={url} className="shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element -- image publique, sans optimisation payante (règle 13) */}
                      <img src={url} alt="" className="size-24 rounded-[0.875rem] object-cover" />
                    </li>
                  ))}
                  <li className="shrink-0">
                    <span
                      aria-hidden="true"
                      className="flex size-24 items-center justify-center rounded-[0.875rem] border-[1.5px] border-dashed border-border text-muted-foreground"
                    >
                      <Camera className="size-[1.375rem]" />
                    </span>
                  </li>
                </ul>
                {!example && (
                  <ProfileShowcases
                    artisanId={profile.id}
                    own
                    heading="font-sans text-[0.9375rem] font-semibold"
                    className="flex flex-col gap-3"
                  />
                )}
              </div>
            </section>
          </div>

          {/* Téléphone : les étapes avant l'aperçu, comme la maquette du lot 5. */}
          <div className="flex min-w-0 flex-col gap-4 max-xl:order-first">
            <section
              aria-labelledby="conseils"
              className={`${card} flex flex-col gap-3.5 p-[1.125rem]`}
            >
              <h2 id="conseils" className="sr-only">
                {t.tipsTitle}
              </h2>
              <div className="flex items-center gap-3.5">
                <Ring
                  share={strength / 100}
                  label={`${strength} %`}
                  size={62}
                  stroke={6}
                  ariaLabel={`${t.completion} : ${strength} %`}
                />
                <span className="flex flex-col">
                  <b className="font-display text-xl">{b.stepsLeft(tips.length)}</b>
                  <span className="text-[0.84rem] text-muted-foreground">
                    {tips.length === 0 ? t.tipsLead(0) : b.stepsLead}
                  </span>
                </span>
              </div>
              {allTips.some((tip) => !tips.includes(tip)) && (
                <ul className="flex flex-wrap gap-x-4 gap-y-2">
                  {allTips
                    .filter((tip) => !tips.includes(tip))
                    .map((tip) => (
                      <li key={tip} className="flex items-center gap-2 text-sm text-label">
                        <span className="flex size-[1.375rem] items-center justify-center rounded-full bg-success text-white">
                          <Check aria-hidden="true" className="size-3" strokeWidth={3} />
                        </span>
                        {t.tipLabels[tip]}
                        <span className="sr-only">{t.tipDone}</span>
                      </li>
                    ))}
                </ul>
              )}
              {next && (
                <div className="flex flex-col gap-1.5 rounded-2xl bg-primary-softer p-4">
                  <b className="text-base">{t.tipLabels[next]}</b>
                  <span className="text-[0.9375rem] text-label">
                    {frenchSpacing(t.tips[next].text)}
                  </span>
                  <ExampleLock locked={example}>
                    <ButtonLink
                      href={TIP_HREF[next] as AnyRoute}
                      block={false}
                      className="mt-1.5 self-start"
                    >
                      {t.tips[next].action}
                    </ButtonLink>
                  </ExampleLock>
                </div>
              )}
              {later.length > 0 && (
                <ul className="-mx-[1.125rem] -mb-[1.125rem] flex flex-col divide-y divide-border border-t border-border">
                  {later.map((tip) => (
                    <li key={tip}>
                      <ExampleLock locked={example}>
                        <Link
                          href={TIP_HREF[tip] as AnyRoute}
                          aria-label={t.tips[tip].action}
                          className="flex min-h-14 items-center gap-3 px-[1.125rem] py-2.5 hover:bg-background focus-visible:bg-background focus-visible:outline-none"
                        >
                          <span
                            aria-hidden="true"
                            className="size-[1.375rem] shrink-0 rounded-full border-2 border-border-strong"
                          />
                          <span className="flex-1 font-semibold">{t.tipLabels[tip]}</span>
                          <ChevronRight
                            aria-hidden="true"
                            className="size-5 shrink-0 text-subtle-foreground"
                          />
                        </Link>
                      </ExampleLock>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <FoldGroup label={t.figuresLabel}>
              <FoldRow
                href={example ? "/pro/decouvrir/avis" : "/pro/avis"}
                icon={Star}
                title={t.rating}
                detail={profile.score ? t.ratingHint(profile.score.review_count) : t.noRating}
                trailing={rating !== null && <Figure>{rating} %</Figure>}
              />
              <FoldLine
                icon={Clock}
                title={t.responseTime}
                detail={response === null ? t.noResponse : t.responseHint}
                trailing={response !== null && <Figure>{formatDuration(response)}</Figure>}
              />
              {menao ? (
                <Fold
                  id="score-menao"
                  icon={BadgeCheck}
                  title={b.score}
                  detail={b.scoreHint}
                  trailing={<Figure>{b.scoreValue(Math.round(menao.score))}</Figure>}
                >
                  <dl className="flex flex-col gap-2.5">
                    {MENAO_SCORE_PARTS.map((part) => {
                      const max = MENAO_SCORE_POINTS[part];
                      const share = Math.min(1, menao[part] / max);
                      return (
                        <MeterRow
                          key={part}
                          label={p.scoreParts[part]}
                          value={`${formatScorePoints(menao[part])} / ${max}`}
                          percent={share * 100}
                          tone={share >= 0.7 ? "bg-success" : "bg-primary"}
                        />
                      );
                    })}
                  </dl>
                  <TextLink
                    href={"/criteres-de-classement" as AnyRoute}
                    className="self-start text-sm"
                  >
                    {b.scoreHow}
                  </TextLink>
                </Fold>
              ) : (
                <FoldLine icon={BadgeCheck} title={b.score} detail={b.noScore} />
              )}
            </FoldGroup>
          </div>
        </div>
      </div>
    </main>
  );
}

const Figure = ({ children }: { children: ReactNode }) => (
  <b className="font-display text-xl whitespace-nowrap tabular-nums">{children}</b>
);

function EditChip({
  href,
  className = "",
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={href as AnyRoute}
      className={`inline-flex h-[1.875rem] items-center gap-1.5 rounded-pill border border-border bg-surface px-3 text-[0.78rem] font-semibold text-primary-strong shadow-[0_6px_16px_-8px_rgb(17_23_40/0.45)] hover:bg-primary-softer focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${className}`}
    >
      <Pencil aria-hidden="true" className="size-3.5" />
      {children}
    </Link>
  );
}
