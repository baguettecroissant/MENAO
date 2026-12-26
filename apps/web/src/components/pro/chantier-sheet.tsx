import {
  journalTimeline,
  parisToday,
  type ArtisanStage,
  type ChantierPaymentLine,
  type ChantierPayments,
  type ChantierUpdate,
  type ScheduleTrancheStatus,
} from "@menao/core";
import { CalendarDays, Check, Clock, MessageCircle, Phone } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  formatDay,
  formatDayInline,
  formatDayLong,
  formatDayMonth,
  formatDayMonthAbbr,
  formatTime,
  formatTimeAgo,
} from "@/lib/format";
import { CallLink } from "./call-link";
import { StageTrack } from "./live/live-kit";
import { SheetSection, sheetCard } from "./sheet";

/**
 * Briques de la fiche d'un chantier (refonte « Nette », ADR 0246) : boutons de l'en-tête, frise
 * des étapes, onglets, argent du chantier, rendez-vous et fil du suivi.
 */

const t = fr.chantier;
const st = fr.pro.sheet;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const euro = (cents: number) => euros.format(cents / 100);
const parisDay = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" });

/**
 * Boutons de l'en-tête : écrire au client (F-40, avec ses non-lus) et l'appeler. Seule porte vers
 * la conversation et seul bouton « Appeler » de la fiche (lot A, ADR 0446).
 */
export function ChantierHeaderActions({
  messageHref,
  phone,
  requestId = null,
  unread = 0,
}: {
  /** Messagerie MENAO ; aucune pour un client du carnet (ADR 0480). */
  messageHref: string | null;
  phone: string | null;
  /** Demande MENAO d'origine : l'appel compte comme essai de contact (lot 117, ADR 0501). */
  requestId?: string | null;
  unread?: number;
}) {
  const secondary = `${buttonClasses({ variant: "secondary", block: false })} flex-1 sm:flex-none`;
  return (
    <div className="flex w-full gap-2 sm:w-auto">
      {messageHref && (
        <Link href={messageHref as Route} className={secondary}>
          <MessageCircle aria-hidden="true" className="size-4" />
          {fr.messages.button}
          {unread > 0 && (
            <span className="flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-primary px-1 text-[0.6875rem] font-bold text-primary-foreground">
              {unread > 9 ? "9+" : unread}
              <span className="sr-only"> {fr.messages.unread(unread)}</span>
            </span>
          )}
        </Link>
      )}
      {phone && (
        <CallLink requestId={requestId} phone={phone} className={secondary}>
          <Phone aria-hidden="true" className="size-4" />
          {t.call}
        </CallLink>
      )}
    </div>
  );
}

/**
 * Frise des six étapes du chantier vues par l'artisan (lot 102, ADR 0444), chacune dans sa couleur :
 * étape de artisanStage (@menao/core). Le particulier garde sa propre frise (CHANTIER_STEPS).
 */
export function StepperCard({ stage }: { stage: ArtisanStage }) {
  return (
    <section aria-labelledby="avancement" className={sheetCard}>
      <h2 id="avancement" className="text-base sm:text-lg">
        {fr.proLive.chantiers.progress}
      </h2>
      <StageTrack stage={stage} />
    </section>
  );
}

export type ChantierTab = "suivi" | "argent" | "dossier";

/**
 * Onglets Suivi / Argent / Dossier (chaque onglet a son adresse) : pilules, l'onglet actif en bleu
 * nuit. « Argent » (rentabilité et dépenses, F-301, ADR 0494) seulement avec le droit « argent ».
 * La conversation s'ouvre par le bouton « Message » de l'en-tête (lot A, ADR 0446).
 */
export function ChantierPillTabs({
  base,
  active,
  money = false,
}: {
  base: string;
  active: ChantierTab;
  money?: boolean;
}) {
  const names: readonly ChantierTab[] = money
    ? ["suivi", "argent", "dossier"]
    : ["suivi", "dossier"];
  const labels = {
    suivi: fr.pro.sheet.tabSuivi,
    argent: fr.pro.sheet.tabArgent,
    dossier: fr.pro.sheet.tabDossier,
  };
  const tab =
    "flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-pill px-4 text-[0.9375rem] font-medium whitespace-nowrap transition-colors focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none sm:flex-none";
  return (
    <nav
      aria-label={t.tabsLabel}
      className="flex gap-1 self-stretch rounded-pill border border-border bg-surface p-1 shadow-card sm:self-start"
    >
      {names.map((name) => (
        <Link
          key={name}
          href={(name === "suivi" ? base : `${base}?onglet=${name}`) as Route}
          scroll={false}
          aria-label={t.tabs[name]}
          aria-current={active === name ? "page" : undefined}
          className={`${tab} ${
            active === name ? "bg-foreground font-semibold text-surface" : "hover:bg-background"
          }`}
        >
          {labels[name]}
        </Link>
      ))}
    </nav>
  );
}

