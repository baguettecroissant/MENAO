"use client";

import {
  invoiceDues,
  invoiceElectronicMention,
  invoiceFigures,
  matchesMoneyQuery,
  MONEY_SEARCH_MIN,
  netToPayCents,
  parisToday,
  type InvoiceEReporting,
} from "@menao/core";
import { useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { ListHeader, ListRow } from "@/components/list-kit";
import { MoreMenu } from "@/components/more-menu";
import { MiniSheet } from "@/components/objects/sheet";
import { fr } from "@/i18n/fr";
import { formatDayMonthAbbr } from "@/lib/format";
import { ExampleBadge, ExampleLock } from "./examples";
import { FreeInvoiceButton } from "./free-invoice";
import { BeforeMenao } from "./import/before-menao";
import { MoneySearch } from "./money-search";
import { MonthLists } from "./month-lists";
import { CreditNoteDrawer } from "./invoice-drawers";
import { SettlementDrawer } from "./settlement-drawer";
import type { ArchivedInvoice } from "@/lib/artisan/archived-invoices";
import { settleInvoice } from "@/lib/artisan/money-actions";

const t = fr.pro.invoices;
const tr = fr.pro.reprise;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const roundEuros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

type Snapshot = {
  client?: { first_name?: string | null; last_name?: string | null; company?: string | null };
  chantier?: { title?: string };
  invoice?: { payment?: { method?: string }; title?: string; credited?: { numero?: string } };
  /** Acompte d'avenant ou avoir de trop-perçu (lot 112 F2). */
  amendment?: { number?: number };
};

/** Client de la copie figée : sa société, sinon son nom. */
const clientOf = ({ client }: Snapshot) =>
  client?.company || [client?.first_name, client?.last_name].filter(Boolean).join(" ");

/** Facture de la liste (table invoices) ; `document` : copie figée à l'émission. */
export type InvoiceListItem = {
  id: string;
  numero: string;
  kind: keyof typeof t.kinds;
  issued_on: string;
  total_ttc_cents: number;
  document: unknown;
  /** Facture libre (lot 111 C2a) : règlement et échéance ; avoir : facture annulée. */
  paid_on?: string | null;
  due_on?: string | null;
  credited_invoice_id?: string | null;
  /** Retenue de garantie prise sur la facture (lot 114) : le client paie le TTC moins elle. */
  retention_cents?: number;
};

/**
 * Factures de l'artisan (F-35), rangées par mois avec leur total (F-454, ADR 0616) : émises en son
 * nom à chaque paiement, une ligne par facture (PDF dans un nouvel onglet). Exporter et envoi au comptable dans « … ».
 * Exemples (ADR 0184) : pastille « Exemple », PDF et menu inactifs.
 */
export function InvoiceList({
  invoices,
  example = false,
  accounting = true,
  artisanId = null,
  ereporting = null,
  archive = [],
  openArchive = false,
}: {
  invoices: readonly InvoiceListItem[];
  /** Déclaration des ventes aux particuliers (lot 121) : mention sous chaque facture. */
  ereporting?: InvoiceEReporting | null;
  example?: boolean;
  /** Export et envoi au comptable : le patron seulement (ADR 0241). */
  accounting?: boolean;
  /** Facture libre, avoir et règlement (lot 111 C2a) : le patron, hors exemples. */
  artisanId?: string | null;
  /** Factures d'avant MENAO (F-519), reprises en PDF : rangées à part, jamais additionnées. */
  archive?: readonly ArchivedInvoice[];
  openArchive?: boolean;
}) {
  const [before, setBefore] = useState(openArchive);
  const manage = accounting && !example && artisanId !== null;
  const [crediting, setCrediting] = useState<{
    id: string;
    numero: string;
    remainingCents: number;
    /** « Corriger et renvoyer » (lot 122) : motif prérempli et explication. */
    reason?: string;
    notice?: string;
  } | null>(null);
  const [settling, setSettling] = useState<InvoiceListItem | null>(null);
  const [query, setQuery] = useState("");
  const [onlyDue, setOnlyDue] = useState(false);
  const today = parisToday();
  // Avoirs émis sur chaque facture (montant TTC), et factures libres ou de situation à encaisser.
  const { credited, dues, totalCents, lateCents } = invoiceDues(
    invoices.map((i) => ({
      id: i.id,
      kind: i.kind,
      totalTtcCents: i.total_ttc_cents,
      paidOn: i.paid_on,
      dueOn: i.due_on,
      retentionCents: i.retention_cents,
      creditedInvoiceId: i.credited_invoice_id,
    })),
    today,
  );
  const electronicOf = (invoice: InvoiceListItem) =>
    example ? null : invoiceElectronicMention(ereporting, invoice, today);
  const mentionOf = (invoice: InvoiceListItem) => {
    const m = electronicOf(invoice);
    if (!m) return null;
    if (m.source === "ereporting") return t.ereporting[m.state];
    const label = t.einvoiceSend.states[m.state] ?? null;
    return label && m.note ? t.einvoiceSend.withNote(label, m.note) : label;
  };
  const isToPay = (i: InvoiceListItem) => dues.has(i.id);
  /** Facture refusée par le client pro (lot 122), à corriger et renvoyer. */
  const refusedBy = (i: InvoiceListItem) => {
    const electronic = electronicOf(i);
    return electronic?.source === "emission" && electronic.state === "refusee" ? electronic : null;
  };
  const isToCorrect = (i: InvoiceListItem) =>
    i.kind !== "avoir" && i.total_ttc_cents > (credited.get(i.id) ?? 0) && refusedBy(i) !== null;
  const figures = invoiceFigures(
    invoices.map((i) => ({
      issuedOn: i.issued_on,
      totalTtcCents: i.kind === "avoir" ? -i.total_ttc_cents : i.total_ttc_cents,
    })),
    today,
  );
  // Recherche et « À régler » (F-491) : sur la liste déjà lue, tous les mois trouvés ouverts.
  const old = before && archive.length > 0;
  const searching = onlyDue || query.trim() !== "";
  const shown = invoices.filter((i) => {
    const doc = i.document as Snapshot;
    return (
      (!onlyDue || isToPay(i)) &&
      matchesMoneyQuery(
        {
          texts: [clientOf(doc), i.numero, doc.invoice?.title, doc.chantier?.title],
          amountsCents: [i.total_ttc_cents, ...(dues.has(i.id) ? [dues.get(i.id)!.cents] : [])],
        },
        query,
      )
    );
  });
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-5 px-4 pt-5 pb-10 sm:px-6">
        <ListHeader
          level={2}
          title={t.title}
          detail={
            figures.yearCents > 0
              ? t.yearLine(roundEuros.format(Math.round(figures.yearCents / 100)))
              : undefined
          }
          actions={
            <div className="flex items-center gap-2">
              {manage && artisanId && <FreeInvoiceButton artisanId={artisanId} />}
              {accounting && (
                <ExampleLock locked={example}>
                  <MoreMenu
                    label={fr.pro.lists.more}
                    items={[
                      ...(invoices.length > 0
                        ? [
                            {
                              kind: "download" as const,
                              href: "/pro/factures/export",
                              label: t.export,
                            },
                          ]
                        : []),
                      {
                        kind: "link" as const,
                        href: "/pro/comptable",
                        label: fr.pro.accountant.link,
                      },
                    ]}
                  />
                </ExampleLock>
              )}
            </div>
          }
        />
        {archive.length > 0 && (
          <div
            role="group"
            aria-label={tr.when}
            className="flex gap-1 rounded-pill bg-[#efe8d8] p-1 sm:self-start"
          >
            {[false, true].map((past) => (
              <button
                key={String(past)}
                type="button"
                aria-pressed={before === past}
                onClick={() => setBefore(past)}
                className="min-h-11 flex-1 rounded-pill px-4 text-[0.9375rem] leading-tight font-semibold whitespace-nowrap focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none aria-pressed:bg-surface aria-pressed:shadow-sm sm:px-6"
              >
                {past ? tr.beforeMenao : tr.withMenao}
              </button>
            ))}
          </div>
        )}
        {!old && totalCents > 0 && (
          <p className="px-0.5 font-semibold tabular-nums">
            {t.outstanding(euros.format(totalCents / 100))}
            {lateCents > 0 && (
              <span className="text-danger">
                , {t.outstandingLate(euros.format(lateCents / 100))}
              </span>
            )}
          </p>
        )}
        {!old && invoices.length >= MONEY_SEARCH_MIN && (
          <MoneySearch value={query} onChange={setQuery}>
            {(dues.size > 0 || onlyDue) && (
              <button
                type="button"
                aria-pressed={onlyDue}
                onClick={() => setOnlyDue(!onlyDue)}
                className="h-12 shrink-0 rounded-pill border border-border bg-surface px-5 text-base font-semibold text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:text-primary-strong sm:text-[0.9375rem]"
              >
                {t.toPay}
              </button>
            )}
          </MoneySearch>
        )}
        {old ? (
          <BeforeMenao invoices={archive} />
        ) : invoices.length === 0 ? (
          <EmptyState illustration="documents">
            {archive.length > 0 ? tr.firstInvoice : t.empty}
          </EmptyState>
        ) : shown.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.noResults}</p>
        ) : (
          <MonthLists
            key={searching ? "recherche" : "liste"}
            open={searching ? Infinity : undefined}
            rows={shown}
            dateOf={(i) => i.issued_on}
            centsOf={(i) => (i.kind === "avoir" ? -i.total_ttc_cents : i.total_ttc_cents)}
            countOf={(rows) => {
              const credits = rows.filter((i) => i.kind === "avoir").length;
              const count = rows.length - credits;
              return [count > 0 && t.countLine(count), credits > 0 && t.countCredits(credits)]
                .filter(Boolean)
                .join(" · ");
            }}
            pendingOf={(rows) => {
              const unpaid = rows.filter(isToPay).length;
              const toCorrect = rows.filter(isToCorrect).length;
              return (
                [unpaid > 0 && t.countToPay(unpaid), toCorrect > 0 && t.countRefused(toCorrect)]
                  .filter(Boolean)
                  .join(" · ") || null
              );
            }}
          >
            {(invoice) => {
              const doc = invoice.document as Snapshot;
              const client = clientOf(doc);
              const creditedCents = credited.get(invoice.id) ?? 0;
              const retentionCents = invoice.retention_cents ?? 0;
              // Un avoir porte sur le TTC ; le client, lui, paie le TTC moins la retenue.
              const remainingCents = invoice.total_ttc_cents - creditedCents;
              const avoir = invoice.kind === "avoir";
              const toPay = isToPay(invoice);
              const lateDays = dues.get(invoice.id)?.lateDays ?? 0;
              // Facture refusée par le client pro (lot 122) : avoir prérempli, l'artisan valide.
              const refused = refusedBy(invoice);
              const menu = manage
                ? [
                    ...(toPay
                      ? [
                          {
                            kind: "action" as const,
                            label: t.settle,
                            onSelect: () => setSettling(invoice),
                          },
                        ]
                      : []),
                    ...(!avoir && remainingCents > 0 && refused
                      ? [
                          {
                            kind: "action" as const,
                            label: t.einvoiceSend.correct,
                            onSelect: () =>
                              setCrediting({
                                id: invoice.id,
                                numero: invoice.numero,
                                remainingCents,
                                reason: t.einvoiceSend.correctReason(refused.note),
                                notice: t.einvoiceSend.correctNotice,
                              }),
                          },
                        ]
                      : []),
                    ...(!avoir && remainingCents > 0
                      ? [
                          {
                            kind: "action" as const,
                            label: fr.pro.creditNote.open,
                            onSelect: () =>
                              setCrediting({
                                id: invoice.id,
                                numero: invoice.numero,
                                remainingCents,
                              }),
                          },
                        ]
                      : []),
                  ]
                : [];
              return (
                <ListRow
                  key={invoice.id}
                  href={example ? undefined : `/factures/${invoice.id}/pdf`}
                  external
                  label={t.view(invoice.numero)}
                  // Menu « … » à droite : sur téléphone, la place va au nom du client.
                  visual={
                    <span className={manage ? "max-sm:hidden" : undefined}>
                      <MiniSheet kind={avoir ? "avoir" : toPay ? "a_payer" : "facture"} />
                    </span>
                  }
                  title={client || invoice.numero}
                  badge={example ? <ExampleBadge /> : undefined}
                  detail={[
                    invoice.numero,
                    formatDayMonthAbbr(invoice.issued_on),
                    avoir && doc.invoice?.credited?.numero
                      ? t.creditOf(doc.invoice.credited.numero)
                      : null,
                    typeof doc.amendment?.number === "number"
                      ? fr.clientAmendment.document(doc.amendment.number)
                      : null,
                    retentionCents > 0
                      ? t.netOfRetention(
                          euros.format(
                            netToPayCents(invoice.total_ttc_cents, retentionCents) / 100,
                          ),
                          euros.format(retentionCents / 100),
                        )
                      : null,
                    toPay && invoice.due_on ? t.dueBy(formatDayMonthAbbr(invoice.due_on)) : null,
                    creditedCents > 0
                      ? remainingCents <= 0
                        ? t.credited
                        : t.partlyCredited(euros.format(creditedCents / 100))
                      : null,
                    mentionOf(invoice),
                    // Règlement noté par l'entreprise (lot 111 C1) : son moyen.
                    doc.invoice?.payment?.method
                      ? `${fr.pro.settlement.methods[doc.invoice.payment.method] ?? ""} · ${fr.pro.settlement.recorded}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  context={doc.invoice?.title ?? doc.chantier?.title ?? ""}
                  value={euros.format(
                    (avoir ? -invoice.total_ttc_cents : invoice.total_ttc_cents) / 100,
                  )}
                  status={
                    lateDays > 0
                      ? { text: t.late(lateDays), tone: "danger" }
                      : toPay
                        ? { text: t.toPay, tone: "warning" }
                        : { text: t.kinds[invoice.kind], tone: avoir ? "neutral" : "success" }
                  }
                  trailing={
                    manage ? (
                      menu.length > 0 ? (
                        <MoreMenu label={t.rowMenu(invoice.numero)} items={menu} compact />
                      ) : (
                        <span aria-hidden="true" className="block size-11" />
                      )
                    ) : undefined
                  }
                />
              );
            }}
          </MonthLists>
        )}
      </div>
      {crediting && <CreditNoteDrawer invoice={crediting} onClose={() => setCrediting(null)} />}
      {settling && (
        <SettlementDrawer
          heading={`${t.kinds[settling.kind]} ${settling.numero}`}
          amountCents={dues.get(settling.id)?.cents ?? null}
          clientName={clientOf(settling.document as Snapshot) || null}
          onRecord={({ method, receivedOn, reference }) =>
            settleInvoice({ invoiceId: settling.id, method, receivedOn, reference })
          }
          onClose={() => setSettling(null)}
        />
      )}
    </main>
  );
}
