import { availability, companyInitials, parisToday, respondsFast } from "@menao/core";
import { BadgeCheck, Clock, ExternalLink, HeartHandshake } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { EnamelPlate } from "@/components/objects/enamel-plate";
import { ReviewList, type PublicReview } from "@/components/review/review-list";
import { StatusBadge, Tag, TextLink, VerifiedBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { ArtisanProfile } from "@/lib/project/artisans";
import type { AnyRoute } from "@/lib/route";
import "../site-decors/site-decors.css";
import { formatProfileDay } from "./format";
import { FrontWall, HungPhotos } from "./front-wall";
import { PhotoGallery } from "./photo-gallery";
import { ProfileGuarantees } from "./profile-guarantees";
import { ScoreBreakdown, ScoreTape } from "./profile-score";
import { ProfileShowcases } from "./profile-showcases";
import "./profile-view.css";

const t = fr.search.profile;
const r = fr.search.results;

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

/** Au-delà, une raison sociale prend une taille plus petite. */
const LONG_NAME = 20;

/**
 * Haut de la fiche (F-10, F-358) : on arrive devant chez l'artisan. Sur un mur à la couleur de son
 * métier, son nom, disponibilité, temps de réponse moyen (publié à partir de 3 réponses), expérience,
 * zone et assurance ; en face, son portrait et ses chantiers encadrés.
 */
export function ProfileHeader({
  profile,
  avatar,
  photos,
  name,
  trade,
  tradeCode,
  top = null,
  titleAs: Title = "h1",
}: {
  profile: ArtisanProfile;
  avatar: string | null;
  photos: readonly string[];
  name: string;
  /** Intitulé du métier affiché. */
  trade: string;
  /** Son code : la couleur du mur. */
  tradeCode: string | null;
  /** Fil d'Ariane, ou retour aux artisans trouvés. */
  top?: ReactNode;
  /** Niveau du titre : h2 dans l'aperçu de l'artisan, dont la page a son propre titre. */
  titleAs?: "h1" | "h2";
}) {
  const zone =
    profile.zone.mode === "rayon" && profile.zone.radius_km
      ? r.zoneRadius(profile.zone.radius_km, profile.zone.city)
      : r.zoneCommunes(profile.zone.communes);
  const years = profile.experience_years;
  const facts = [
    ...(years === null ? [] : [[t.experience, t.experienceValue(years)] as const]),
    [t.zone, zone],
    // Jamais « vérifiée » avant la vérification : l'aperçu s'ouvre dès l'inscription.
    ...(profile.verified
      ? [
          profile.decennale_exempt
            ? ([t.insuranceRcPro, t.insuranceRcProValue] as const)
            : ([t.insurance, t.insuranceValue] as const),
        ]
      : []),
  ];
  return (
    <FrontWall trade={tradeCode}>
      <div className="sd-wrap front-body">
        {top && <div className="front-top">{top}</div>}
        <HungPhotos name={name} avatar={avatar} photos={photos} />
        <div className="front-text">
          {/* Même texte qu'avant (« Noé - Plombier ») : le métier passe à la ligne, le tiret s'entend. */}
          <Title className="front-title" data-long={name.length > LONG_NAME ? "" : undefined}>
            {name}
            {trade && (
              <>
                <span className="sr-only"> - </span>
                <span className="front-trade">{trade}</span>
              </>
            )}
          </Title>
          <div className="front-badges">
            {profile.verified && <VerifiedBadge>{t.verifiedBadge}</VerifiedBadge>}
            <AvailabilityBadge profile={profile} />
            {respondsFast(profile.response_minutes) && (
              <Tag>
                <Clock aria-hidden="true" className="size-3.5" />
                {t.fastResponse}
              </Tag>
            )}
          </div>
          {profile.recommended_by && (
            <p className="flex items-center gap-1.5">
              <HeartHandshake aria-hidden="true" className="size-4 shrink-0" />
              <span>
                {t.recommendedBy}{" "}
                <ArtisanName artisan={profile.recommended_by} className="underline" />
              </span>
            </p>
          )}
          <dl className="front-facts">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </FrontWall>
  );
}

/**
 * Suite de la fiche (F-10, lot 23 et ADR 0269, F-358), dans l'ordre où l'on se décide : qui c'est, ce
 * qu'il a fait, ce qu'on en dit, ce qui est vérifié. À côté, sa porte (`aside`) ; sur un écran étroit
 * elle ferme la page, et la barre du bas (`bar`) vient se poser dessous.
 */
export function ProfileBody({
  profile,
  photos,
  reviews,
  canReport,
  verifiedOn = null,
  aside,
  bar,
  children,
}: {
  profile: ArtisanProfile;
  photos: string[];
  reviews: PublicReview[];
  canReport: boolean;
  /** Date du dernier contrôle du dossier (fiche publique). */
  verifiedOn?: string | null;
  aside: ReactNode;
  bar: ReactNode;
  children?: ReactNode;
}) {
  return (
    <>
      <div className="sd-sheet fp">
        <div className="sd-wrap fp-body">
          <div className="fp-main">
            {profile.presentation && (
              <Section title={t.about(profile.display_name)}>
                <p className="fp-words">{profile.presentation}</p>
                {profile.company_name && (
                  <p className="text-sm text-muted-foreground">
                    {t.company} : {profile.company_name}
                  </p>
                )}
              </Section>
            )}
            <ProfileShowcases artisanId={profile.id} />
            {/* Sans photo, la partie n'apparaît pas (lot 61, ADR 0351). */}
            {photos.length > 0 && (
              <Section title={t.recent}>
                <PhotoGallery urls={photos} name={profile.display_name} />
              </Section>
            )}
            {/* Avis en un seul bloc : Score MENAO, note des clients, avis, note Google. */}
            <Section title={t.clientReviews}>
              {(profile.menao_score || profile.score) && (
                <div className="fp-scores">
                  {profile.menao_score && <ScoreTape score={profile.menao_score} />}
                  {profile.score && <ScoreBreakdown score={profile.score} />}
                </div>
              )}
              {!profile.score && (
                <p className="flex items-start gap-2 text-label">
                  <BadgeCheck aria-hidden="true" className="mt-0.5 size-5 shrink-0" />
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
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-semibold">
                    {t.google(
                      profile.google.rating.toLocaleString("fr-FR", { minimumFractionDigits: 1 }),
                      profile.google.count,
                    )}
                  </span>
                  <a
                    href={profile.google.url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="inline-flex items-center gap-1 font-semibold text-primary-strong underline-offset-2 hover:underline"
                  >
                    {t.googleLink}
                    <ExternalLink aria-hidden="true" className="size-3.5" />
                  </a>
                </p>
              )}
              <p className="text-sm text-muted-foreground">
                {t.reviewsRule}{" "}
                <TextLink href={"/garanties#guarantees-reviews" as AnyRoute}>
                  {t.reviewsHow}
                </TextLink>
              </p>
            </Section>
            <ProfileGuarantees profile={profile} verifiedOn={verifiedOn} />
            {profile.work_types.length > 0 && (
              <Section title={t.expertise}>
                <ul className="flex flex-wrap gap-2">
                  {profile.work_types.map((w) => (
                    <li key={w.code} className="fp-skill">
                      {w.label}
                    </li>
                  ))}
                </ul>
              </Section>
            )}
            {profile.partners.length > 0 && (
              <Section title={t.partners}>
                <p className="text-label">{t.partnersHint(profile.display_name)}</p>
                <ul className="fp-partners">
                  {profile.partners.map((partner) => (
                    <li key={partner.id}>
                      <EnamelPlate text={companyInitials(partner.name)} className="w-14 shrink-0" />
                      <span className="grid min-w-0">
                        <ArtisanName artisan={partner} className="break-words" />
                        {partner.trade && (
                          <span className="text-sm text-label">{partner.trade}</span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              </Section>
            )}
          </div>
          <div className="fp-side">{aside}</div>
        </div>
      </div>
      <div className="fp-bar">{bar}</div>
      {children && <div className="sd-wrap fp-end">{children}</div>}
    </>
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
      href={`/artisans/${artisan.slug}` as AnyRoute}
      className={`font-semibold underline-offset-2 hover:underline ${className}`}
    >
      {artisan.name}
    </Link>
  ) : (
    <span className="font-semibold">{artisan.name}</span>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="fp-section">
      <h2 className="fp-heading">{title}</h2>
      {children}
    </section>
  );
}
