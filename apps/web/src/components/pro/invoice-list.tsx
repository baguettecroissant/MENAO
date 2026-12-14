import { invoiceFigures, parisToday } from "@menao/core";
import { Receipt } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { ListHeader, ListPanel, ListRow } from "@/components/list-kit";
import { MoreMenu } from "@/components/more-menu";
import { fr } from "@/i18n/fr";
import { MoneyFigures } from "./money-figures";
import { ExampleBadge, ExampleLock } from "./examples";

const t = fr.pro.invoices;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const roundEuros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const shortDate = new Intl.DateTimeFormat("fr-FR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Europe/Paris",
});

type Snapshot = {
  client?: { first_name?: string | null; last_name?: string | null };
  chantier?: { title?: string };
  invoice?: { payment?: { method?: string } };
};

/** Facture de la liste (table invoices) ; `document` : copie figée à l'émission. */
export type InvoiceListItem = {
  id: string;
  numero: string;
  kind: keyof typeof t.kinds;
  issued_on: string;
  total_ttc_cents: number;
  document: unknown;
};

/**
 * Factures de l'artisan (F-35), en lignes (ADR 0189) : émises en son nom à chaque paiement, une
 * ligne par facture (PDF dans un nouvel onglet). Exporter et envoi au comptable dans « … ».
 * Exemples (ADR 0184) : pastille « Exemple », PDF et menu inactifs.
 */
export function InvoiceList({
  invoices,
  example = false,
  accounting = true,
}: {
  invoices: readonly InvoiceListItem[];
  example?: boolean;
  /** Export et envoi au comptable : le patron seulement (ADR 0241). */
  accounting?: boolean;
}) {
  const fig = fr.pro.sheet.figures;
  const figures = invoiceFigures(
    invoices.map((i) => ({ issuedOn: i.issued_on, totalTtcCents: i.total_ttc_cents })),
    parisToday(),
  );
  return (
    <main className="flex-1">
      <div className="mx-auto flex w-full max-w-app flex-col gap-5 px-4 pt-5 pb-10 sm:px-6">
        <MoneyFigures
          label={fig.invoicesLabel}
          cells={[
            {
              label: fig.invoicedMonth,
              value: roundEuros.format(Math.round(figures.monthCents / 100)),
              hint: fig.invoicedMonthHint(figures.monthCount),
            },
            {
              label: fig.invoicedYear,
              value: roundEuros.format(Math.round(figures.yearCents / 100)),
              hint: fig.invoicedHint,
            },
          ]}
        />
        <ListHeader
          level={2}
          title={t.title}
          actions={
            accounting && (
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
            )
          }
        />
        {invoices.length === 0 ? (
          <EmptyState illustration="documents">{t.empty}</EmptyState>
        ) : (
          <ListPanel label={t.title}>
            {invoices.map((invoice) => {
              const doc = invoice.document as Snapshot;
              const client = [doc.client?.first_name, doc.client?.last_name]
                .filter(Boolean)
                .join(" ");
              return (
                <ListRow
                  key={invoice.id}
                  href={example ? undefined : `/factures/${invoice.id}/pdf`}
                  external
                  label={t.view(invoice.numero)}
                  icon={{ icon: Receipt, tone: "success" }}
                  title={client || invoice.numero}
                  badge={example ? <ExampleBadge /> : undefined}
                  detail={[
                    invoice.numero,
                    shortDate.format(new Date(invoice.issued_on)),
                    // Règlement noté par l'entreprise (lot 111 C1) : son moyen.
                    doc.invoice?.payment?.method
                      ? `${fr.pro.settlement.methods[doc.invoice.payment.method] ?? ""} · ${fr.pro.settlement.recorded}`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                  context={doc.chantier?.title ?? ""}
                  value={euros.format(invoice.total_ttc_cents / 100)}
                  status={{ text: t.kinds[invoice.kind], tone: "success" }}
                />
              );
            })}
          </ListPanel>
        )}
      </div>
    </main>
  );
}
