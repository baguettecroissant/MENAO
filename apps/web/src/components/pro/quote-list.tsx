"use client";

import {
  matchesMoneyQuery,
  MONEY_SEARCH_MIN,
  quoteAwaitsReply,
  quoteFigures,
  quoteGroups,
  quoteOpeningState,
  quoteReminderState,
} from "@menao/core";
import { FileCheck2, FileClock, Layers } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { ListHeader, ListPanel, ListRow, type ListTone } from "@/components/list-kit";
import { MiniSheet } from "@/components/objects/sheet";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDayMonthAbbr, formatTime } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { ExampleBadge } from "./examples";
import { Fold, FoldGroup } from "./fold";
import { MoneySearch } from "./money-search";
import { quoteOpeningText } from "./quote-opening-line";
import { QuoteRemindButton } from "./quote-remind-button";

const t = fr.pro.quote;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const dayShort = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  timeZone: "Europe/Paris",
});

const statusTone = {
  brouillon: "neutral",
  envoye: "primary",
  signe: "success",
  refuse: "danger",
  revision_demandee: "warning",
  remplace: "neutral",
} as const satisfies Record<string, ListTone>;

/** Devis de la liste (ligne de artisan_quotes). */
export type QuoteListItem = {
  quote_id: string;
  chantier_id: string;
  status: keyof typeof statusTone;
  title: string;
  client_name: string | null;
  line_count: number;
  total_ttc_cents: number;
  numero: string | null;
  sent_at: string | null;
  appointment_at: string | null;
  version: number;
  updated_at: string;
  /** Suivi d'ouverture (F-306) : nul ou absent sans suivi (exemples compris). */
  open_count?: number | null;
  last_opened_at?: string | null;
};

/** « Ouvert … » ou « Pas encore ouvert » d'un devis envoyé, sinon rien. */
function openingText(q: QuoteListItem): string | null {
  const state = quoteOpeningState(
    typeof q.open_count === "number"
      ? { open_count: q.open_count, last_opened_at: q.last_opened_at ?? null }
      : null,
    quoteAwaitsReply(q.status),
  );
  return state ? quoteOpeningText(state) : null;
}

/** Au-delà, les devis signés sont repliés en une ligne. */
const SIGNED_OPEN = 3;

/**
 * Devis de l'artisan (F-454, ADR 0616), une seule page : ceux à envoyer, ceux qui attendent la
 * réponse du client (« Relancer » d'un toucher), les signés, puis les refusés et remplacés repliés.
 * Exemples (ADR 0184) : pastille « Exemple », liens vers les pages d'exemples (`base`).
 */