/**
 * « Argent du chantier » : montant du devis en grand, part payée, acompte et solde, liens vers le
 * devis et les factures.
 */
export function ChantierMoneyCard({
  totalCents,
  signed,
  paidCents,
  deposit,
  start = null,
  balance,
  quoteHref,
  links,
  schedule = null,
  settle = null,
  money = null,
}: {
  totalCents: number;
  signed: boolean;
  paidCents: number;
  deposit: { amountCents: number; paidAt: string | null } | null;
  /** Paiement au démarrage des travaux (F-146) : dû une fois le chantier commencé. */
  start?: { amountCents: number; paidAt: string | null; due: boolean } | null;
  balance: { amountCents: number; paid: boolean } | null;
  quoteHref: string | null;
  /** Factures et autres documents (PDF). */
  links?: readonly { href: string; label: string }[];
  /**
   * Échéancier du devis signé avec l'état de chaque tranche (scheduleStatus, @menao/core) : en
   * barres à la place de la jauge et des lignes (lot 102, ADR 0444).
   */
  schedule?: readonly ScheduleTrancheStatus[] | null;
  /** « J'ai reçu le règlement » de l'étape due (lot 111 C1). */
  settle?: ReactNode;
  /**
   * Argent du chantier lu en base (`chantier_money_summary`, F-297) : avec des avenants ou des
   * situations, devis signé, avenants signés et total du chantier, puis une ligne par paiement.
   */
  money?: ChantierPayments | null;
}) {
  const share = totalCents > 0 ? Math.min(1, paidCents / totalCents) : 0;
  const detailed = signed && money !== null && hasDetailedPayments(money);
  const bars = !detailed && signed && schedule && schedule.length > 0 ? schedule : null;
  return (
    <SheetSection
      id="argent-du-chantier"
      title={st.money}
      action={
        quoteHref && (
          <a
            href={quoteHref}
            target="_blank"
            rel="noopener"
            className="text-sm font-semibold text-primary-strong hover:underline"
          >
            {st.seeQuote}
          </a>
        )
      }
    >
      <div className="flex flex-col gap-1">
        <span className="text-[0.8125rem] text-muted-foreground">
          {signed ? st.signedQuote : st.sentQuote}
        </span>
        <span className="font-display text-[1.875rem] leading-tight font-bold tracking-[-0.03em] tabular-nums">
          {euro(totalCents)}
        </span>
      </div>
      {detailed && money && money.amendmentCount > 0 && <AmendmentTotals money={money} />}
      {detailed && money && <ChantierPaymentLines payments={money} />}
      {bars && <ScheduleBars tranches={bars} paidCents={paidCents} />}
      {signed && !bars && !detailed && (
        <span
          role="meter"
          aria-label={fr.pro.dashboard.activity.inProgress.paid(euro(paidCents), euro(totalCents))}
          aria-valuemin={0}
          aria-valuemax={totalCents}
          aria-valuenow={paidCents}
          className="h-2 overflow-hidden rounded-pill bg-background"
        >
          <span
            className="block h-full rounded-pill bg-primary"
            style={{ width: `${Math.round(share * 100)}%` }}
          />
        </span>
      )}
      {!bars && !detailed && (deposit || start || balance) && (
        <dl className="flex flex-col">
          {deposit && (
            <MoneyLine
              done={deposit.paidAt !== null}
              label={st.deposit}
              detail={
                deposit.paidAt
                  ? st.depositPaidOn(formatDayInline(deposit.paidAt))
                  : st.depositPending
              }
              amount={euro(deposit.amountCents)}
            />
          )}
          {start && (
            <MoneyLine
              done={start.paidAt !== null}
              label={start.paidAt ? st.startPaid : st.startPayment}
              detail={
                start.paidAt
                  ? st.depositPaidOn(formatDayInline(start.paidAt))
                  : start.due
                    ? st.depositPending
                    : st.startHint
              }
              amount={euro(start.amountCents)}
            />
          )}
          {balance && (
            <MoneyLine
              done={balance.paid}
              label={balance.paid ? st.balancePaid : st.balance}
              detail={balance.paid ? undefined : st.balanceHint}
              amount={euro(balance.amountCents)}
            />
          )}
        </dl>
      )}
      {settle && <div className="flex flex-wrap gap-2">{settle}</div>}
      {links && links.length > 0 && (
        <ul className="flex flex-col gap-1.5">
          {links.map((link) => (
            <li key={link.href}>
              <a
                href={link.href}
                target="_blank"
                rel="noopener"
                className="text-sm font-semibold text-primary-strong hover:underline"
              >
                {link.label}
              </a>
            </li>
          ))}
        </ul>
      )}
    </SheetSection>
  );
}

