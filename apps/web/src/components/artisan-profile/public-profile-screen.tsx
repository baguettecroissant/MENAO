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
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  MapPin,
  Pencil,
  Plus,
  ShieldCheck,
  Star,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import type { PublicReview } from "@/components/review/review-list";
import { ArtisanPhoto } from "@/components/project/artisan-photo";
import { ExampleLock } from "@/components/pro/examples";
import { Ring } from "@/components/pro/live/live-kit";
import { ShareProfileButton } from "@/components/pro/share-profile-button";
import { ButtonLink, TextLink, VerifiedBadge, buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDuration } from "@/lib/format";
import type { ArtisanProfile } from "@/lib/project/artisans";
import { AvailabilityBadge, profileTrade } from "./profile-view";
import { formatScorePoints } from "./menao-score";

const t = fr.pro.publicProfile;
const b = t.board;
const p = fr.search.profile;
const r = fr.search.results;
/** Présentation conseillée (conseil « presentation », `profileTips`). */
const PRESENTATION_MIN = 300;

/** Étape de « Mon dossier » où suivre chaque conseil. */
const TIP_HREF: Record<ProfileTip, string> = {
  assure_verifie: "/pro/onboarding/documents",
  photo_profil: "/pro/onboarding/profil",
  realisations: "/pro/onboarding/profil",
  presentation: "/pro/onboarding/profil",
  specialites: "/pro/onboarding/metiers",
  certifications: "/pro/onboarding/metiers",
};
const card = "rounded-card border border-border bg-surface shadow-card";

/**
 * Écran « Ma fiche publique » (F-10), lot 103 (F-247, ADR 0445 ; avant : refonte « Nette »,
 * ADR 0250) : quatre chiffres en cartes, la fiche en grand telle que la voit un particulier
 * (bandeau tiré d'une réalisation, photo, badges, note, présentation, réalisations) avec des
 * crayons pour la modifier là où on la voit, puis à droite les étapes pour la compléter, le Score
 * MENAO qui la place dans les résultats et « Votre fiche sur internet ».
 */
