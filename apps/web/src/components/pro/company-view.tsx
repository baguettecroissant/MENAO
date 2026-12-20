import type {
  CompanyDocumentLine,
  EInvoiceConnectionView,
  MonitoredDocumentType,
} from "@menao/core";
import type { WelcomeGift } from "@menao/validation";
import {
  BadgeCheck,
  Building2,
  Check,
  ChevronRight,
  FileCheck2,
  Image as ImageIcon,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  UserPlus,
  Send,
  Wallet,
  Euro,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Ring } from "@/components/pro/live/live-kit";
import { ButtonLink, StatusBadge, VerifiedBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { HubLineStatus } from "@/lib/artisan/profile-hub";
import { formatDay } from "@/lib/format";
import { settingsHref } from "@/lib/artisan/settings-paths";
import { CompanyEInvoice } from "./company-einvoice";
import { CompanyIbanLine } from "./company-iban";
import { CompanyVatCard, type CompanyVat } from "./company-vat";
import { exampleHref } from "./examples";
import { SheetChip } from "./sheet";
import { WelcomeGiftCard } from "./welcome-gift-card";

const t = fr.pro.company;
const rows = fr.pro.hub.rows;
const home = fr.proLive.home;
const euros = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** Tuiles de couleur des lignes, comme « Mon profil » (lot 103, ADR 0445). */
const TILE = {
  blue: "bg-primary-soft text-primary-strong",
  green: "bg-success-soft text-success",
  orange: "bg-[#ffedd5] text-[#c2410c]",
  violet: "bg-[#efe8ff] text-[#7c3aed]",
};

export type CompanyData = {
  /** Nom commercial, sinon raison sociale. */
  name: string;
  owner: string | null;
  /** Chef d'équipe ou ouvrier : sous-titre de l'entreprise où il travaille (F-267). */
  member?: boolean;
  legalForm: string | null;
  city: string | null;
  siret: string | null;
  logoUrl: string | null;
  verified: boolean;
  /** Décennale et RC Pro validées, sans échéance proche. */
  insured: boolean;
  planName: string | null;
  canEditLogo: boolean;
  renewal: { type: MonitoredDocumentType; dateFin: string; daysLeft: number } | null;
  /** Cartes selon la place dans l'équipe (ADR 0241) : null si elle n'y a pas droit. */
  activity: { company: HubLineStatus; trades: HubLineStatus; zone: HubLineStatus } | null;
  documents: CompanyDocumentLine[] | null;
  charter: HubLineStatus;
  payments: HubLineStatus;
  moneySettings: boolean;
  /** « Envoi au comptable » (droit « accounting », ADR 0241) ; absent sur l'exemple. */
  accountant?: boolean;
  /** IBAN facultatif (lot 113) : responsable seulement ; undefined ou absent pour l'équipe. */
  iban?: { value: string | null } | null;
  plan: {
    name: string | null;
    status: { label: string; short: string } | null;
    healthy: boolean;
    monthlyCents: number | null;
    perks: string[];
    voice: { used: number; included: number; ratio: number; topUp: number } | null;
  } | null;
  team: { used: number; seats: number } | null;
  welcomeGift: WelcomeGift | null;
  /** « Ma TVA et mes factures » (lot 118, ADR 0502) : absent sur l'exemple. */
  vat?: CompanyVat | null;
  /**
   * Bloc « Facture électronique » (lot 120, ADR 0504) : responsable seulement ; absent pour
   * l'équipe et sur l'exemple.
   */
  einvoice?: EInvoiceConnectionView | null;
};

const CHIP_TONE = {
  success: "success",
  warning: "warning",
  danger: "danger",
  neutral: "neutral",
} as const;

/**
 * « Mon entreprise » (lot 104, F-249, ADR 0447) : tout ce qui ne se voit pas sur la fiche
 * publique, en règle d'un coup d'œil. L'entreprise en tête (logo, forme, ville, SIRET, badges),
 * une seule alerte d'échéance, puis l'activité, le dossier, l'argent, la formule et l'équipe.
 * Rien de la fiche publique (dans Ma vitrine) ni du compte de connexion (menu du compte).
 */
export function CompanyView({
  company,
  example = false,
  notice = null,
}: {
  company: CompanyData;
  /** Réglage tout juste enregistré (« Zone enregistrée. », F-332, ADR 0515). */
  notice?: string | null;
  /** Exemple (ADR 0184) : liens vers les pages d'exemples, les autres inactifs. */
  example?: boolean;
}) {
  const link = (href: string) => (example ? exampleHref(href) : href);
  const details = [
    company.owner,
    company.legalForm,
    company.city,
    company.siret
      ? t.siret(company.siret.replace(/^(\d{3})(\d{3})(\d{3})(\d{5})$/, "$1 $2 $3 $4"))
      : null,
  ].filter(Boolean);
  const left: ReactNode[] = [];
  const middle: ReactNode[] = [];
  if (company.activity) {
    left.push(
      <Card key="activite" id="activite" title={t.activity.title} hint={t.activity.hint}>
        <Line
          icon={Building2}
          tone={TILE.blue}
          label={rows.company}
          status={company.activity.company}
          href={link(settingsHref("entreprise"))}
        />
        <Line
          icon={Wrench}
          tone={TILE.orange}
          label={rows.trades}
          status={company.activity.trades}
          href={link(settingsHref("metiers"))}
        />
        <Line
          icon={MapPin}
          tone={TILE.green}
          label={rows.zone}
          status={company.activity.zone}
          href={link(settingsHref("zone"))}
        />
      </Card>,
    );
  }
  if (company.payments || company.moneySettings || company.accountant || company.iban) {
    left.push(
      <Card key="paye" id="paye" title={t.money.title} hint={t.money.hint}>
        {company.payments && (
          <Line
            icon={Euro}
            tone={TILE.green}
            label={t.money.online}
            hint={t.money.onlineHint}
            status={company.payments}
            href={link(settingsHref("paiements"))}
          />
        )}
        {company.iban && <CompanyIbanLine iban={company.iban.value} example={example} />}
        {/* Grand rangement (F-332, ADR 0515) : les réglages eux-mêmes, plus la rubrique Argent. */}
        {company.moneySettings && (
          <Line
            icon={Wallet}
            tone={TILE.blue}
            label={t.money.settings}
            status={null}
            href={link("/pro/devis/reglages")}
          />
        )}
        {company.accountant && (
          <Line
            icon={Send}
            tone={TILE.violet}
            label={t.money.accountant}
            status={null}
            href={link("/pro/comptable")}
          />
        )}
      </Card>,
    );
  }
  if (company.documents) {
    middle.push(
      <Card key="dossier" id="dossier" title={t.compliance.title} hint={t.compliance.hint}>
        {company.documents.map((doc) => (
          <Line
            key={doc.type}
            icon={doc.state === "ok" || doc.state === "registry" ? ShieldCheck : FileCheck2}
            tone={
              doc.state === "ok" || doc.state === "registry"
                ? TILE.green
                : doc.state === "inReview"
                  ? TILE.blue
                  : TILE.orange
            }
            label={t.compliance.names[doc.type] ?? doc.type}
            status={documentStatus(doc)}
            href={link(settingsHref("documents"))}
          />
        ))}
        {company.charter && (
          <Line
            icon={BadgeCheck}
            tone={TILE.blue}
            label={rows.charter}
            status={company.charter}
            href={link(settingsHref("charte"))}
          />
        )}
      </Card>,
    );
  }
  if (company.team) middle.push(<TeamCard key="equipe" team={company.team} link={link} />);

  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-4 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-col gap-1.5 pb-1">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
          <p className="text-base text-label">{company.member ? t.introMember : t.intro}</p>
          {notice && (
            <p role="status" className="text-[0.8125rem] font-medium text-success">
              {notice}
            </p>
          )}
        </div>

        {/* L'entreprise, pas la personne : logo, nom, forme, ville, SIRET et trois badges. */}
        <section
          aria-label={company.name}
          className="flex flex-wrap items-center gap-5 rounded-[1.625rem] border border-border bg-surface px-5 py-5 sm:px-6"
        >
          <Logo url={company.logoUrl} name={company.name} />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <h2 className="text-[1.75rem] leading-[1.05] sm:text-[1.875rem]">{company.name}</h2>
            {details.length > 0 && (
              <p className="text-[0.9rem] text-label">{details.join(" · ")}</p>
            )}
            <div className="flex flex-wrap gap-1.5">
              {company.verified && <VerifiedBadge>{t.verified}</VerifiedBadge>}
              {company.insured && <VerifiedBadge>{t.insured}</VerifiedBadge>}
              {company.planName && (
                <span className="inline-flex items-center rounded-chip bg-[#fef3c7] px-2.5 py-1 text-xs font-bold text-[#b45309]">
                  {t.plan(company.planName)}
                </span>
              )}
            </div>
          </div>
          {/* Un seul logo, « Logo de l'entreprise » (F-332, ADR 0515). */}
          {company.canEditLogo && link(settingsHref("logo")) && (
            <ButtonLink href={settingsHref("logo")} variant="secondary" block={false}>
              <ImageIcon aria-hidden="true" className="size-4" />
              {rows.logo}
            </ButtonLink>
          )}
        </section>

        {company.vat && <CompanyVatCard vat={company.vat} example={example} />}

        {company.einvoice && !example && (
          <CompanyEInvoice einvoice={company.einvoice} vat={company.vat ?? null} />
        )}

        {company.welcomeGift && <WelcomeGiftCard gift={company.welcomeGift} />}

        {company.renewal && (
          <RenewalAlert renewal={company.renewal} href={link(settingsHref("documents"))} />
        )}

        <div
          className={`grid items-start gap-4 md:grid-cols-2 ${company.plan ? "xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_20rem]" : ""}`}
        >
          <div className="flex min-w-0 flex-col gap-4">{left}</div>
          <div className="flex min-w-0 flex-col gap-4">{middle}</div>
          {company.plan && (
            <div className="flex min-w-0 flex-col gap-4 md:col-span-2 xl:col-span-1">
              <PlanCard plan={company.plan} link={link} />
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function documentStatus(doc: CompanyDocumentLine): HubLineStatus {
  const c = t.compliance;
  switch (doc.state) {
    case "ok":
      return {
        text: doc.dateFin ? c.until(formatDay(doc.dateFin)) : c.verified,
        tone: "success",
      };
    case "registry":
      return { text: c.registry, tone: "success" };
    case "renew":
    case "expired":
      return {
        text: c.expiresIn(doc.daysLeft ?? -1),
        tone: doc.state === "expired" ? "danger" : "warning",
      };
    case "inReview":
      return { text: c.inReview, tone: "neutral" };
    case "refused":
      return { text: c.refused, tone: "danger" };
    default:
      return { text: c.missing, tone: "warning" };
  }
}

function Logo({ url, name }: { url: string | null; name: string }) {
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- URL signée, sans optimisation payante (règle 13).
      <img
        src={url}
        alt=""
        className="size-20 shrink-0 rounded-[1.375rem] border border-border bg-surface object-contain p-1.5 sm:size-[5.25rem]"
      />
    );
  }
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 3)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "·";
  return (
    <span
      aria-hidden="true"
      className="font-display flex size-20 shrink-0 items-center justify-center rounded-[1.375rem] bg-[linear-gradient(135deg,#1f2a44,#4869f6)] text-2xl font-extrabold text-white sm:size-[5.25rem]"
    >
      {initials}
    </span>
  );
}

function RenewalAlert({
  renewal,
  href,
}: {
  renewal: NonNullable<CompanyData["renewal"]>;
  href: string | null;
}) {
  const name = home.documentNames[renewal.type] ?? renewal.type;
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-4 rounded-[1.25rem] border border-[#fdba74] bg-[#ffedd5] px-4 py-3.5 sm:px-5"
    >
      <span
        aria-hidden="true"
        className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#c2410c] text-white"
      >
        <ShieldAlert className="size-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold">{home.documentAlert(name, renewal.daysLeft)}</span>
        <span className="text-[0.84rem] text-label">
          {home.documentAlertText(formatDay(renewal.dateFin), renewal.daysLeft < 0)}
        </span>
      </span>
      {href && (
        <Link
          href={href as Route}
          className="inline-flex min-h-10 items-center rounded-pill bg-[#c2410c] px-4 text-sm font-semibold text-white hover:opacity-90 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
        >
          {home.documentAction}
        </Link>
      )}
    </div>
  );
}

function Card({
  id,
  title,
  hint,
  children,
}: {
  id: string;
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`entreprise-${id}`}
      className="rounded-card border border-border bg-surface px-4 pt-4 pb-1.5 shadow-card sm:px-[1.125rem]"
    >
      <h2 id={`entreprise-${id}`} className="font-sans text-base font-semibold">
        {title}
      </h2>
      <p className="pb-2 text-[0.8125rem] text-muted-foreground">{hint}</p>
      <ul>{children}</ul>
    </section>
  );
}