/** Avenants signés et total du chantier, sous le devis signé (F-297). */
function AmendmentTotals({ money }: { money: ChantierPayments }) {
  return (
    <dl className="flex flex-col gap-1 text-sm">
      <div className="flex justify-between gap-3">
        <dt className="text-muted-foreground">{st.amendmentsSigned}</dt>
        <dd className="font-semibold tabular-nums">{signedEuro(money.amendmentsTotalCents)}</dd>
      </div>
      <div className="flex justify-between gap-3">
        <dt className="text-muted-foreground">{st.chantierTotal}</dt>
        <dd className="font-bold tabular-nums">{euro(money.totalCents)}</dd>
      </div>
    </dl>
  );
}

/**
 * Paiements du chantier côté client (F-297) quand il y a des avenants ou des situations : devis
 * signé, avenants signés, total, puis une ligne par paiement, comme la fiche de l'artisan.
 */
export function ChantierPaymentsCard({ money }: { money: ChantierPayments }) {
  return (
    <section aria-label={st.payments.title} className={`${sheetCard} gap-3`}>
      <div className="flex flex-col gap-1">
        <span className="text-[0.8125rem] text-muted-foreground">{st.signedQuote}</span>
        <span className="font-display text-[1.5rem] leading-tight font-bold tracking-[-0.03em] tabular-nums">
          {euro(money.quoteTotalCents)}
        </span>
      </div>
      {money.amendmentCount > 0 && <AmendmentTotals money={money} />}
      <ChantierPaymentLines payments={money} />
    </section>
  );
}

/** Avec des avenants ou des situations, les paiements se lisent ligne par ligne (F-297). */
export const hasDetailedPayments = (money: ChantierPayments | null | undefined) =>
  !!money &&
  (money.amendmentCount > 0 ||
    money.lines.some(
      (l) => l.kind === "situation" || l.kind === "acompte_avenant" || l.kind === "retenue",
    ));

const signedEuro = (cents: number) => (cents > 0 ? `+${euro(cents)}` : euro(cents));

/** Texte sous le nom d'une ligne : payé ou demandé (date, facture), à venir, avenants compris. */
export function paymentLineDetail(line: ChantierPaymentLine, today: string): string {
  const p = st.payments;
  const feminine = line.kind === "situation" || line.kind === "retenue";
  const parts: string[] = [];
  if (line.state === "paye") {
    parts.push(line.date ? p.paidOn(formatDayMonthAbbr(line.date), feminine) : p.paid(feminine));
  } else if (line.state === "demande") {
    parts.push(
      !line.date
        ? p.asked(feminine)
        : parisToday(new Date(line.date)) === today
          ? p.askedToday(feminine)
          : p.askedOn(formatDayMonthAbbr(line.date), feminine),
    );
  } else if (line.kind === "retenue") {
    // Retenue de garantie (lot 114) : bloquée par une réserve, ou libérable à sa date.
    parts.push(
      line.blocked
        ? p.blocked
        : line.releaseOn
          ? p.releaseOn(formatDay(line.releaseOn))
          : p.atReception,
    );
  } else {
    parts.push(line.kind === "demarrage" ? p.atStart : p.atReception);
  }
  if (line.invoiceNumero) parts.push(line.invoiceNumero);
  if (line.kind === "solde" && line.amendmentNumbers && line.amendmentNumbers.length > 0) {
    parts.push(p.included(line.amendmentNumbers));
  }
  return parts.join(" · ");
}

