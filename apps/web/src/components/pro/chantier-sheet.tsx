import {
  ARTISAN_STAGES,
  journalTimeline,
  parisToday,
  type ArtisanStage,
  type ChantierPaymentLine,
  type ChantierPayments,
  type ChantierUpdate,
  type ScheduleTrancheStatus,
} from "@menao/core";
import {
  CalendarDays,
  Check,
  ChevronRight,
  Clock,
  FileText,
  MessageCircle,
  Navigation,
  Phone,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import type { ChantierDocument } from "@/components/chantier/chantier-dossier";
import { TradeTools } from "@/components/objects/trade-tools";
import { fr } from "@/i18n/fr";
import type { ChantierDetail } from "@/lib/artisan/chantiers";
import {
  addressLine,
  formatDay,
  formatDayNear,
  formatDayNearTitle,
  formatDayMonth,
  formatDayMonthAbbr,
  formatTime,
} from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { routeHref } from "@/lib/route-href";
import { CallLink } from "./call-link";
import { PhotoUpload } from "./chantier-journal-forms";
import { ExampleLock } from "./examples";
import { STAGE_COUNT, stageNumber } from "./live/live-kit";
import { QUICK_ICON, QUICK_TILE, SheetTop, sheetCard } from "./sheet";

/**
 * Briques de la fiche d'un chantier (F-454, ADR 0616) : tête et gros boutons, bloc bleu des étapes
 * et de la prochaine action, argent, documents et fil du suivi.
 */

const t = fr.chantier;
const st = fr.pro.sheet;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const euro = (cents: number) => euros.format(cents / 100);
const parisDay = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" });

/** Nom du client : carnet (particulier ou société), sinon prénom et nom. */
export const clientNameOf = (c: ChantierDetail) =>
  c.carnet?.display_name ||
  [c.client.first_name, c.client.last_name].filter(Boolean).join(" ") ||
  fr.pro.followUp.yourClientFallback;

/** « 12 allée des Exemples, Nice », sinon le code postal et la ville. */
export const placeOf = (c: ChantierDetail) =>
  c.adresse
    ? addressLine(c.adresse, c.ville_nom)
    : [c.code_postal, c.ville_nom].filter(Boolean).join(" ");

/**
 * Tête de la fiche : photo du chantier (sinon les outils du métier), titre, client et lieu, puis les
 * quatre gestes du terrain en gros boutons : appeler (essai de contact compté pour une demande
 * MENAO), écrire (F-40, avec ses non-lus), itinéraire, photo.
 */
export function ChantierTop({
  c,
  base,
  picture,
  tradeCode,
  chips,
  unread = 0,
  photo = null,
  example = false,
}: {
  c: ChantierDetail;
  base: string;
  /** Photo du chantier ou du client (URL signée). */
  picture: string | null;
  tradeCode: string | null;
  chips?: ReactNode;
  unread?: number;
  /** Photo du suivi ou de la visite ; null quand le chantier n'en reçoit pas. */
  photo?: "chantier_photo" | "visit_photo" | null;
  example?: boolean;
}) {
  // Client du carnet (ADR 0480) : ni messagerie ni demande MENAO.
  const mine = c.origin === "client";
  const phone = c.client.phone;
  const town = [c.code_postal, c.ville_nom].filter(Boolean).join(" ");
  const route = c.adresse ? addressLine(c.adresse, town, " ") : town;
  return (
    <SheetTop
      backHref={`${base}/chantiers`}
      backLabel={st.backChantiers}
      pictureOnPhone={false}
      picture={
        picture ? (
          // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire, sans optimisation payante (règle 13)
          <img src={picture} alt="" className="size-full object-cover" />
        ) : (
          <TradeTools trade={tradeCode} seed={c.chantier.id} show="all" className="size-full" />
        )
      }
      chips={chips}
      title={c.chantier.title}
      meta={
        <>
          {clientNameOf(c)}
          <span className="sm:hidden"> · {c.ville_nom ?? placeOf(c)}</span>
          <span className="max-sm:hidden"> · {placeOf(c)}</span>
        </>
      }
    >
      <div className="flex justify-around max-sm:w-full sm:gap-2">
        {phone && (
          <CallLink requestId={mine ? null : c.id} phone={phone} className={QUICK_TILE}>
            <span className={QUICK_ICON}>
              <Phone aria-hidden="true" className="size-6" />
            </span>
            {t.call}
          </CallLink>
        )}
        {!mine && (
          <Link href={`${base}/messages/${c.chantier.id}` as AnyRoute} className={QUICK_TILE}>
            <span className={QUICK_ICON}>
              <MessageCircle aria-hidden="true" className="size-6" />
            </span>
            {fr.messages.button}
            {unread > 0 && (
              <span className="absolute -top-1.5 right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-primary px-1 text-xs font-bold text-primary-foreground">
                {unread > 9 ? "9+" : unread}
                <span className="sr-only"> {fr.messages.unread(unread)}</span>
              </span>
            )}
          </Link>
        )}
        {route && (
          <a
            href={routeHref(route)}
            target="_blank"
            rel="noopener noreferrer"
            className={QUICK_TILE}
          >
            <span className={QUICK_ICON}>
              <Navigation aria-hidden="true" className="size-6" />
            </span>
            {st.tiles.route}
          </a>
        )}
        {photo && (
          <ExampleLock locked={example}>
            <PhotoUpload
              chantierId={c.chantier.id}
              label={st.tiles.photo}
              variant="tile"
              purpose={photo}
            />
          </ExampleLock>
        )}
      </div>
    </SheetTop>
  );
}

/** Ce qu'il faut faire maintenant : une phrase, et le bouton qui le fait. */
export type NextStep = { title: string; text?: ReactNode; action?: ReactNode };

/**
 * Bloc bleu en tête d'une fiche : où en est le chantier (six étapes, artisanStage de @menao/core) et
 * la prochaine action. `children` : un formulaire court, sous la phrase.
 */
export function StageBlock({
  stage,
  status,
  workDay = null,
  step,
  children,
}: {
  stage: ArtisanStage | null;
  status: string;
  /** Jour de travaux en cours (workDayRank, @menao/core). */
  workDay?: { index: number; count: number } | null;
  step: NextStep | null;
  children?: ReactNode;
}) {
  if (!stage && !step) return null;
  return (
    <section
      aria-label={step ? st.nextStep : fr.proLive.chantiers.progress}
      className="flex flex-col gap-4.5 rounded-card border border-primary/15 bg-primary-soft p-4.5 sm:gap-6 sm:p-6"
    >
      {stage && (
        <StageTrack
          stage={stage}
          name={fr.proLive.stageNow[status] ?? fr.proLive.stages[stage]}
          aside={workDay ? fr.proLive.home.workDay(workDay.index, workDay.count) : null}
        />
      )}
      {step && (
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between sm:gap-6">
          <div className="flex min-w-0 flex-col gap-1">
            <h2 className="text-[1.375rem] leading-tight text-pretty sm:text-2xl">{step.title}</h2>
            {step.text && <p className="text-pretty text-label">{step.text}</p>}
          </div>
          {step.action && (
            <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:max-w-sm sm:[&_a]:w-auto sm:[&_button]:w-auto">
              {step.action}
            </div>
          )}
        </div>
      )}
      {children}
    </section>
  );
}

/**
 * Les six étapes du chantier vues par l'artisan (lot 102, ADR 0444) : faites, en cours, à venir.
 * Sur téléphone, seulement le nom de l'étape en cours et son rang. Le particulier garde sa propre
 * frise (CHANTIER_STEPS).
 */
function StageTrack({
  stage,
  name,
  aside,
}: {
  stage: ArtisanStage;
  /** Nom précis de l'étape en cours (« Acompte reçu », « Date fixée »). */
  name: string;
  aside: string | null;
}) {
  const p = fr.proLive;
  // Chantier clôturé : la dernière étape est faite elle aussi.
  const current = stage === "clos" ? STAGE_COUNT : ARTISAN_STAGES.indexOf(stage);
  return (
    <div className="flex flex-col gap-2.5">
      <ol aria-label={p.stepsLabel} className="grid grid-cols-6 gap-1.5">
        {ARTISAN_STAGES.map((s, i) => {
          const state = i < current ? "done" : i === current ? "now" : "next";
          return (
            <li key={s} className="flex min-w-0 flex-col gap-2.5">
              <span
                aria-hidden="true"
                className={`h-[0.4375rem] rounded-pill ${
                  state === "done" ? "bg-ink" : state === "now" ? "bg-primary" : "bg-primary/15"
                }`}
              />
              <span
                className={`leading-tight max-sm:sr-only sm:text-sm lg:text-[0.9375rem] ${
                  state === "now" ? "font-bold text-ink" : "text-label"
                }`}
              >
                {state === "done" && <span aria-hidden="true">✓ </span>}
                {state === "now" ? name : p.stages[s]}
                {state === "now" && aside && (
                  <span className="font-normal text-label max-lg:block">
                    <span className="max-lg:hidden"> · </span>
                    {aside}
                  </span>
                )}
                <span className="sr-only"> ({p.stepState[state]})</span>
              </span>
            </li>
          );
        })}
      </ol>
      <p aria-hidden="true" className="flex justify-between gap-3 text-[0.9375rem] sm:hidden">
        <b className="text-ink">{st.stageLine(name, stageNumber(stage), STAGE_COUNT)}</b>
        {aside && <span className="text-label">{aside}</span>}
      </p>
    </div>
  );
}

/** Devis, avenants, factures et procès-verbal, en PDF : une ligne par document. */
export function DocumentLines({ documents }: { documents: readonly ChantierDocument[] }) {
  if (documents.length === 0) {
    return <p className="text-sm text-muted-foreground">{t.dossier.noDocuments}</p>;
  }
  return (
    <ul aria-label={t.dossier.documents} className="flex flex-col divide-y divide-border">
      {documents.map((d) => (
        <li key={d.href}>
          <a
            href={d.href}
            target="_blank"
            rel="noopener"
            className="-mx-2 flex min-h-touch items-center gap-3 rounded-input px-2 py-2.5 transition-colors hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <FileText aria-hidden="true" className="size-5 shrink-0 text-ink" />
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="font-semibold">{d.title}</span>
              <span className="text-sm text-muted-foreground">{d.meta}</span>
            </span>
            <span className="sr-only"> ({t.dossier.openPdf})</span>
            <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-subtle-foreground" />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** Part encaissée, en petite barre verte à droite de la ligne « Argent » (ordinateur). */
export function PaidBar({ paidCents, totalCents }: { paidCents: number; totalCents: number }) {
  const share = totalCents > 0 ? Math.min(1, paidCents / totalCents) : 0;
  return (
    <span
      aria-hidden="true"
      className="hidden h-2 w-[4.75rem] shrink-0 overflow-hidden rounded-pill bg-success/15 xl:block"
    >
      <span
        className="block h-full rounded-pill bg-success"
        style={{ width: `${Math.round(share * 100)}%` }}
      />
    </span>
  );
}

/**
 * L'argent du chantier, dans sa ligne : montant du devis signé en grand, puis l'échéancier (ou une
 * ligne par paiement) et « J'ai reçu le règlement ». Devis et factures : ligne voisine.
 */
export function ChantierMoney({
  totalCents,
  paidCents,
  deposit,
  start = null,
  balance,
  schedule = null,
  settle = null,
  money = null,
}: {
  totalCents: number;
  paidCents: number;
  deposit: { amountCents: number; paidAt: string | null } | null;
  /** Paiement au démarrage des travaux (F-146) : dû une fois le chantier commencé. */
  start?: { amountCents: number; paidAt: string | null; due: boolean } | null;
  balance: { amountCents: number; paid: boolean } | null;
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
  const detailed = money !== null && hasDetailedPayments(money);
  const bars = !detailed && schedule && schedule.length > 0 ? schedule : null;
  return (
    <section aria-label={st.money} className="flex flex-col gap-3.5">
      <div className="flex flex-col gap-0.5">
        <span className="text-sm text-muted-foreground">{st.signedQuote}</span>
        <span className="font-display text-[1.75rem] leading-tight font-bold tracking-[-0.03em] tabular-nums">
          {euro(totalCents)}
        </span>
      </div>
      {detailed && money.amendmentCount > 0 && <AmendmentTotals money={money} />}
      {detailed && <ChantierPaymentLines payments={money} />}
      {bars && <ScheduleBars tranches={bars} paidCents={paidCents} />}
      {!bars && !detailed && (deposit || start || balance) && (
        <dl className="flex flex-col">
          {deposit && (
            <MoneyLine
              done={deposit.paidAt !== null}
              label={st.deposit}
              detail={
                deposit.paidAt ? st.depositPaidOn(formatDayNear(deposit.paidAt)) : st.depositPending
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
                  ? st.depositPaidOn(formatDayNear(start.paidAt))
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
    </section>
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
 * « Suivi du chantier » (F-22) : le champ « Donner des nouvelles » (`composer`), puis le fil, les
 * plus récentes d'abord, regroupées par moment (journalTimeline).
 */
export function JournalTimelineCard({
  updates,
  photoUrls,
  authors,
  seen,
  intro,
  composer,
  now,
}: {
  updates: readonly ChantierUpdate[];
  photoUrls: ReadonlyMap<string, string>;
  /** Auteur de certaines entrées (ADR 0243) ; sinon, l'artisan lui-même. */
  authors?: Readonly<Record<string, string>>;
  /** « Élise voit ces nouvelles », à droite du titre. */
  seen?: string;
  /** Avant les travaux : quand le suivi s'ouvrira. */
  intro?: string;
  composer?: ReactNode;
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
  // Chantier fini sans nouvelle : rien à lire ni à écrire.
  if (days.length === 0 && !intro && !composer) return null;
  const today = parisDay.format(now);
  const yesterday = parisDay.format(new Date(now.getTime() - 86_400_000));
  const dayLabel = (day: string, at: string) =>
    day === today ? st.today : day === yesterday ? st.yesterday : formatDayNearTitle(at);
  return (
    <section
      id="journal"
      aria-labelledby="journal-title"
      className={`scroll-mt-20 ${sheetCard} gap-4.5`}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 id="journal-title" className="text-[1.375rem] sm:text-2xl">
          {t.journal.title}
        </h2>
        {seen && (
          <span className="text-[0.9375rem] text-muted-foreground max-sm:sr-only">{seen}</span>
        )}
      </div>
      {intro && <p className="text-muted-foreground">{intro}</p>}
      {composer}
      {days.length > 0 && (
        <ol className="flex flex-col gap-5">
          {days.map((day, i) => (
            // Plusieurs moments par jour (F-268) : la clé porte aussi l'heure.
            <li key={`${day.day}-${day.lastAt}`} className="flex gap-3.5">
              <span
                aria-hidden="true"
                className={`mt-1.5 size-[0.6875rem] shrink-0 rounded-full ${i === 0 ? "bg-primary" : "bg-border-strong"}`}
              />
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <span className="text-[0.9375rem] text-muted-foreground">
                  <b className="font-semibold text-label">{dayLabel(day.day, day.lastAt)}</b> ·{" "}
                  {formatTime(day.lastAt)}
                </span>
                {day.messages.map((m) => {
                  const author = authors?.[m.id];
                  return (
                    <p key={m.id} className="leading-relaxed whitespace-pre-line">
                      {m.message}
                      {author && (
                        <span className="block text-sm text-muted-foreground">{author}</span>
                      )}
                    </p>
                  );
                })}
                {day.shots.length > 0 && (
                  <ul className="flex flex-wrap gap-2 pt-1">
                    {day.shots.map(({ url, index }) => (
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
                    ))}
                  </ul>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
