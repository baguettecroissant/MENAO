import type { MoneyOverview } from "@menao/core";
import Link from "next/link";
import { Card } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDay } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.moneyOverview;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);

/** « À vérifier » : paiements reçus dont la facture n'a pas pu être émise (F-87, ADR 0237). */
export function MoneyWithoutInvoice({
  items,
  base = "/pro",
}: {
  items: MoneyOverview["withoutInvoice"];
  base?: string;
}) {
  if (items.length === 0) return null;
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t.checkTitle}</h2>
      <ul className="flex flex-col divide-y divide-border">
        {items.map((item) => (
          <li
            key={`${item.chantierId}-${item.kind}-${item.paidAt}`}
            className="flex items-start justify-between gap-3 py-2.5 first:pt-0"
          >
            <span className="flex min-w-0 flex-col">
              <Link
                href={`${base}/chantiers/${item.chantierId}` as AnyRoute}
                className="text-sm font-semibold hover:underline max-sm:line-clamp-2 sm:truncate"
              >
                {item.chantier}
              </Link>
              <span className="text-[0.8125rem] text-muted-foreground">
                {t.withoutInvoice(t.kinds[item.kind] ?? "")}
                {item.paidAt ? ` · ${formatDay(item.paidAt)}` : ""}
              </span>
            </span>
            <span className="shrink-0 text-sm font-semibold whitespace-nowrap tabular-nums">
              {money(item.amountCents)}
            </span>
          </li>
        ))}
      </ul>
      <p className="text-[0.8125rem] text-muted-foreground">
        {t.withoutInvoiceHint}{" "}
        <Link href="/pro/aide" className="font-semibold text-primary-strong hover:underline">
          {t.help}
        </Link>
      </p>
    </Card>
  );
}

/**
 * « À rembourser » (lot 112 F2) : avoirs de trop-perçu pas encore remboursés, rappelés dans Argent
 * quelle que soit la formule (F-297), avec le lien vers l'avenant pour rembourser.
 */
export function MoneyRefunds({
  refunds,
  base = "/pro",
}: {
  refunds: MoneyOverview["refunds"];
  base?: string;
}) {
  if (refunds.length === 0) return null;
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">{t.refundsTitle}</h2>
      <ul className="flex flex-col divide-y divide-border">
        {refunds.map((item) => (
          <li
            key={item.invoiceId}
            className="flex items-start justify-between gap-3 py-2.5 first:pt-0"
          >
            <span className="flex min-w-0 flex-col">
              <Link
                href={`${base}/chantiers/${item.chantierId}` as AnyRoute}
                className="text-sm font-semibold hover:underline max-sm:line-clamp-2 sm:truncate"
              >
                {item.client || item.chantier}
              </Link>
              <span className="text-[0.8125rem] text-muted-foreground">
                {t.refundItem(item.numero, item.amendmentNumber)}
                {item.since ? ` · ${formatDay(item.since)}` : ""}
              </span>
            </span>
            <span className="flex shrink-0 flex-col items-end gap-1.5">
              <span className="text-sm font-semibold whitespace-nowrap tabular-nums">
                {money(item.amountCents)}
              </span>
              <Link
                href={
                  `${base}/chantiers/${item.chantierId}/avenants/${item.amendmentId}` as AnyRoute
                }
                className="text-sm font-semibold text-primary-strong hover:underline"
              >
                {t.refundOpen}
              </Link>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