export function PublicProfileScreen({
  profile,
  avatar,
  photos,
  tips,
  structurallyVisible,
  availability,
  webPresence,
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
  /** « Votre fiche sur internet » (ADR 0144), sous l'aperçu. */
  webPresence?: ReactNode;
  /** Adresse de la fiche publique, quand elle est en ligne : « Voir » et « Partager ma fiche ». */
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
  const response = profile.response_minutes;
  const rating = profile.score ? Math.round(profile.score.global) : null;
  const menao = profile.menao_score;
  const zone =
    profile.zone.mode === "rayon" && profile.zone.radius_km
      ? r.zoneRadius(profile.zone.radius_km, profile.zone.city)
      : r.zoneCommunes(profile.zone.communes);
  const presentation = profile.presentation?.trim() ?? "";
  const shortPresentation = presentation.length < PRESENTATION_MIN;
  const title = fr.search.profile.title(profile.display_name, profileTrade(profile));

  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 pt-6 pb-10 sm:px-6">
        <section aria-label={t.figuresLabel} className="grid gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
          <FigureCard
            visual={<Ring share={strength / 100} size={46} stroke={5} />}
            label={b.completion}
            value={`${strength} %`}
            hint={t.completionHint(tips.length)}
          />
          <FigureCard
            visual={<Tile icon={<Star />} fg="#b45309" bg="#fdf0c8" />}
            label={t.rating}
            value={rating === null ? "—" : `${rating} %`}
            hint={profile.score ? t.ratingHint(profile.score.review_count) : t.noRating}
          />
          <FigureCard
            visual={
              <Tile
                icon={<Clock />}
                fg="var(--color-primary-strong)"
                bg="var(--color-primary-soft)"
              />
            }
            label={t.responseTime}
            value={response === null ? "—" : formatDuration(response)}
            hint={response === null ? t.noResponse : t.responseHint}
          />
          <FigureCard
            visual={
              <Tile
                icon={<BadgeCheck />}
                fg="var(--color-success)"
                bg="var(--color-success-soft)"
              />
            }
            label={b.score}
            value={menao ? b.scoreValue(Math.round(menao.score)) : "—"}
            hint={menao ? b.scoreHint : b.noScore}
          />
        </section>

        <div className="grid items-start gap-[1.125rem] lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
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
                      <TextLink href="/pro/onboarding" className="self-start text-sm">
                        {t.completeFile}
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
                    <ShareProfileButton href={publicHref} />
                    <ButtonLink
                      href={publicHref as Route}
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

              {/* Bandeau : la première réalisation, comme sur la fiche. */}
              <div className="relative h-48 shrink-0 bg-primary-soft">
                {photos[0] && (
                  <>
                    {/* eslint-disable-next-line @next/next/no-img-element -- image publique, sans optimisation payante (règle 13) */}
                    <img
                      src={photos[0]}
                      alt=""
                      className="absolute inset-0 size-full object-cover"
                    />
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-b from-transparent from-40% to-[rgb(10_14_26/0.45)]"
                    />
                  </>
                )}
                <ExampleLock locked={example}>
                  <EditChip href="/pro/onboarding/profil" className="absolute top-3.5 right-3.5">
                    {photos[0] ? b.bannerEdit : b.bannerAdd}
                  </EditChip>
                </ExampleLock>
              </div>

              <div className="flex flex-col gap-3.5 px-5 pb-5 sm:px-[1.375rem]">
                <div className="-mt-10 flex flex-wrap items-end gap-3.5">
                  <ArtisanPhoto
                    url={avatar}
                    name={profile.display_name}
                    className="size-[5.25rem] shrink-0 rounded-full border-4 border-surface bg-surface"
                    initialsClassName="text-2xl"
                  />
                  <span className="flex flex-wrap gap-1.5 pb-2">
                    {profile.verified && <VerifiedBadge>{p.verifiedBadge}</VerifiedBadge>}
                    <AvailabilityBadge profile={profile} />
                  </span>
                </div>
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex min-w-0 flex-col gap-1">
                    <h2 className="text-[1.625rem] leading-[1.1] sm:text-[1.75rem]">{title}</h2>
                    <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-label">
                      {profile.zone.city && <span>{profile.zone.city}</span>}
                      {profile.score && rating !== null && (
                        <>
                          {profile.zone.city && <span aria-hidden="true">·</span>}
                          <span className="inline-flex text-[#f59e0b]" aria-hidden="true">
                            {[0, 1, 2, 3, 4].map((i) => (
                              <Star key={i} className="size-3.5 fill-current" />
                            ))}
                          </span>
                          <b className="text-foreground">{rating} %</b>
                          <span aria-hidden="true">·</span>
                          <span>{b.reviewsLine(profile.score.review_count)}</span>
                        </>
                      )}
                    </p>
                  </div>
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
                      <EditChip href="/pro/onboarding/profil" className="ml-auto">
                        {b.presentationEdit}
                      </EditChip>
                    </ExampleLock>
                  </span>
                </section>

                <dl className="grid gap-2 sm:grid-cols-3">
                  <InfoTile icon={<MapPin />} label={b.zone}>
                    {zone}
                  </InfoTile>
                  <InfoTile
                    icon={<ShieldCheck />}
                    label={profile.decennale_exempt ? p.insuranceRcPro : p.insurance}
                  >
                    {profile.verified
                      ? profile.decennale_exempt
                        ? p.insuranceRcProValue
                        : p.insuranceValue
                      : "—"}
                  </InfoTile>
                  <InfoTile icon={<Clock />} label={b.respondsIn}>
                    {response === null ? "—" : formatDuration(response)}
                  </InfoTile>
                </dl>

                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-sans text-[0.9375rem] font-semibold">
                    {b.photos(photos.length)}
                  </h3>
                  <ExampleLock locked={example}>
                    <Link
                      href={"/pro/onboarding/profil" as Route}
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
              </div>
            </section>
            {webPresence}
          </div>

          {/* Téléphone : les étapes avant l'aperçu, comme la maquette du lot 5. */}
          <div className="flex min-w-0 flex-col gap-4 max-lg:order-first">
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
              {tips.length > 0 && (
                <ul className="flex flex-col gap-2">
                  {allTips
                    .filter((tip) => tips.includes(tip))
                    .map((tip) => (
                      <li
                        key={tip}
                        className="flex flex-col gap-1.5 rounded-2xl bg-background p-3.5"
                      >
                        <span className="flex items-center gap-2.5">
                          <span
                            aria-hidden="true"
                            className="size-[1.375rem] shrink-0 rounded-full border-2 border-border bg-surface"
                          />
                          <b className="text-[0.90625rem]">{t.tipLabels[tip]}</b>
                        </span>
                        <span className="pl-8 text-[0.8125rem] text-muted-foreground">
                          {t.tips[tip].text}
                        </span>
                        <ExampleLock locked={example}>
                          <Link
                            href={TIP_HREF[tip] as Route}
                            className={`${buttonClasses({ variant: "secondary", size: "sm", block: false })} ml-8 self-start`}
                          >
                            {t.tips[tip].action}
                          </Link>
                        </ExampleLock>
                      </li>
                    ))}
                </ul>
              )}
            </section>

            {menao && (
              <section
                aria-labelledby="score-menao"
                className={`${card} flex flex-col gap-2.5 p-[1.125rem]`}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <h2 id="score-menao" className="font-sans text-[0.9375rem] font-semibold">
                    {b.score}
                  </h2>
                  <b className="font-display text-[1.375rem] tabular-nums">
                    {Math.round(menao.score)}{" "}
                    <span className="text-sm text-muted-foreground">/ 100</span>
                  </b>
                </div>
                <dl className="flex flex-col gap-2.5">
                  {MENAO_SCORE_PARTS.map((part) => {
                    const max = MENAO_SCORE_POINTS[part];
                    const share = Math.min(1, menao[part] / max);
                    return (
                      <div key={part} className="flex flex-col gap-1">
                        <div className="flex justify-between gap-3 text-[0.8125rem]">
                          <dt className="text-label">{p.scoreParts[part]}</dt>
                          <dd className="font-bold tabular-nums">
                            {formatScorePoints(menao[part])} / {max}
                          </dd>
                        </div>
                        <span
                          aria-hidden="true"
                          className="block h-[5px] rounded-pill bg-background"
                        >
                          <span
                            className={`block h-full rounded-pill ${share >= 0.7 ? "bg-success" : "bg-primary"}`}
                            style={{ width: `${Math.round(share * 100)}%` }}
                          />
                        </span>
                      </div>
                    );
                  })}
                </dl>
                <TextLink href={"/criteres-de-classement" as Route} className="self-start text-sm">
                  {b.scoreHow}
                </TextLink>
              </section>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

function FigureCard({
  visual,
  label,
  value,
  hint,
}: {
  visual: ReactNode;
  label: string;
  value: string;
  hint: string;
}) {
  return (
    <div className={`${card} flex items-center gap-3.5 px-[1.125rem] py-4`}>
      {visual}
      <dl className="flex min-w-0 flex-col gap-0.5">
        <dt className="text-[0.8125rem] font-semibold text-label">{label}</dt>
        <dd className="font-display text-[1.75rem] leading-none font-extrabold tabular-nums">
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
      href={href as Route}
      className={`inline-flex h-[1.875rem] items-center gap-1.5 rounded-pill border border-border bg-surface px-3 text-[0.78rem] font-semibold text-primary-strong shadow-[0_6px_16px_-8px_rgb(17_23_40/0.45)] hover:bg-primary-softer focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${className}`}
    >
      <Pencil aria-hidden="true" className="size-3.5" />
      {children}
    </Link>
  );
}

function InfoTile({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2.5 rounded-[0.875rem] bg-background px-3 py-2.5">
      <span aria-hidden="true" className="text-label [&>svg]:size-[1.0625rem]">
        {icon}
      </span>
      <div className="flex min-w-0 flex-col">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="line-clamp-2 text-[0.84rem] leading-snug font-bold">{children}</dd>
      </div>
    </div>
  );
}
