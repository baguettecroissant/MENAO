"use client";

import {
  canRemindNow,
  daysSince,
  nextAutoReminder,
  openItemLevel,
  openTotalCents,
  quoteReminderState,
  type MoneyOverview,
} from "@menao/core";
import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { PencilTick, RealObject, type ObjectName } from "@/components/objects/objects";
import { InvoiceSettleButton } from "@/components/pro/invoice-drawers";
import { RemindButton } from "@/components/pro/money-reminders";
import { QuoteRemindButton } from "@/components/pro/quote-remind-button";
import { SettlementButton } from "@/components/pro/settlement-drawer";
import { buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { moneyEnsembleModel } from "@/lib/artisan/money-ensemble-model";
import { formatDay, formatTimeAgo } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

const t = fr.proLive.money;
const tm = fr.pro.moneyOverview;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);
const join = (parts: readonly (string | null | false | undefined)[]) =>
  parts.filter(Boolean).join(" · ");

type Quote = ReturnType<typeof moneyEnsembleModel>["follow"][number];

/** Au-delà, la suite est dans l'onglet Devis. */
const MAX_QUOTES = 5;

/**
 * « À faire rentrer » (F-454, ADR 0616) : ce qui attend un geste pour que l'argent arrive. D'abord
 * les paiements dus (formules avec le comptable avancé, ADR 0238), puis les devis à modifier, à
 * relancer ou à terminer. Un seul bouton plein, sur la première ligne ; sur téléphone, les lignes
 * suivantes s'ouvrent d'un toucher.
 */