function Line({
  icon: Icon,
  tone,
  label,
  hint,
  status,
  href,
}: {
  icon: LucideIcon;
  tone: string;
  label: string;
  hint?: string;
  status: HubLineStatus;
  href: string | null;
}) {
  const content = (
    <>
      <span
        aria-hidden="true"
        className={`flex size-9 shrink-0 items-center justify-center rounded-[0.7rem] ${tone}`}
      >
        <Icon className="size-[18px]" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-[0.9rem] font-medium">{label}</span>
        {hint && <span className="text-[0.78rem] text-muted-foreground">{hint}</span>}
      </span>
      {status && <SheetChip tone={CHIP_TONE[status.tone]}>{status.text}</SheetChip>}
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

function PlanCard({
  plan,
  link,
}: {
  plan: NonNullable<CompanyData["plan"]>;
  link: (href: string) => string | null;
}) {
  const p = t.planCard;
  const minutes = fr.pro.onboarding.plans.agents;
  const formula = link(settingsHref("formule"));
  return (
    <section
      aria-labelledby="entreprise-formule"
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-[1.125rem] shadow-card"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="entreprise-formule" className="font-sans text-base font-semibold">
          {p.title}
        </h2>
        {plan.status && (
          <StatusBadge tone={plan.healthy ? "success" : "danger"}>{plan.status.short}</StatusBadge>
        )}
      </div>
      {plan.name ? (
        <>
          <div className="flex flex-col gap-1">
            <p className="font-display text-[1.875rem] leading-none font-bold tracking-tight">
              {plan.name}
            </p>
            {plan.status && (
              <p className={`text-[0.84rem] ${plan.healthy ? "text-label" : "text-danger"}`}>
                {plan.status.label}
              </p>
            )}
            {plan.monthlyCents !== null && (
              <p className="text-[0.84rem] text-label">
                {p.price(euros.format(plan.monthlyCents / 100))}
              </p>
            )}
          </div>
          {plan.voice && (
            <div className="flex items-center gap-3.5 rounded-2xl bg-background px-3.5 py-3">
              <Ring
                share={plan.voice.ratio}
                color={plan.voice.ratio >= 0.8 ? "var(--color-warning)" : "#db2777"}
                size={52}
                stroke={5}
              />
              <span className="flex flex-col">
                <span className="font-semibold tabular-nums">
                  {plan.voice.used} {minutes.minutesOf(plan.voice.included)}
                </span>
                <span className="text-[0.78rem] text-muted-foreground">{minutes.minutesTitle}</span>
                {plan.voice.topUp > 0 && (
                  <span className="text-[0.78rem] text-muted-foreground">
                    {minutes.minutesTopUp(plan.voice.topUp)}
                  </span>
                )}
              </span>
            </div>
          )}
          {plan.perks.length > 0 && (
            <ul className="flex flex-col gap-1.5 text-[0.84rem]">
              {plan.perks.map((perk) => (
                <li key={perk} className="flex items-start gap-2">
                  <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                  {perk}
                </li>
              ))}
            </ul>
          )}
          {formula && (
            <ButtonLink
              href={formula as Route}
              variant="secondary"
              block={false}
              className="self-start"
            >
              {p.see}
            </ButtonLink>
          )}
        </>
      ) : (
        <>
          <p className="text-[0.9rem] text-label">{p.none}</p>
          {formula && (
            <ButtonLink href={formula as Route} block={false} className="self-start">
              {p.choose}
            </ButtonLink>
          )}
        </>
      )}
    </section>
  );
}

function TeamCard({
  team,
  link,
}: {
  team: NonNullable<CompanyData["team"]>;
  link: (href: string) => string | null;
}) {
  const tm = fr.pro.team;
  const included = team.seats > 1;
  const href = included ? link("/pro/equipe") : link(settingsHref("formule"));
  return (
    <section
      aria-labelledby="entreprise-equipe"
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-[1.125rem] shadow-card"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 id="entreprise-equipe" className="font-sans text-base font-semibold">
          {tm.title}
        </h2>
        {included && (
          <span className="text-[0.8125rem] text-muted-foreground">
            {tm.seatsValue(team.used, team.seats)}
          </span>
        )}
      </div>
      <p className="text-[0.84rem] text-label">{included ? tm.workerNote : tm.notIncluded.text}</p>
      {href && (
        <ButtonLink href={href as Route} variant="secondary" block={false} className="self-start">
          {included ? (
            <>
              <UserPlus aria-hidden="true" className="size-4" />
              {t.teamCard.invite}
            </>
          ) : (
            tm.notIncluded.cta
          )}
        </ButtonLink>
      )}
    </section>
  );
}