export function QuoteList({
  quotes,
  reminders = null,
  now = new Date(),
  justSentTo = null,
  base = "/pro",
  example = false,
}: {
  quotes: readonly QuoteListItem[];
  /** Dernière relance des devis en attente ; null : inconnue, « Relancer » n'est pas proposé. */
  reminders?: Record<string, string | null> | null;
  now?: Date;
  /** Client du devis qui vient d'être envoyé (maquette « Devis envoyé »). */
  justSentTo?: string | null;
  base?: string;
  example?: boolean;
}) {
  const [query, setQuery] = useState("");
  const searching = query.trim() !== "";
  /** Devis du groupe qui répondent à la recherche (F-491) : tous sans recherche. */
  const found = <Q extends QuoteListItem>(rows: readonly Q[]) =>
    rows.filter((q) =>
      matchesMoneyQuery(
        { texts: [q.client_name, q.numero, q.title], amountsCents: [q.total_ttc_cents] },
        query,
      ),
    );
  const groups = quoteGroups(
    quotes.map((q) => ({ ...q, chantierId: q.chantier_id, sentAt: q.sent_at })),
  );
  const { signRate, pendingCents } = quoteFigures(
    quotes.map((q) => ({ status: q.status, totalTtcCents: q.total_ttc_cents, sentAt: q.sent_at })),
  );
  const row = (q: QuoteListItem) => {
    const draft = q.status === "brouillon";
    const waiting = quoteAwaitsReply(q.status);
    // Nouvelle version demandée par le client : il attend, cela se dit.
    const asked = draft && groups.revising.has(q.chantier_id);
    const remindedAt = reminders?.[q.quote_id];
    const remindable =
      waiting &&
      remindedAt !== undefined &&
      quoteReminderState({ sentAt: q.sent_at, remindedAt }, now) !== "trop_tot";
    return (
      <ListRow
        key={q.quote_id}
        href={`${base}/chantiers/${q.chantier_id}${draft ? "/devis" : ""}`}
        label={t.list.open(q.title)}
        visual={<MiniSheet signed={q.status === "signe"} />}
        title={q.title}
        badge={example ? <ExampleBadge /> : undefined}
        detail={
          <>
            {[
              q.client_name,
              draft && t.lineCount(q.line_count),
              draft && q.version > 1 && t.list.version(q.version),
              draft &&
                q.appointment_at &&
                t.list.visit(
                  dayShort.format(new Date(q.appointment_at)),
                  formatTime(q.appointment_at),
                ),
              !draft && q.sent_at && t.list.sentDay(formatDayMonthAbbr(q.sent_at)),
              openingText(q),
            ]
              .filter(Boolean)
              .join(" · ")}
            {/* Le numéro est dans le devis et sa fiche : au téléphone, la place va au suivi. */}
            {q.numero && (
              <span className="max-sm:sr-only">
                {" · "}
                <span className="whitespace-nowrap">N° {q.numero}</span>
              </span>
            )}
          </>
        }
        value={q.line_count > 0 ? euros.format(q.total_ttc_cents / 100) : undefined}
        // Le groupe dit déjà « à envoyer », « en attente » ou « signé ».
        status={
          asked
            ? { text: t.list.statuses.revision_demandee, tone: "warning" }
            : draft || waiting || q.status === "signe"
              ? undefined
              : {
                  text: q.status === "remplace" ? t.list.replaced : t.list.statuses[q.status],
                  tone: statusTone[q.status],
                }
        }
        trailing={
          remindable ? (
            <QuoteRemindButton
              quoteId={q.quote_id}
              sentAt={q.sent_at}
              remindedAt={remindedAt}
              now={now}
            />
          ) : undefined
        }
        trailingBelow
      />
    );
  };
  const open = [
    { id: "devis-a-envoyer", title: t.list.filterToSend, rows: found(groups.toSend), cents: null },
    {
      id: "devis-en-attente",
      title: t.list.waiting,
      rows: found(groups.waiting),
      // Le total du groupe entier : pas pendant une recherche, qui n'en montre qu'une partie.
      cents: searching ? null : pendingCents,
    },
  ].filter((group) => group.rows.length > 0);
  const folded = [
    {
      title: t.list.signed,
      rows: found(groups.signed),
      icon: FileCheck2,
      open: searching || open.length === 0 || groups.signed.length <= SIGNED_OPEN,
    },
    { title: t.list.past, rows: found(groups.past), icon: FileClock, open: searching },
  ].filter((group) => group.rows.length > 0);
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 pt-5 pb-10 sm:px-6">
        <div className="flex flex-col gap-4">
          <ListHeader
            title={t.list.title}
            level={2}
            detail={signRate === null ? undefined : t.list.signRate(fr.review.percent(signRate))}
            actions={
              // Lot 104 (ADR 0447) : la bibliothèque s'ouvre depuis les devis ; les réglages de
              // devis sont dans le bouton « Réglages » d'Argent.
              <Link
                href={`${base}/bibliotheque` as AnyRoute}
                className="inline-flex min-h-10 items-center gap-2 rounded-pill border border-border bg-surface px-4 text-sm font-semibold text-foreground hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
              >
                <Layers aria-hidden="true" className="size-4" />
                {fr.pro.space.library}
              </Link>
            }
          />
          {justSentTo !== null && <Alert tone="success">{t.list.sentNotice(justSentTo)}</Alert>}
        </div>
        {quotes.length === 0 && <EmptyState illustration="devis">{t.list.empty}</EmptyState>}
        {quotes.length >= MONEY_SEARCH_MIN && <MoneySearch value={query} onChange={setQuery} />}
        {searching && open.length + folded.length === 0 && (
          <p className="text-sm text-muted-foreground">{t.elite.pastQuotesNoMatch}</p>
        )}
        {open.map((group) => (
          <section key={group.id} aria-labelledby={group.id} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 px-0.5">
              <h3 id={group.id} className="text-[1.3125rem] leading-tight">
                {group.title}
              </h3>
              {group.cents !== null && (
                <span className="ml-auto font-display text-[1.3125rem] font-bold tabular-nums">
                  {euros.format(group.cents / 100)}
                </span>
              )}
            </div>
            <ListPanel label={group.title}>{group.rows.map(row)}</ListPanel>
          </section>
        ))}
        {folded.length > 0 && (
          <FoldGroup>
            {folded.map((group) => (
              <Fold
                key={`${group.title}-${searching}`}
                icon={group.icon}
                title={group.title}
                detail={t.list.count(group.rows.length)}
                open={group.open}
                flush
              >
                <ul aria-label={group.title} className="divide-y divide-border">
                  {group.rows.map(row)}
                </ul>
              </Fold>
            ))}
          </FoldGroup>
        )}
      </div>
    </main>
  );
}