export function MoneyLines({
  quotes,
  overview,
  dues: untracked = null,
  allGood,
  now,
  base = "/pro",
}: {
  quotes: readonly Quote[];
  /** Paiements à recevoir quand la formule ne les suit pas : le total seulement. */
  dues?: { count: number; cents: number } | null;
  /** Vrai s'il n'y a vraiment rien à réclamer : « tout est à jour » ne se dit qu'à ce moment-là. */
  allGood: boolean;
  /** Paiements dus ; null quand la formule ne les suit pas. */
  overview: MoneyOverview | null;
  now: Date;
  base?: string;
}) {
  const open = overview?.open ?? [];
  const invoices = overview?.openInvoices ?? [];
  const dues = open.length + invoices.length;
  const count = dues + (untracked?.count ?? 0) + quotes.length;
  if (count === 0 && !allGood) return null;
  const shown = quotes.slice(0, MAX_QUOTES);
  const first = dues > 0 ? null : (shown.find((q) => quoteAction(q, now) !== "ouvrir") ?? null);
  return (
    <section
      aria-labelledby="a-faire-rentrer"
      className="@container overflow-hidden rounded-card border border-border bg-surface shadow-card"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pt-5 pb-2 sm:px-6">
        <h2 id="a-faire-rentrer" className="text-[1.375rem]">
          {t.followTitle}
        </h2>
        {count > 0 && (
          <span className="grid h-6 min-w-6 place-items-center rounded-full bg-ink px-2 text-sm font-bold text-surface tabular-nums">
            {count}
          </span>
        )}
        {dues > 0 && (
          <span className="ml-auto text-sm text-muted-foreground">
            {tm.openTotal(money(openTotalCents([...open, ...invoices])), dues)}
          </span>
        )}
      </div>
      {count === 0 ? (
        <p className="flex items-center gap-3 px-4 pt-1 pb-5 text-muted-foreground sm:px-6">
          <PencilTick className="w-7 shrink-0" />
          {t.followEmpty}
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-border">
          {untracked && (
            <Line
              object="terminal"
              href={`${base}/factures`}
              title={t.duesTitle(untracked.count)}
              detail={t.duesHint}
              amountCents={untracked.cents}
            />
          )}
          {open.map((item, i) => {
            const days = daysSince(item.since, now);
            const next =
              !item.lastReminder && overview?.autoReminders
                ? nextAutoReminder(item.since, now)
                : null;
            return (
              <Line
                key={`${item.chantierId}-${item.kind}-${item.amendmentId ?? ""}`}
                object="terminal"
                href={`${base}/chantiers/${item.chantierId}`}
                title={item.chantier}
                late={openItemLevel(days) === "en_retard" || item.failed}
                detail={join([
                  item.kind === "acompte_avenant" && item.amendmentNumber
                    ? tm.amendmentDeposit(item.amendmentNumber)
                    : tm.kinds[item.kind],
                  days !== null && tm.dueSince(days),
                  item.failed && tm.failed,
                ])}
                note={
                  item.lastReminder
                    ? tm.lastReminder(formatDay(item.lastReminder), item.reminders)
                    : next
                      ? tm.nextAuto(formatDay(next))
                      : null
                }
                amountCents={item.amountCents}
                below={
                  <>
                    <RemindButton
                      chantierId={item.chantierId}
                      kind={item.kind}
                      allowed={canRemindNow(item.lastReminder, now)}
                      primary={i === 0}
                    />
                    <SettlementButton
                      chantierId={item.chantierId}
                      kind={item.kind}
                      amountCents={item.amountCents}
                      clientName={item.chantier}
                      amendmentId={item.amendmentId ?? null}
                      heading={
                        item.kind === "acompte_avenant" && item.amendmentNumber
                          ? tm.amendmentDeposit(item.amendmentNumber)
                          : null
                      }
                    />
                  </>
                }
              />
            );
          })}
          {/* Factures libres à régler (lot 111 C2a) : pas de relance, règlement noté. */}
          {invoices.map((item) => (
            <Line
              key={item.invoiceId}
              object="recu"
              href={`/factures/${item.invoiceId}/pdf`}
              external
              title={item.client || item.title}
              late={item.dueOn !== null && item.dueOn < now.toISOString().slice(0, 10)}
              detail={join([
                item.kind === "situation"
                  ? tm.situationNumber(item.situation ?? 1)
                  : tm.kinds.libre,
                item.numero,
                item.client ? item.title : null,
              ])}
              note={item.dueOn ? tm.dueOn(formatDay(item.dueOn)) : null}
              amountCents={item.amountCents}
              below={
                <InvoiceSettleButton
                  invoiceId={item.invoiceId}
                  numero={item.numero}
                  kind={item.kind}
                  amountCents={item.amountCents}
                  clientName={item.client || null}
                />
              }
            />
          ))}
          {shown.map((q) => (
            <QuoteLine key={q.quoteId} quote={q} now={now} base={base} primary={q === first} />
          ))}
        </ul>
      )}
      {quotes.length > shown.length && (
        <Link
          href={`${base}/devis` as AnyRoute}
          className="flex min-h-13 items-center gap-1 border-t border-border px-4 font-semibold text-primary-strong hover:bg-background sm:px-6"
        >
          {t.allQuotes}
          <ChevronRight aria-hidden="true" className="size-5" />
        </Link>
      )}
    </section>
  );
}

/** Le geste d'un devis : le modifier, relancer le client, terminer le brouillon ; sinon l'ouvrir. */
function quoteAction(q: Quote, now: Date): "modifier" | "relancer" | "terminer" | "ouvrir" {
  if (q.status === "revision_demandee") return "modifier";
  if (q.status === "brouillon") return "terminer";
  const { sentAt, remindedAt } = q;
  // `undefined` : la base ne sait pas encore relancer ce devis.
  if (remindedAt === undefined) return "ouvrir";
  return quoteReminderState({ sentAt, remindedAt }, now) === "possible" ? "relancer" : "ouvrir";
}

