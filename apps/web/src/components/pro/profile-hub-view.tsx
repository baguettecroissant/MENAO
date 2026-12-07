import {
  teamCan,
  type ProfileHubRow,
  type ProfileHubTone,
  type ProfileTip,
  type TeamPermission,
  type TeamPosition,
} from "@menao/core";
import type { ReferralRow, WelcomeGift } from "@menao/validation";
import {
  Award,
  BadgeCheck,
  Bell,
  Building2,
  CalendarClock,
  Camera,
  ChevronRight,
  CreditCard,
  Eye,
  FolderCheck,
  IdCard,
  Image as ImageIcon,
  Images,
  LifeBuoy,
  MapPin,
  QrCode,
  ReceiptText,
  Star,
  UserRound,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { Ring } from "@/components/pro/live/live-kit";
import { ArtisanPhoto } from "@/components/project/artisan-photo";
import { ButtonLink, StatusBadge, VerifiedBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { QrData } from "@/lib/qr";
import { exampleHref } from "./examples";
import { SheetChip } from "./sheet";
import type { HubLineStatus } from "@/lib/artisan/profile-hub";
import { ShareCard } from "./share-card";
import { WelcomeGiftCard } from "./welcome-gift-card";

const t = fr.pro.hub;

type RowKey =
  | ProfileHubRow
  | "businessCards"
  | "subscription"
  | "invoices"
  | "identity"
  | "notifications"
  | "help"
  | "examples"
  | "team";
type Row = { key: RowKey; icon: LucideIcon; href: string };

/**
 * Droit nécessaire pour chaque rubrique (ADR 0241) : un membre de l'équipe ne voit que les siennes
 * (compte, notifications, aide ; disponibilités et factures pour le chef d'équipe).
 */
const ROW_PERMISSION: Partial<Record<RowKey, TeamPermission>> = {
  photo: "storefront",
  portfolio: "storefront",
  reviews: "storefront",
  grade: "storefront",
  businessCards: "storefront",
  company: "storefront",
  logo: "storefront",
  trades: "storefront",
  zone: "storefront",
  availability: "agenda",
  team: "team",
  documents: "dossier",
  charter: "dossier",
  payments: "subscription",
  subscription: "subscription",
  invoices: "money",
  examples: "storefront",
};

/** Rubriques de « Mon profil », dans l'ordre de l'application (ADR 0129, 0131). */
const SECTIONS: { key: keyof typeof t.sections; rows: Row[] }[] = [
  {
    key: "profile",
    rows: [
      { key: "photo", icon: UserRound, href: "/pro/onboarding/profil" },
      { key: "portfolio", icon: Images, href: "/pro/onboarding/profil" },
      { key: "reviews", icon: Star, href: "/pro/avis" },
      { key: "grade", icon: Award, href: "/pro/grade" },
      // Cartes de visite à donner aux clients (ADR 0161).
      { key: "businessCards", icon: QrCode, href: "/pro/cartes-de-visite" },
    ],
  },
  {
    key: "company",
    rows: [
      { key: "company", icon: Building2, href: "/pro/onboarding/entreprise" },
      // Logo des devis, factures et DPGF (ADR 0300), déposé au même endroit que l'entreprise.
      { key: "logo", icon: ImageIcon, href: "/pro/onboarding/profil#logo" },
      { key: "trades", icon: Wrench, href: "/pro/onboarding/metiers" },
      { key: "zone", icon: MapPin, href: "/pro/onboarding/zone" },
      { key: "availability", icon: CalendarClock, href: "/pro/agenda/disponibilites" },
      // Comptes d'équipe (ADR 0240) : patron seulement.
      { key: "team", icon: Users, href: "/pro/equipe" },
    ],
  },
  {
    key: "compliance",
    rows: [
      { key: "documents", icon: FolderCheck, href: "/pro/onboarding/documents" },
      { key: "charter", icon: BadgeCheck, href: "/pro/onboarding/charte" },
    ],
  },
  {
    key: "money",
    rows: [
      { key: "payments", icon: Wallet, href: "/pro/onboarding/paiements" },
      // Le site peut parler de l'abonnement ; jamais l'application (CLAUDE.md règle 10).
      { key: "subscription", icon: CreditCard, href: "/pro/onboarding/formule" },
      { key: "invoices", icon: ReceiptText, href: "/pro/factures" },
    ],
  },
  {
    key: "account",
    rows: [
      { key: "identity", icon: IdCard, href: "/compte" },
      { key: "notifications", icon: Bell, href: "/notifications" },
      { key: "help", icon: LifeBuoy, href: "/pro/aide" },
      // Données d'exemple à tout moment (ADR 0190), aussi après la validation ou le masquage.
      { key: "examples", icon: Eye, href: "/pro/decouvrir" },
    ],
  },
];

const TIP_HREF: Record<ProfileTip, string> = {
  assure_verifie: "/pro/onboarding/documents",
  photo_profil: "/pro/onboarding/profil",
  realisations: "/pro/onboarding/profil",
  presentation: "/pro/onboarding/profil",
  specialites: "/pro/onboarding/metiers",
  certifications: "/pro/onboarding/metiers",
};

/** Tuile de couleur de chaque rubrique (lot 103, ADR 0445), comme sur la maquette. */
const TILE = {
  blue: "bg-primary-soft text-primary-strong",
  green: "bg-success-soft text-success",
  orange: "bg-[#ffedd5] text-[#c2410c]",
  gold: "bg-[#fef3c7] text-[#b45309]",
  violet: "bg-[#efe8ff] text-[#7c3aed]",
  grey: "bg-background text-label",
};
const ROW_TONE: Record<RowKey, string> = {
  photo: TILE.blue,
  portfolio: TILE.orange,
  reviews: TILE.gold,
  grade: TILE.gold,
  businessCards: TILE.grey,
  company: TILE.blue,
  logo: TILE.violet,
  trades: TILE.orange,
  zone: TILE.green,
  availability: TILE.blue,
  team: TILE.violet,
  documents: TILE.green,
  charter: TILE.blue,
  payments: TILE.green,
  subscription: TILE.blue,
  invoices: TILE.grey,
  identity: TILE.grey,
  notifications: TILE.grey,
  help: TILE.grey,
  examples: TILE.violet,
};

const CHIP_TONE: Record<ProfileHubTone, "success" | "warning" | "danger" | "neutral"> = {
  success: "success",
  warning: "warning",
  danger: "danger",
  neutral: "neutral",
};

export type ProfileHubData = {
  name: string;
  company: string | null;
  city: string | null;
  avatarUrl: string | null;
  status: "valide" | "suspendu" | "radie" | "brouillon" | "en_verification" | "refuse";
  verified: boolean;
  score: { percent: number; count: number } | null;
  strength: { percent: number; next: ProfileTip | null };
  statuses: Record<ProfileHubRow, HubLineStatus>;
  subscriptionActive: boolean;
  /** Carte de visite (ADR 0191) : fiche publique d'un artisan validé. */
  card?: { url: string; qr: QrData } | null;
  /** Parrainage (F-60, ADR 0161) : artisans validés seulement. */
  referral: {
    link: string;
    code: string;
    joined: number;
    rewarded: number;
    monthsThisYear: number;
    qr: QrData;
    referrals: ReferralRow[];
  } | null;
  /** Cadeau de bienvenue du filleul (ADR 0154). */
  welcomeGift: WelcomeGift | null;
  /** « Mon équipe » (ADR 0240) : comptes utilisés et places ; absent pour un membre. */
  team?: { used: number; seats: number } | null;
  /** Place dans l'entreprise (ADR 0241) ; patron par défaut (exemples). */
  teamPosition?: TeamPosition;
};

/**
 * « Mon profil » sur le site (ADR 0131), comme dans l'application (ADR 0129). Lot 103 (F-247,
 * ADR 0445) : carte d'identité avec bandeau et badges, « Prochaine étape », cinq rubriques en
 * cartes (tuile de couleur et état coloré par ligne) et, à droite, la carte de visite « Nuit ».
 */
export function ProfileHubView({
  hub,
  example = false,
  shareTab,
}: {
  hub: ProfileHubData;
  /** Exemple (ADR 0184) : liens vers les pages d'exemples, les autres inactifs. */
  example?: boolean;
  /** Onglet de la carte de visite et du parrainage ouvert à l'arrivée. */
  shareTab?: "card" | "referral";
}) {
  const position = hub.teamPosition ?? "patron";
  const patron = position === "patron";
  const sections = SECTIONS.map((section) => ({
    ...section,
    rows: section.rows.filter((row) => {
      const permission = ROW_PERMISSION[row.key];
      return !permission || teamCan(position, permission);
    }),
  })).filter((section) => section.rows.length > 0);
  const statusLabel = hub.status === "valide" ? null : t.status[hub.status];
  const { percent, next } = hub.strength;
  const link = (href: string) => (example ? exampleHref(href) : href);
  const photo = (
    <ArtisanPhoto
      url={hub.avatarUrl}
      name={hub.name}
      className="size-20 rounded-full sm:size-24"
      initialsClassName="text-2xl"
    />
  );
  const share = Boolean(hub.card || hub.referral);
  const level = hub.statuses.grade;
  const column = (keys: readonly (keyof typeof t.sections)[]) =>
    sections
      .filter((section) => keys.includes(section.key))
      .map((section) => (
        <HubSection key={section.key} section={section} hub={hub} example={example} link={link} />
      ));
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-4 px-4 py-6 sm:px-6 sm:py-8">
        {/* Carte d'identité (lot 103, F-247, ADR 0445) : bandeau, photo, badges, deux gestes. */}
        <section
          aria-label={hub.name}
          className="overflow-hidden rounded-[1.625rem] border border-border bg-surface"
        >
          <div
            aria-hidden="true"
            className="h-20 bg-background sm:h-24"
            style={{
              backgroundImage:
                "radial-gradient(70% 160% at 10% 0%, #c9d6ff 0%, rgb(201 214 255 / 0) 70%), radial-gradient(50% 160% at 100% 0%, #ffe7c2 0%, rgb(255 231 194 / 0) 70%)",
            }}
          />
          <div className="-mt-10 flex flex-wrap items-end gap-4 px-5 pb-5 sm:-mt-12 sm:gap-5 sm:px-6">
            {example || !patron ? (
              <span className="shrink-0 rounded-full border-4 border-surface">{photo}</span>
            ) : (
              <Link
                href="/pro/onboarding/profil"
                aria-label={t.changePhoto}
                className="relative shrink-0 rounded-full border-4 border-surface focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
              >
                {photo}
                <span className="absolute right-0 bottom-0 flex size-7 items-center justify-center rounded-full border border-border bg-surface text-label">
                  <Camera aria-hidden="true" className="size-3.5" />
                </span>
              </Link>
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-1.5 pb-1">
              <h1 className="text-[1.75rem] leading-[1.05] sm:text-[2rem]">{hub.name}</h1>
              {(hub.company || hub.city) && (
                <p className="truncate text-[0.9rem] text-label">
                  {[hub.company, hub.city].filter(Boolean).join(" · ")}
                </p>
              )}
              <div className="flex flex-wrap gap-1.5">
                {hub.verified && <VerifiedBadge>{t.verified}</VerifiedBadge>}
                {statusLabel && <StatusBadge tone="warning">{statusLabel}</StatusBadge>}
                {hub.score && (
                  <span className="inline-flex items-center gap-1 rounded-chip bg-[#fef3c7] px-2.5 py-1 text-xs font-bold text-[#b45309]">
                    <Star aria-hidden="true" className="size-3.5" />
                    {t.score(hub.score.percent, hub.score.count)}
                  </span>
                )}
                {level && (
                  <span className="inline-flex items-center gap-1 rounded-chip bg-[#fef3c7] px-2.5 py-1 text-xs font-bold text-[#b45309]">
                    <Award aria-hidden="true" className="size-3.5" />
                    {level.text}
                  </span>
                )}
              </div>
            </div>
            {patron && (
              <div className="flex flex-wrap gap-2 pb-1">
                <ButtonLink
                  href={(link("/pro/profil") ?? "/pro/profil") as Route}
                  variant="secondary"
                  block={false}
                >
                  <Eye aria-hidden="true" className="size-4" />
                  {t.seeProfile}
                </ButtonLink>
                {link("/pro/cartes-de-visite") && (
                  <Link
                    href={link("/pro/cartes-de-visite") as Route}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-pill bg-foreground px-5 text-sm font-semibold text-surface hover:opacity-90 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                  >
                    <QrCode aria-hidden="true" className="size-4" />
                    {t.businessCard}
                  </Link>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Maquette du lot 37 : le cadeau du filleul en haut de « Mon profil ». */}
        {hub.welcomeGift && <WelcomeGiftCard gift={hub.welcomeGift} />}

        {patron && (
          <Strength percent={percent} next={next} href={next ? link(TIP_HREF[next]) : null} />
        )}

        <div
          className={`grid items-start gap-4 md:grid-cols-2 ${share ? "xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_19.5rem]" : ""}`}
        >
          <div className="flex min-w-0 flex-col gap-4">
            {column(["profile", "compliance", "account"])}
          </div>
          <div className="flex min-w-0 flex-col gap-4">{column(["company", "money"])}</div>
          {share && (
            <div className="flex min-w-0 flex-col gap-4 md:col-span-2 xl:col-span-1">
              <ShareCard
                initialTab={shareTab}
                card={
                  hub.card
                    ? {
                        ...hub.card,
                        name: hub.name,
                        company: hub.company,
                        city: hub.city,
                        avatarUrl: hub.avatarUrl,
                        verified: hub.verified,
                        score: hub.score,
                      }
                    : null
                }
                referral={hub.referral}
              />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function HubSection({
  section,
  hub,
  example,
  link,
}: {
  section: { key: keyof typeof t.sections; rows: Row[] };
  hub: ProfileHubData;
  example: boolean;
  link: (href: string) => string | null;
}) {
  return (
    <section
      aria-labelledby={`hub-${section.key}`}
      className="rounded-card border border-border bg-surface px-4 pt-4 pb-1.5 shadow-card sm:px-[1.125rem]"
    >
      <h2 id={`hub-${section.key}`} className="pb-2 font-sans text-[0.97rem] font-semibold">
        {t.sections[section.key]}
      </h2>
      <ul>
        {section.rows
          .filter((row) => !(example && row.key === "examples"))
          .filter((row) => row.key !== "team" || Boolean(hub.team))
          .map((row) => (
            <HubLine
              key={row.key}
              row={row}
              iconTone={ROW_TONE[row.key]}
              href={link(row.href)}
              status={statusOf(row.key, hub)}
            />
          ))}
      </ul>
    </section>
  );
}

function statusOf(key: RowKey, hub: ProfileHubData): HubLineStatus {
  if (key === "team") {
    if (!hub.team) return null;
    return hub.team.seats > 1
      ? { text: t.values.team(hub.team.used, hub.team.seats), tone: "neutral" }
      : { text: t.values.teamNotIncluded, tone: "neutral" };
  }
  if (key === "subscription") {
    return hub.subscriptionActive
      ? { text: t.values.subscriptionActive, tone: "success" }
      : { text: t.values.subscriptionToChoose, tone: "warning" };
  }
  if (
    key === "businessCards" ||
    key === "invoices" ||
    key === "identity" ||
    key === "notifications" ||
    key === "help" ||
    key === "examples"
  ) {
    return null;
  }
  return hub.statuses[key];
}

function Strength({
  percent,
  next,
  href,
}: {
  percent: number;
  next: ProfileTip | null;
  href: string | null;
}) {
  const done = percent >= 100;
  const title = next ? t.strength(percent) : t.complete;
  const hint = next ? t.tips[next] : t.completeHint;
  // « Prochaine étape » (lot 103) : anneau, conseil et un seul bouton, sur un dégradé doux.
  return (
    <section
      aria-label={t.nextStep}
      className={`flex flex-col gap-4 rounded-[1.375rem] px-5 py-4 sm:flex-row sm:items-center sm:justify-between ${done ? "bg-success-soft" : "bg-[linear-gradient(90deg,var(--color-primary-soft),#f3efff)]"}`}
    >
      <div className="flex items-center gap-4">
        <Ring
          share={Math.min(percent, 100) / 100}
          label={`${percent}%`}
          color={done ? "var(--color-success)" : "var(--color-primary)"}
          size={54}
          stroke={5}
        />
        <span className="flex min-w-0 flex-col gap-0.5">
          {next && (
            <span className="text-xs font-bold tracking-[0.08em] text-primary-strong uppercase">
              {t.nextStep}
            </span>
          )}
          <span className="font-semibold">{title}</span>
          <span className="text-[0.84rem] text-label">{hint}</span>
        </span>
      </div>
      {next && href && (
        <ButtonLink href={href as Route} block={false} className="max-sm:w-full">
          {fr.pro.publicProfile.tips[next].action}
        </ButtonLink>
      )}
    </section>
  );
}

function HubLine({
  row,
  href,
  status,
  iconTone,
}: {
  row: Row;
  iconTone: string;
  /** Null dans les exemples quand la rubrique n'a pas de page d'exemple. */
  href: string | null;
  status: HubLineStatus;
}) {
  const label = t.rows[row.key];
  const content = (
    <>
      <span
        aria-hidden="true"
        className={`flex size-9 shrink-0 items-center justify-center rounded-[0.7rem] ${iconTone}`}
      >
        <row.icon aria-hidden="true" className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1 text-[0.9rem] font-medium">{label}</span>
      {status &&
        (row.key === "grade" ? (
          <span className="rounded-chip bg-[#fef3c7] px-2.5 py-1 text-xs font-bold whitespace-nowrap text-[#b45309]">
            {status.text}
          </span>
        ) : (
          <SheetChip tone={CHIP_TONE[status.tone]}>{status.text}</SheetChip>
        ))}
    </>
  );
  const line = "-mx-2 flex min-h-[3.25rem] items-center gap-3 rounded-xl px-2 py-2";
  return (
    <li className="border-t border-border">
      {href ? (
        <Link
          href={href as Route}
          aria-label={status ? `${label}, ${status.text}` : label}
          className={`${line} transition-colors hover:bg-background focus-visible:bg-background focus-visible:outline-none`}
        >
          {content}
          <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </Link>
      ) : (
        <div className={line}>{content}</div>
      )}
    </li>
  );
}