/** Libellé d'une ligne des paiements du chantier. */
export function paymentLineLabel(line: ChantierPaymentLine): string {
  const p = st.payments;
  switch (line.kind) {
    case "situation":
      return p.situation(line.situationNumber ?? null);
    case "acompte_avenant":
      return p.acompte_avenant(line.amendmentNumber ?? null);
    default:
      return p[line.kind];
  }
}

/**
 * Paiements du chantier (F-297, maquette P112F2Acompte) : une ligne par paiement — payé (coche
 * verte), demandé (horloge orange) ou à venir (calendrier gris) —, montant et facture.
 */
function ChantierPaymentLines({ payments }: { payments: ChantierPayments }) {
  const today = parisToday();
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{st.payments.title}</h3>
      <ul className="flex flex-col">
        {payments.lines.map((line) => {
          const label = paymentLineLabel(line);
          const detail = paymentLineDetail(line, today);
          const Icon =
            line.state === "paye" ? Check : line.state === "demande" ? Clock : CalendarDays;
          return (
            <li
              key={line.key}
              aria-label={st.payments.spoken(label, euro(line.amountCents), detail)}
              className="flex items-center gap-3 border-t border-border py-2.5"
            >
              <span
                aria-hidden="true"
                className={`grid size-8 shrink-0 place-items-center rounded-full ${
                  line.state === "paye"
                    ? "bg-success-soft text-success"
                    : line.state === "demande"
                      ? "bg-warning-soft text-warning"
                      : "bg-background text-muted-foreground"
                }`}
              >
                <Icon className="size-4" strokeWidth={2.4} />
              </span>
              <span aria-hidden="true" className="flex min-w-0 flex-1 flex-col">
                <span className="text-sm font-semibold">{label}</span>
                <span className="text-xs text-muted-foreground">{detail}</span>
              </span>
              <span aria-hidden="true" className="text-sm font-semibold tabular-nums">
                {euro(line.amountCents)}
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-sm font-bold text-success tabular-nums">
        {st.payments.collected(euro(payments.collectedCents))}
      </p>
    </div>
  );
}

/**
 * Échéancier en barres : largeur selon la part de chaque tranche, vert plein une fois payée, vert
 * clair tant qu'elle est à venir ; montant, part et état sous chaque barre.
 */
function ScheduleBars({
  tranches,
  paidCents,
}: {
  tranches: readonly ScheduleTrancheStatus[];
  paidCents: number;
}) {
  const s = fr.proLive.schedule;
  return (
    <div className="@container flex flex-col gap-3">
      <h3 className="text-sm font-semibold">{s.title}</h3>
      <ol className="flex gap-1.5">
        {tranches.map((tr) => {
          const name = s.tranches[tr.trigger];
          const amount = euro(tr.amountCents);
          const state = tr.paidAt
            ? s.paidOn(formatDayMonth(tr.paidAt))
            : tr.paidAt === ""
              ? s.paidUndated
              : s.due[tr.trigger];
          return (
            <li
              key={tr.trigger}
              className="flex min-w-0 flex-col gap-1.5"
              style={{ flex: Math.max(tr.percent, 12) }}
            >
              <span className="sr-only">
                {s.spoken(name, amount, tr.paidAt !== null ? s.paid : s.notPaid)}
              </span>
              <span
                aria-hidden="true"
                className={`h-3 rounded-pill bg-success ${tr.paidAt !== null ? "" : "opacity-30"}`}
              />
              <span aria-hidden="true" className="flex flex-col gap-0.5">
                <span className="text-[0.8125rem] font-semibold">
                  {name}{" "}
                  <span className="font-medium text-muted-foreground @max-xs:block">
                    {tr.percent}&nbsp;%
                  </span>
                </span>
                <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
                  {amount}
                </span>
                <span
                  className={`text-xs font-semibold ${tr.paidAt !== null ? "text-success" : "text-label"}`}
                >
                  {state}
                </span>
              </span>
            </li>
          );
        })}
      </ol>
      <p className="text-sm text-label">
        <strong className="font-bold text-foreground tabular-nums">
          {s.collected(euro(paidCents))}
        </strong>
      </p>
    </div>
  );
}

function MoneyLine({
  done,
  label,
  detail,
  amount,
}: {
  done: boolean;
  label: string;
  detail?: string;
  amount: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-border py-2.5">
      <dt className="flex items-center gap-2.5">
        {done ? (
          <span className="flex size-6 items-center justify-center rounded-full bg-success-soft text-success">
            <Check aria-hidden="true" className="size-3.5" strokeWidth={3} />
          </span>
        ) : (
          <span aria-hidden="true" className="size-6 rounded-full border-2 border-border-strong" />
        )}
        <span className="flex flex-col">
          <span className="font-semibold">{label}</span>
          {detail && <span className="text-[0.8125rem] text-muted-foreground">{detail}</span>}
        </span>
      </dt>
      <dd className="font-display text-base font-bold tabular-nums">{amount}</dd>
    </div>
  );
}

/**
 * Fil du suivi (F-22) : entrées regroupées par jour (journalTimeline), messages puis vignettes ;
 * boutons d'ajout en tête. Région « Suivi du chantier », comme avant.
 */
export function JournalTimelineCard({
  updates,
  photoUrls,
  authors,
  intro,
  photoAction,
  messageAction,
  now,
}: {
  updates: readonly ChantierUpdate[];
  photoUrls: ReadonlyMap<string, string>;
  /** Auteur de certaines entrées (ADR 0243) ; « Vous » sinon. */
  authors?: Readonly<Record<string, string>>;
  intro?: string;
  photoAction?: ReactNode;
  messageAction?: ReactNode;
  now: Date;
}) {
  // Vignettes numérotées dans tout le fil (« Photo du chantier 2 sur 5 »).
  let counter = 0;
  const days = journalTimeline(updates).map((day) => ({
    ...day,
    shots: day.photos.flatMap((path) => {
      const url = photoUrls.get(path);
      return url ? [{ url, index: ++counter }] : [];
    }),
  }));
  const photoCount = counter;
  const today = parisDay.format(now);
  const yesterday = parisDay.format(new Date(now.getTime() - 86_400_000));
  const dayLabel = (day: string, at: string) =>
    day === today ? st.today : day === yesterday ? st.yesterday : formatDayLong(at);
  return (
    <section aria-labelledby="journal-title" className={`@container ${sheetCard}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="journal-title" className="text-lg sm:text-xl">
          {t.journal.title}
        </h2>
        {days[0] && (
          <span className="flex items-center gap-1.5 text-[0.8125rem] text-muted-foreground">
            <span aria-hidden="true" className="size-1.5 rounded-full bg-success" />
            {t.journal.lastUpdate(formatTimeAgo(days[0].lastAt, now))}
          </span>
        )}
      </div>
      {intro && <p className="text-sm text-muted-foreground">{intro}</p>}
      {(photoAction || messageAction) && (
        <div className="grid grid-cols-1 items-start gap-3 @lg:grid-cols-2">
          {photoAction}
          {messageAction}
        </div>
      )}
      {days.length > 0 && (
        <ol className="flex flex-col pt-2">
          {days.map((day, i) => {
            return (
              // Plusieurs moments par jour (F-268) : la clé porte aussi l'heure.
              <li key={`${day.day}-${day.lastAt}`} className="flex gap-3.5">
                <div aria-hidden="true" className="flex flex-col items-center">
                  <span
                    className={`mt-1.5 size-3 rounded-full ${i === 0 ? "bg-primary" : "bg-border-strong"}`}
                  />
                  {i < days.length - 1 && <span className="w-0.5 flex-1 bg-border" />}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-2 pb-5">
                  <span className="text-[0.8125rem] font-semibold text-muted-foreground">
                    {dayLabel(day.day, day.lastAt)}
                  </span>
                  {day.messages.map((m) => (
                    <p key={m.id} className="text-[0.9375rem] whitespace-pre-line">
                      {m.message}
                      <span className="mt-0.5 block text-xs text-muted-foreground">
                        {authors?.[m.id] ?? t.journal.you} · {formatTime(m.createdAt)}
                      </span>
                    </p>
                  ))}
                  {day.shots.length > 0 && (
                    <ul className="flex flex-wrap gap-2">
                      {day.shots.map(({ url, index }) => {
                        return (
                          <li key={url}>
                            <a
                              href={url}
                              target="_blank"
                              rel="noreferrer"
                              className="block rounded-xl focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                            >
                              {/* eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire */}
                              <img
                                src={url}
                                alt={t.journal.photoAlt(index, photoCount)}
                                className="size-24 rounded-xl object-cover sm:size-28"
                              />
                            </a>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