function QuoteLine({
  quote: q,
  now,
  base,
  primary,
}: {
  quote: Quote;
  now: Date;
  base: string;
  primary: boolean;
}) {
  const action = quoteAction(q, now);
  const editor = `${base}/chantiers/${q.chantierId}/devis`;
  const href = action === "terminer" ? editor : `${base}/chantiers/${q.chantierId}`;
  const link = action === "modifier" || action === "terminer" ? editor : href;
  return (
    <Line
      object={q.status === "brouillon" ? "plume" : "signature"}
      href={href}
      title={q.title}
      detail={
        <>
          {q.clientName && `${q.clientName} · `}
          {q.status === "brouillon"
            ? t.draft
            : q.status === "revision_demandee"
              ? t.revision
              : q.remindedAt
                ? t.remindedAgo(formatTimeAgo(q.remindedAt, now))
                : q.sentAt && (
                    <>
                      <span className="@max-lg:hidden">{t.sent} </span>
                      {formatTimeAgo(q.sentAt, now)}
                    </>
                  )}
        </>
      }
      amountCents={q.totalTtcCents}
      side={
        action === "relancer" ? (
          <QuoteRemindButton
            quoteId={q.quoteId}
            sentAt={q.sentAt}
            remindedAt={q.remindedAt}
            now={now}
            primary={primary}
            size="md"
            block
          />
        ) : (
          <Link
            href={link as AnyRoute}
            aria-label={t.actionOn(t.actions[action], q.title)}
            className={buttonClasses({
              variant: primary ? "primary" : "outline",
              size: "md",
              block: true,
            })}
          >
            {t.actions[action]}
          </Link>
        )
      }
      sideOnPhone={primary}
    />
  );
}

/** Une ligne d'argent : objet, titre, précision, montant, et son bouton. Toute la ligne s'ouvre. */
function Line({
  object,
  href,
  external = false,
  title,
  detail,
  note = null,
  late = false,
  amountCents,
  side = null,
  sideOnPhone = false,
  below = null,
}: {
  object: ObjectName;
  href: string;
  external?: boolean;
  title: string;
  detail: ReactNode;
  note?: string | null;
  late?: boolean;
  amountCents: number | null;
  /** Bouton à droite ; sur une carte étroite, pleine largeur ou remplacé par la flèche. */
  side?: ReactNode;
  sideOnPhone?: boolean;
  /** Boutons sous la ligne (paiements dus). */
  below?: ReactNode;
}) {
  const link =
    "line-clamp-2 font-semibold text-pretty @lg:line-clamp-none after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-4 focus-visible:after:ring-primary/20 focus-visible:after:ring-inset";
  return (
    <li className="relative flex flex-wrap items-center gap-x-3 gap-y-3 px-4 py-3.5 transition-colors hover:bg-background/60 sm:px-6 @lg:gap-x-4">
      <RealObject name={object} className="size-10 shrink-0 @lg:size-11" />
      <span className="flex min-w-0 flex-1 flex-col">
        {external ? (
          <a href={href} target="_blank" rel="noopener" className={link}>
            {title}
          </a>
        ) : (
          <Link href={href as AnyRoute} className={link}>
            {title}
          </Link>
        )}
        {detail && (
          <span className={`text-sm ${late ? "text-danger" : "text-muted-foreground"}`}>
            {detail}
          </span>
        )}
        {note && <span className="text-sm text-muted-foreground">{note}</span>}
      </span>
      {amountCents !== null && (
        <b className="font-display text-[1.0625rem] whitespace-nowrap tabular-nums @lg:text-xl">
          {money(amountCents)}
        </b>
      )}
      {side && (
        <span className={`relative z-[1] @lg:w-28 ${sideOnPhone ? "w-full" : "hidden @lg:block"}`}>
          {side}
        </span>
      )}
      {side && !sideOnPhone && (
        <ChevronRight
          aria-hidden="true"
          className="-ml-1 size-5 shrink-0 text-subtle-foreground @lg:hidden"
        />
      )}
      {below && (
        <span className="relative z-[1] flex w-full flex-wrap items-start gap-2 @lg:pl-15">
          {below}
        </span>
      )}
    </li>
  );
}
