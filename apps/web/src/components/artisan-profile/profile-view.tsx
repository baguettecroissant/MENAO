import { availability, parisToday, respondsFast, tradeTitle } from "@menao/core";
import {
  BadgeCheck,
  Briefcase,
  CircleCheck,
  Clock,
  ExternalLink,
  GraduationCap,
  HeartHandshake,
  Leaf,
  MapPin,
  ShieldCheck,
  Star,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArtisanPhoto } from "@/components/project/artisan-photo";
import { ReviewList, type PublicReview } from "@/components/review/review-list";
import { StatusBadge, Tag, TextLink, VerifiedBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { ArtisanProfile } from "@/lib/project/artisans";
import { MenaoScore } from "./menao-score";
import { PhotoGallery } from "./photo-gallery";
import { TradeCover } from "@/components/trade-cover";
import { TRADE_IMAGES } from "@/lib/site/images";

const t = fr.search.profile;
const r = fr.search.results;
const dayFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" });
/** Date AAAA-MM-JJ → « 20 février 2026 ». */
export const formatProfileDay = (iso: string) => dayFormat.format(new Date(`${iso}T00:00:00Z`));
const SCORE_ROWS = ["quality", "delays", "communication", "value_for_money"] as const;

/**
 * Métier affiché : celui recherché s'il est exercé, sinon le métier principal de l'artisan (en
 * tête de la liste), au féminin s'il l'a choisi (F-270).
 */
export function profileTrade(profile: ArtisanProfile, tradeCode?: string | null): string {
  const trade = profile.trades.find((tr) => tr.code === tradeCode) ?? profile.trades[0];
  return trade ? tradeTitle(trade, profile.feminine) : "";
}

/** Intitulés de tous les métiers de l'artisan, au féminin s'il l'a choisi (F-270). */
export function profileTrades(profile: ArtisanProfile): string[] {
  return profile.trades.map((tr) => tradeTitle(tr, profile.feminine));
}

/** « Dispo immédiate », « Disponible à partir du … » ou « Indisponible pour le moment ». */
export function AvailabilityBadge({ profile }: { profile: ArtisanProfile }) {
  const avail = availability(
    { paused: profile.paused, availableFrom: profile.available_from },
    parisToday(),
  );
  return avail.kind === "paused" ? (
    <StatusBadge tone="neutral">{t.unavailable}</StatusBadge>
  ) : avail.kind === "from" ? (
    <StatusBadge tone="neutral">{r.availableFrom(formatProfileDay(avail.date))}</StatusBadge>
  ) : (
    <StatusBadge>{r.availableNow}</StatusBadge>
  );
}

/**
 * En-tête de la fiche (F-10) : photo, titre, disponibilité, temps de réponse moyen (publié à
 * partir de 3 réponses), expérience, zone, assurance, puis les actions de la page.
 */
export function ProfileHeader({
  profile,
  avatar,
  title,
  actions,
  titleAs: Title = "h1",
}: {
  profile: ArtisanProfile;
  avatar: string | null;
  title: string;
  actions: ReactNode;
  /** Niveau du titre : h2 dans l'aperçu de l'artisan, dont la page a son propre titre. */
  titleAs?: "h1" | "h2";
}) {
  const zone =
    profile.zone.mode === "rayon" && profile.zone.radius_km
      ? r.zoneRadius(profile.zone.radius_km, profile.zone.city)
      : r.zoneCommunes(profile.zone.communes);
  return (
    <div className="grid gap-6 md:grid-cols-[17.5rem_1fr] md:items-center">
      {avatar && profile.image_logo ? (
        // Logo de l'entreprise : affiché en entier, jamais recadré (ADR 0355).
        <div className="flex aspect-[4/3] w-full items-center justify-center rounded-card border border-border bg-surface p-8">
          {/* eslint-disable-next-line @next/next/no-img-element -- image publique, sans optimisation Vercel (spec §4.4) */}
          <img src={avatar} alt="" className="max-h-full max-w-full object-contain" />
        </div>
      ) : avatar || !TRADE_IMAGES[profile.trades[0]?.code ?? ""] ? (
        <ArtisanPhoto
          url={avatar}
          name={profile.display_name}
          className="aspect-[4/3] w-full rounded-card"
        />
      ) : (
        // Sans photo : l'image de son métier, marquée comme une illustration (lot 61).
        <TradeCover
          code={profile.trades[0]?.code ?? ""}
          label={profile.trades[0]?.label ?? ""}
          className="aspect-[4/3] w-full rounded-card"
        />
      )}
      <div className="flex min-w-0 flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Title className="text-2xl font-medium tracking-tight sm:text-[1.75rem]">{title}</Title>
          <div className="flex flex-wrap items-center gap-2">
            {profile.verified && <VerifiedBadge>{t.verifiedBadge}</VerifiedBadge>}
            <AvailabilityBadge profile={profile} />
            {respondsFast(profile.response_minutes) && (
              <Tag>
                <Clock aria-hidden="true" className="size-3.5" />
                {t.fastResponse}
              </Tag>
            )}
          </div>
        </div>
        {profile.recommended_by && (
          <p className="-mt-2 flex items-center gap-1.5 text-sm text-muted-foreground">
            <HeartHandshake aria-hidden="true" className="size-4 shrink-0 text-primary" />
            <span>
              {t.recommendedBy} <ArtisanName artisan={profile.recommended_by} />
            </span>
          </p>
        )}
        <dl className="grid grid-cols-1 divide-y divide-border rounded-input border border-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          <InfoBox icon={<Briefcase />} label={t.experience}>
            {profile.experience_years !== null ? t.experienceValue(profile.experience_years) : "—"}
          </InfoBox>
          <InfoBox icon={<MapPin />} label={t.zone}>
            {zone}
          </InfoBox>
          {profile.decennale_exempt ? (
            <InfoBox icon={<ShieldCheck />} label={t.insuranceRcPro}>
              {t.insuranceRcProValue}
            </InfoBox>
          ) : (
            <InfoBox icon={<ShieldCheck />} label={t.insurance}>
              {t.insuranceValue}
            </InfoBox>
          )}
        </dl>
        {actions}
      </div>
    </div>
  );
}

/**
 * Contenu de la fiche (F-10) : présentation, chantiers récents et avis ; Score MENAO sur 100
 * (ADR 0155), spécialités, garanties et assurances, note des clients.
 */
export function ProfileBody({
  profile,
  photos,
  reviews,
  canReport,
  layout = "app",
  aside = null,
  verifiedOn = null,
}: {
  profile: ArtisanProfile;
  photos: string[];
  reviews: PublicReview[];
  canReport: boolean;
  /**
   * « public » (fiche publique, lot 23, ADR 0269) : qui c'est, ce qu'il a fait, ce qu'on en dit,
   * ce qui est vérifié ; avis en un seul bloc ; colonne de droite fixe (`aside`).
   */
  layout?: "app" | "public";
  aside?: ReactNode;
  /** Date du dernier contrôle du dossier (fiche publique). */
  verifiedOn?: string | null;
}) {
  if (layout === "public") {
    return (
      <PublicProfileBody
        profile={profile}
        photos={photos}
        reviews={reviews}
        canReport={canReport}
        aside={aside}
        verifiedOn={verifiedOn}
      />
    );
  }
  return (
    <div className="mx-auto grid max-w-6xl gap-5 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_20rem]">
      <div className="flex min-w-0 flex-col gap-5">
        {profile.presentation && (
          <Section title={t.about(profile.display_name)}>
            <p className="text-sm leading-relaxed whitespace-pre-line text-foreground/90">
              {profile.presentation}
            </p>
            {profile.company_name && (
              <p className="text-xs text-muted-foreground">
                {t.company} : {profile.company_name}
              </p>
            )}
          </Section>
        )}
        {/* Sans photo, la partie n'apparaît pas (lot 61, ADR 0351). */}
        {photos.length > 0 && (
          <Section title={t.recent}>
            <PhotoGallery urls={photos} name={profile.display_name} />
          </Section>
        )}
        <Section title={t.reviews}>
          {reviews.length ? (
            <ReviewList
              reviews={reviews}
              artisanName={profile.display_name}
              canReport={canReport}
            />
          ) : (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Star aria-hidden="true" className="size-4" />
              {t.reviewsEmpty}
            </p>
          )}
        </Section>
        {profile.partners.length > 0 && (
          <Section title={t.partners}>
            <p className="text-sm text-muted-foreground">{t.partnersHint(profile.display_name)}</p>
            <ul className="grid gap-2 xl:grid-cols-2">
              {profile.partners.map((partner) => (
                <li
                  key={partner.id}
                  className="flex items-center gap-3 rounded-input border border-border p-3"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-strong">
                    <HeartHandshake aria-hidden="true" className="size-4" />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <ArtisanName artisan={partner} className="text-sm break-words" />
                    {partner.trade && (
                      <span className="text-xs text-muted-foreground">{partner.trade}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>

      <div className="flex flex-col gap-5">
        {profile.menao_score && (
          <Section title={t.score}>
            <MenaoScore score={profile.menao_score} />
            <TextLink href={"/criteres-de-classement" as Route} className="self-start text-sm">
              {t.scoreHow}
            </TextLink>
          </Section>
        )}
        {profile.work_types.length > 0 && (
          <Section title={t.expertise}>
            <ul className="flex flex-wrap gap-1.5">
              {profile.work_types.map((w) => (
                <li key={w.code}>
                  <Tag tone="neutral">{w.label}</Tag>
                </li>
              ))}
            </ul>
          </Section>
        )}
        <ProfileGuarantees profile={profile} />
        <Section title={t.clientReviews}>
          {profile.score ? (
            <ScoreBreakdown score={profile.score} />
          ) : (
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <BadgeCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {t.scoreEmpty}
            </p>
          )}
          {profile.google && (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border pt-3 text-sm">
              <span className="font-medium">
                {t.google(
                  profile.google.rating.toLocaleString("fr-FR", { minimumFractionDigits: 1 }),
                  profile.google.count,
                )}
              </span>
              <a
                href={profile.google.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex items-center gap-1 text-primary underline-offset-2 hover:underline"
              >
                {t.googleLink}
                <ExternalLink aria-hidden="true" className="size-3.5" />
              </a>
            </p>
          )}
        </Section>
      </div>
    </div>
  );
}

/** Fiche publique (lot 23, ADR 0269) : ordre de décision du particulier, colonne de droite fixe. */
function PublicProfileBody({
  profile,
  photos,
  reviews,
  canReport,
  aside,
  verifiedOn,
}: {
  profile: ArtisanProfile;
  photos: string[];
  reviews: PublicReview[];
  canReport: boolean;
  aside: ReactNode;
  verifiedOn: string | null;
}) {
  return (
    <div className="mx-auto grid max-w-6xl items-start gap-5 px-4 py-8 sm:px-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="flex min-w-0 flex-col gap-5">
        {profile.presentation && (
          <Section title={t.about(profile.display_name)}>
            <p className="text-[0.9375rem] leading-relaxed whitespace-pre-line text-foreground/90">
              {profile.presentation}
            </p>
            {profile.company_name && (
              <p className="text-xs text-muted-foreground">
                {t.company} : {profile.company_name}
              </p>
            )}
          </Section>
        )}
        {/* Sans photo, la partie n'apparaît pas (lot 61, ADR 0351). */}
        {photos.length > 0 && (
          <Section title={t.recent}>
            <PhotoGallery urls={photos} name={profile.display_name} />
          </Section>
        )}
        {/* Avis en un seul bloc : Score MENAO, note des clients, avis, note Google. */}
        <Section title={t.clientReviews}>
          {profile.menao_score && (
            // Zones nommées comme sur l'ancienne fiche du parcours (lot 48) : « Score MENAO »,
            // « Derniers avis clients ».
            <section
              aria-label={t.score}
              className="flex flex-col gap-3 rounded-2xl bg-background p-4"
            >
              <MenaoScore score={profile.menao_score} />
              <TextLink href={"/criteres-de-classement" as Route} className="self-start text-sm">
                {t.scoreHow}
              </TextLink>
            </section>
          )}
          {profile.score ? (
            <ScoreBreakdown score={profile.score} />
          ) : (
            <p className="flex items-start gap-2 text-sm text-muted-foreground">
              <BadgeCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              {t.scoreEmpty}
            </p>
          )}
          {reviews.length > 0 && (
            <section aria-label={t.reviews}>
              <ReviewList
                reviews={reviews}
                artisanName={profile.display_name}
                canReport={canReport}
              />
            </section>
          )}
          {profile.google && (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border pt-3 text-sm">
              <span className="font-medium">
                {t.google(
                  profile.google.rating.toLocaleString("fr-FR", { minimumFractionDigits: 1 }),
                  profile.google.count,
                )}
              </span>
              <a
                href={profile.google.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex items-center gap-1 text-primary underline-offset-2 hover:underline"
              >
                {t.googleLink}
                <ExternalLink aria-hidden="true" className="size-3.5" />
              </a>
            </p>
          )}
          <p className="text-[0.8125rem] text-muted-foreground">
            {t.reviewsRule}{" "}
            <TextLink href={"/garanties#guarantees-reviews" as Route}>{t.reviewsHow}</TextLink>
          </p>
        </Section>
        <ProfileGuarantees profile={profile} verifiedOn={verifiedOn} howLink />
        {profile.work_types.length > 0 && (
          <Section title={t.expertise}>
            <ul className="flex flex-wrap gap-1.5">
              {profile.work_types.map((w) => (
                <li key={w.code}>
                  <Tag tone="neutral">{w.label}</Tag>
                </li>
              ))}
            </ul>
          </Section>
        )}
        {profile.partners.length > 0 && (
          <Section title={t.partners}>
            <p className="text-sm text-muted-foreground">{t.partnersHint(profile.display_name)}</p>
            <ul className="grid gap-2 xl:grid-cols-2">
              {profile.partners.map((partner) => (
                <li
                  key={partner.id}
                  className="flex items-center gap-3 rounded-input border border-border p-3"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-strong">
                    <HeartHandshake aria-hidden="true" className="size-4" />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <ArtisanName artisan={partner} className="text-sm break-words" />
                    {partner.trade && (
                      <span className="text-xs text-muted-foreground">{partner.trade}</span>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>
      {aside && <div className="lg:sticky lg:top-24">{aside}</div>}
    </div>
  );
}

/** Garanties et assurances (F-10) ; sur la fiche publique, date du dernier contrôle (ADR 0269). */
function ProfileGuarantees({
  profile,
  verifiedOn = null,
  howLink = false,
}: {
  profile: ArtisanProfile;
  verifiedOn?: string | null;
  /** Lien vers « Comment MENAO vérifie les artisans » (fiche publique). */
  howLink?: boolean;
}) {
  return (
    <Section title={t.guarantees}>
      <ul className="flex flex-col gap-4">
        {profile.verified && (
          <Guarantee icon={<BadgeCheck />} title={t.verifiedTitle}>
            {verifiedOn
              ? t.verifiedOn(
                  formatProfileDay(verifiedOn),
                  t.verifiedDetail(profile.decennale_exempt),
                )
              : t.verifiedDetail(profile.decennale_exempt)}
          </Guarantee>
        )}
        {profile.decennale_exempt ? (
          <Guarantee icon={<ShieldCheck />} title={t.decennaleExemptTitle}>
            {t.decennaleExemptDetail}
          </Guarantee>
        ) : (
          <Guarantee icon={<ShieldCheck />} title={t.decennaleTitle}>
            {profile.decennale?.valid_until
              ? t.decennaleUntil(
                  formatProfileDay(profile.decennale.valid_until),
                  profile.decennale.insurer,
                )
              : null}
          </Guarantee>
        )}
        {profile.rc_pro?.valid_until && (
          <Guarantee icon={<ShieldCheck />} title={t.rcProTitle}>
            {t.decennaleUntil(formatProfileDay(profile.rc_pro.valid_until), profile.rc_pro.insurer)}
          </Guarantee>
        )}
        {profile.diplome && (
          <Guarantee
            icon={<GraduationCap />}
            title={t.diplomaTitle(fr.diplomesMetier[profile.diplome])}
          >
            {t.diplomaDetail}
          </Guarantee>
        )}
        {profile.certifications.map((c) => (
          <Guarantee
            key={`${c.type}-${c.numero}`}
            icon={<CircleCheck />}
            title={t.certificationTitle(
              fr.certificationTypes[c.type as keyof typeof fr.certificationTypes] ?? c.type,
            )}
          >
            {t.certificationDetail(c.numero, formatProfileDay(c.valid_until))}
          </Guarantee>
        ))}
        {profile.rge.length > 0 && (
          <Guarantee icon={<Leaf />} title={t.rgeTitle}>
            <span className="flex flex-col gap-2">
              <span>{t.rgeDetail}</span>
              <span className="flex flex-wrap gap-1.5">
                {profile.rge.map((q) => (
                  <Tag key={q.domain} tone="neutral">
                    {q.domain}
                  </Tag>
                ))}
              </span>
            </span>
          </Guarantee>
        )}
      </ul>
      {howLink && (
        <TextLink href={"/garanties#guarantees-checks" as Route} className="self-start text-sm">
          {fr.seo.artisan.controlsLink}
        </TextLink>
      )}
    </Section>
  );
}

/** Note des clients (F-28) : barres par critère, note globale et nombre d'avis. */
export function ScoreBreakdown({ score }: { score: NonNullable<ArtisanProfile["score"]> }) {
  return (
    <>
      <dl className="flex flex-col gap-3">
        {SCORE_ROWS.map((row) => (
          <div key={row} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <dt className="text-muted-foreground">{t.scoreRows[row]}</dt>
              <dd className="font-medium text-primary-strong">{fr.review.percent(score[row])}</dd>
            </div>
            <div aria-hidden="true" className="h-1.5 rounded-full bg-primary-soft">
              <div className="h-full rounded-full bg-primary" style={{ width: `${score[row]}%` }} />
            </div>
          </div>
        ))}
        <div className="flex items-baseline justify-between gap-3 border-t border-border pt-3">
          <dt className="text-sm font-medium">{t.scoreGlobal}</dt>
          <dd className="text-2xl font-medium text-primary-strong">
            {fr.review.percent(score.global)}
          </dd>
        </div>
        {/* Propreté du chantier (point 109) : notée dans chaque avis, hors note globale (ADR 0091). */}
        {score.cleanliness != null && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3 text-xs">
              <dt className="text-muted-foreground">{t.scoreCleanliness}</dt>
              <dd className="font-medium text-primary-strong">
                {fr.review.percent(score.cleanliness)}
              </dd>
            </div>
            <div aria-hidden="true" className="h-1.5 rounded-full bg-primary-soft">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${score.cleanliness}%` }}
              />
            </div>
          </div>
        )}
      </dl>
      <p className="text-xs text-muted-foreground">{t.scoreBasis(score.review_count)}</p>
    </>
  );
}

function InfoBox({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 px-4 py-3">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground [&>svg]:size-3.5">
        {icon}
        {label}
      </dt>
      <dd className="text-sm font-medium">{children}</dd>
    </div>
  );
}

/** Nom d'un artisan du réseau (ADR 0161), lié à sa fiche publique quand elle existe. */
function ArtisanName({
  artisan,
  className = "",
}: {
  artisan: { name: string; slug: string | null };
  className?: string;
}) {
  return artisan.slug ? (
    <Link
      href={`/artisans/${artisan.slug}` as Route}
      className={`font-medium text-primary-strong underline-offset-2 hover:underline ${className}`}
    >
      {artisan.name}
    </Link>
  ) : (
    <span className={`font-medium text-foreground ${className}`}>{artisan.name}</span>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section
      aria-label={title}
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5 shadow-card"
    >
      <h2 className="text-[1.0625rem] font-medium">{title}</h2>
      {children}
    </section>
  );
}

function Guarantee({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <li className="flex gap-3">
      <span aria-hidden="true" className="mt-0.5 text-success [&>svg]:size-[1.125rem]">
        {icon}
      </span>
      <div className="flex flex-col">
        <span className="text-sm font-medium">{title}</span>
        {children && <span className="text-xs text-muted-foreground">{children}</span>}
      </div>
    </li>
  );
}
