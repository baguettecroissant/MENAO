import {
  companyInitials,
  isDocumentInOrder,
  nextDocumentExpiry,
  sireneDisplayName,
  type CompanyDocumentLine,
  type EInvoiceConnectionView,
  type MonitoredDocumentType,
} from "@menao/core";
import type { WelcomeGift } from "@menao/validation";
import {
  BadgeCheck,
  Building2,
  Check,
  CreditCard,
  FileCheck2,
  FileClock,
  FileCog,
  FileText,
  Image as ImageIcon,
  MapPin,
  PackageOpen,
  Phone,
  Send,
  Star,
  Users,
  Wrench,
} from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { EnamelPlate } from "@/components/objects/enamel-plate";
import { RealObject } from "@/components/objects/objects";
import { useAssistant } from "@/components/pro/assistant";
import { ButtonLink, StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { HubLineStatus } from "@/lib/artisan/profile-hub";
import { settingsHref } from "@/lib/artisan/settings-paths";
import { formatDay } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { CompanyEInvoice } from "./company-einvoice";
import { CompanyIbanLine } from "./company-iban";
import { CompanyVatFold, type CompanyVat } from "./company-vat";
import { exampleHref } from "./examples";
import { FoldLine, FoldRow, FoldSection } from "./fold";
import { WelcomeGiftCard, WelcomeGiftFold } from "./welcome-gift-card";

const t = fr.pro.company;
const rows = fr.pro.hub.rows;
const home = fr.proLive.home;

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
  canEditLogo: boolean;
  renewal: { type: MonitoredDocumentType; dateFin: string; daysLeft: number } | null;
  /** Rubriques selon la place dans l'équipe (ADR 0241) : null si elle n'y a pas droit. */
  activity: {
    company: HubLineStatus;
    trades: HubLineStatus;
    /** « Plombier, carreleur ». */
    tradeNames: string | null;
    /** Absent : logiciel seul, sans zone d'intervention (F-515). */
    zone?: HubLineStatus;
    /** « 25 km autour de Nice » : zone en rayon seulement. */
    zoneArea: string | null;
  } | null;
  documents: CompanyDocumentLine[] | null;
  charter: HubLineStatus;
  payments: HubLineStatus;
  /** Échéancier habituel, en résumé des réglages de devis ; null sans le droit « money ». */
  schedule: { deposit: number; start: number } | null;
  /** « Envoi au comptable » (droit « accounting », ADR 0241) : son résumé ; null sans ce droit. */
  accountant?: string | null;
  /** IBAN facultatif (lot 113) : responsable seulement ; undefined ou absent pour l'équipe. */
  iban?: { value: string | null } | null;
  plan: {
    name: string | null;
    status: string | null;
    healthy: boolean;
    voice: { used: number; included: number; ratio: number; topUp: number } | null;
  } | null;
  team: { used: number; seats: number } | null;
  welcomeGift: WelcomeGift | null;
  /** « TVA et mentions des factures » (lot 118, ADR 0502) : absent sur l'exemple. */
  vat?: CompanyVat | null;
  /**
   * « Facture électronique » (lot 120, ADR 0504) : responsable seulement ; absent pour l'équipe
   * et sur l'exemple.
   */
  einvoice?: EInvoiceConnectionView | null;
};

const ATTENTION = {
  success: "",
  neutral: "",
  warning: "font-medium text-warning",
  danger: "font-medium text-danger",
} as const;

type LinkTo = (href: string) => string | null;

/**
 * « Mon entreprise » (lot 104, ADR 0447 ; F-454, ADR 0616) : tout ce qui ne se voit pas sur la
 * fiche publique, en quatre groupes de lignes. Une ligne dit où l'on en est, en couleur seulement
 * si elle attend un geste ; le détail et les réglages sont à un toucher, sur leur page ou sur place.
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
  const link: LinkTo = (href) => (example ? exampleHref(href) : href);
  const gift = company.welcomeGift;
  const logoHref = company.canEditLogo ? link(settingsHref("logo")) : null;
  const { activity, plan, team } = company;
  return (
    // Largeur mesurée sur la page, menu déduit : sur iPad debout, les groupes passent l'un sous l'autre.
    <main className="@container flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 pt-5 pb-10 max-lg:pt-16 sm:px-6 lg:@2xl:pt-8">
        <header className="flex flex-wrap items-center gap-x-5 gap-y-4 @2xl:gap-x-6">
          <Logo url={company.logoUrl} name={company.name} />
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h1 data-clear className="text-[1.75rem] leading-[1.05] @2xl:text-[2.5rem]">
              {company.name}
            </h1>
            <Identity company={company} />
          </div>
          {(company.verified || logoHref) && (
            <div className="hidden items-center gap-4 @2xl:flex">
              {company.verified && (
                <span className="hidden @4xl:block">
                  <StatusBadge tone="success">
                    <Check aria-hidden="true" className="size-3.5" />
                    {t.verified}
                  </StatusBadge>
                </span>
              )}
              {logoHref && (
                <ButtonLink href={logoHref as AnyRoute} variant="secondary" block={false}>
                  <ImageIcon aria-hidden="true" className="size-4" />
                  {rows.logo}
                </ButtonLink>
              )}
            </div>
          )}
        </header>
        {notice && (
          <p role="status" className="text-sm font-medium text-success">
            {notice}
          </p>
        )}
        {gift?.status === "a_choisir" && <WelcomeGiftCard gift={gift} />}
        {company.renewal && (
          <RenewalAlert renewal={company.renewal} href={link(settingsHref("documents"))} />
        )}

        {/* Deux colonnes sur ordinateur ; à la suite, dans l'ordre d'utilité, sur téléphone. */}
        <div className="flex flex-col gap-6 @4xl:grid @4xl:grid-cols-2 @4xl:items-start">
          <div className="contents @4xl:flex @4xl:flex-col @4xl:gap-7">
            {company.documents && (
              <Papers
                documents={company.documents}
                charter={company.charter}
                renewal={company.renewal}
                link={link}
              />
            )}
            {activity && (
              <FoldSection id="entreprise-activite" title={t.activity.title} className="order-3">
                <Row
                  icon={Building2}
                  title={rows.company}
                  detail={summary(
                    activity.company,
                    [company.legalForm, sireneDisplayName(company.city)]
                      .filter(Boolean)
                      .join(" · "),
                  )}
                  href={link(settingsHref("entreprise"))}
                />
                {logoHref && (
                  // Sur ordinateur, le bouton d'en haut.
                  <div className="@2xl:hidden">
                    <Row
                      icon={ImageIcon}
                      title={rows.logo}
                      detail={company.logoUrl ? fr.pro.hub.values.logoAdded : t.money.ibanMissing}
                      href={logoHref}
                    />
                  </div>
                )}
                <Row
                  icon={Wrench}
                  title={rows.trades}
                  detail={summary(activity.trades, activity.tradeNames)}
                  href={link(settingsHref("metiers"))}
                />
                {activity.zone !== undefined && (
                  <Row
                    icon={MapPin}
                    title={rows.zone}
                    detail={summary(activity.zone, activity.zoneArea)}
                    href={link(settingsHref("zone"))}
                  />
                )}
              </FoldSection>
            )}
          </div>
          <div className="contents @4xl:flex @4xl:flex-col @4xl:gap-7">
            {(company.payments ||
              company.iban ||
              company.vat ||
              company.schedule ||
              company.accountant) && (
              <FoldSection id="entreprise-paye" title={t.money.title} className="order-2">
                {company.payments && (
                  <Row
                    icon={CreditCard}
                    title={t.money.online}
                    detail={summary(company.payments, t.money.onlineOn)}
                    href={link(settingsHref("paiements"))}
                  />
                )}
                {company.iban && <CompanyIbanLine iban={company.iban.value} example={example} />}
                {company.vat && <CompanyVatFold vat={company.vat} example={example} />}
                {/* Grand rangement (F-332, ADR 0515) : les réglages eux-mêmes, plus la rubrique Argent. */}
                {company.schedule && (
                  <Row
                    icon={FileCog}
                    title={t.money.settings}
                    detail={t.money.schedule(company.schedule.deposit, company.schedule.start)}
                    href={link("/pro/devis/reglages")}
                  />
                )}
                {company.schedule && (
                  <Row
                    icon={PackageOpen}
                    title={fr.pro.reprise.title}
                    detail={fr.pro.reprise.text}
                    href={link("/pro/reprise")}
                  />
                )}
                {company.accountant && (
                  <Row
                    icon={Send}
                    title={t.money.accountant}
                    detail={company.accountant}
                    href={link("/pro/comptable")}
                  />
                )}
              </FoldSection>
            )}
            {(plan || team || company.einvoice) && (
              <FoldSection id="entreprise-formule" title={t.planTeam.title} className="order-4">
                {plan && <Plan plan={plan} link={link} />}
                {team && <Team team={team} link={link} />}
                {company.einvoice && !example && (
                  <CompanyEInvoice einvoice={company.einvoice} vat={company.vat ?? null} />
                )}
                {gift && gift.status !== "a_choisir" && <WelcomeGiftFold gift={gift} />}
              </FoldSection>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

/** Une ligne vers sa page ; sans page (exemples), la même sans flèche. */
function Row({ href, ...line }: ComponentProps<typeof FoldLine> & { href: string | null }) {
  return href ? <FoldRow {...line} href={href} /> : <FoldLine {...line} />;
}

/** Résumé d'une ligne : en règle, ce qu'elle contient ; sinon ce qui manque, en couleur. */
function summary(status: HubLineStatus, whenFine: string | null): ReactNode {
  if (!status) return whenFine;
  if (status.tone === "warning" || status.tone === "danger") {
    return <span className={ATTENTION[status.tone]}>{status.text}</span>;
  }
  return whenFine || status.text;
}

/** Sous le nom : le gérant et le SIRET ; « Entreprise vérifiée » y passe quand la place manque. */
function Identity({ company }: { company: CompanyData }) {
  const details = [
    company.owner,
    company.siret
      ? t.siret(company.siret.replace(/^(\d{3})(\d{3})(\d{3})(\d{5})$/, "$1 $2 $3 $4"))
      : null,
  ].filter(Boolean);
  if (company.member) return <p className="text-label">{t.introMember}</p>;
  return (
    <>
      {company.verified && (
        <p className="flex items-center gap-1.5 text-[0.9375rem] font-medium text-success @4xl:hidden">
          <Check aria-hidden="true" className="size-4 shrink-0" />
          {t.verified}
        </p>
      )}
      {details.length > 0 && (
        <p className={`text-label ${company.verified ? "hidden @2xl:block" : ""}`}>
          {details.join(" · ")}
        </p>
      )}
    </>
  );
}

/**
 * Les papiers : une ligne « Tout est à jour » avec la prochaine échéance, puis ce qui est vérifié.
 * Une pièce qui attend un geste a sa propre ligne, au-dessus.
 */
function Papers({
  documents,
  charter,
  renewal,
  link,
}: {
  documents: CompanyDocumentLine[];
  charter: HubLineStatus;
  renewal: CompanyData["renewal"];
  link: LinkTo;
}) {
  const p = t.papers;
  const href = link(settingsHref("documents"));
  const inOrder = documents.filter(isDocumentInOrder);
  const waiting = documents.filter((doc) => !isDocumentInOrder(doc) && doc.type !== renewal?.type);
  const allGood = inOrder.length === documents.length;
  const next = allGood ? nextDocumentExpiry(documents) : null;
  const names = inOrder
    .filter((doc) => doc.type !== next?.type)
    .map((doc) => p.short[doc.type] ?? doc.type)
    .join(", ");
  return (
    <FoldSection id="entreprise-papiers" title={p.title} className="order-1">
      {allGood && (
        <Row
          icon={FileCheck2}
          title={p.allGood}
          detail={next && p.next(p.short[next.type] ?? next.type, formatDay(next.dateFin))}
          href={href}
        />
      )}
      {waiting.map((doc) => (
        <Row
          key={doc.type}
          icon={FileClock}
          title={t.compliance.names[doc.type] ?? doc.type}
          detail={summary(documentStatus(doc), null)}
          href={href}
        />
      ))}
      {names && (
        <Row
          icon={FileText}
          title={names.charAt(0).toUpperCase() + names.slice(1)}
          detail={p.verified(inOrder.length)}
          href={href}
        />
      )}
      {charter && (
        <Row
          icon={BadgeCheck}
          title={rows.charter}
          detail={summary(charter, null)}
          href={link(settingsHref("charte"))}
        />
      )}
    </FoldSection>
  );
}

/** Pièce qui attend un geste. */
function documentStatus(doc: CompanyDocumentLine): HubLineStatus {
  const c = t.compliance;
  // Un renouvellement refusé passe avant l'échéance : c'est lui qu'il faut redéposer.
  if (doc.replacement === "refuse") return { text: t.papers.replacement.refuse, tone: "danger" };
  switch (doc.state) {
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

function Plan({ plan, link }: { plan: NonNullable<CompanyData["plan"]>; link: LinkTo }) {
  const p = t.planTeam;
  const assistant = useAssistant();
  const { voice } = plan;
  return (
    <>
      <Row
        icon={Star}
        title={plan.name ? p.plan(plan.name) : p.planNone}
        detail={
          plan.name ? (
            <span className={plan.healthy ? "" : ATTENTION.danger}>{plan.status}</span>
          ) : (
            <span className={ATTENTION.warning}>{p.none}</span>
          )
        }
        href={link(settingsHref("formule"))}
      />
      {voice && (
        <Row
          icon={Phone}
          title={p.minutes(assistant.name)}
          detail={
            <span className={voice.ratio >= 0.8 ? ATTENTION.warning : ""}>
              {p.minutesOf(voice.used, voice.included)}
              {voice.topUp > 0 && ` · ${p.minutesTopUp(voice.topUp)}`}
            </span>
          }
          href={link(settingsHref("formule", "#minutes-voix"))}
        />
      )}
    </>
  );
}

/** Mon équipe ; une formule à un seul compte dit où elle est comprise. */
function Team({ team, link }: { team: NonNullable<CompanyData["team"]>; link: LinkTo }) {
  const included = team.seats > 1;
  return (
    <Row
      icon={Users}
      title={fr.pro.team.title}
      detail={
        included ? t.planTeam.seats(team.used, team.seats) : fr.pro.hub.values.teamNotIncluded
      }
      href={included ? link("/pro/equipe") : link(settingsHref("formule"))}
    />
  );
}

function Logo({ url, name }: { url: string | null; name: string }) {
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- URL signée, sans optimisation payante (règle 13).
      <img
        src={url}
        alt=""
        className="size-16 shrink-0 rounded-[1.125rem] border border-border bg-surface object-contain p-1.5 @2xl:size-20"
      />
    );
  }
  const initials = companyInitials(name, 3) || "·";
  return <EnamelPlate text={initials} className="w-20 shrink-0 @2xl:w-28" />;
}

/** La chose à faire d'abord : une pièce qui expire, avec le seul bouton plein de la page. */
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
      className="flex flex-wrap items-center gap-4 rounded-card border border-warning/25 bg-warning-soft p-4 @2xl:flex-nowrap @2xl:px-6"
    >
      <RealObject name="attestation" className="size-14" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-semibold">{home.documentAlert(name, renewal.daysLeft)}</span>
        <span className="text-sm text-label">
          {home.documentAlertText(formatDay(renewal.dateFin), renewal.daysLeft < 0)}
        </span>
      </span>
      {href && (
        <ButtonLink href={href as AnyRoute} className="@2xl:w-auto">
          {home.documentAction}
        </ButtonLink>
      )}
    </div>
  );
}
