import {
  canRemindNow,
  daysSince,
  nextAutoReminder,
  openItemLevel,
  openTotalCents,
  type MoneyOpenItem,
  type MoneyOverview,
} from "@menao/core";
import type { Route } from "next";
import Link from "next/link";
import { ExampleLock } from "@/components/pro/examples";
import { AutoRemindersForm, RemindButton } from "@/components/pro/money-reminders";
import { InvoiceSettleButton } from "@/components/pro/invoice-drawers";
import { MoneyRetentions } from "@/components/pro/money-retentions";
import { MoneyTransfers } from "@/components/pro/money-transfers";
import { SettlementButton } from "@/components/pro/settlement-drawer";
import { Card, StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDay } from "@/lib/format";

const t = fr.pro.moneyOverview;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);

function ReminderTrail({ sent }: { sent: number }) {
  const done = Math.min(3, sent);
  return (
    <span
      role="img"
      aria-label={t.remindersDone(done)}
      className="inline-flex items-center gap-1.5"
    >
      {t.autoSteps.map(([step], i) => (
        <span key={step} className="inline-flex items-center gap-1.5">
          {i > 0 && (
            <span
              aria-hidden="true"
              className={`h-0.5 w-4 sm:w-5 ${i < done ? "bg-foreground" : "bg-border"}`}
            />
          )}
          <span
            className={`inline-flex items-center gap-1 text-xs font-semibold ${i < done ? "text-foreground" : "text-muted-foreground"}`}
          >
            <span
              aria-hidden="true"
              className={`size-2.5 rounded-full ${i < done ? "bg-foreground" : "border-2 border-border-strong bg-surface"}`}
            />
            {step}
          </span>
        </span>
      ))}
    </span>
  );
}

/**
 * Ce qui reste à encaisser, les relances automatiques et les paiements sans facture : partie du
 * « Suivi » (F-87, ADR 0237) affichée dans la Vue d'ensemble d'Argent (lot 104, ADR 0447) pour
 * les formules qui comprennent l'agent comptable avancé.
 */
export function MoneyFollowUp({
  overview,
  now,
  base = "/pro",
  example = false,
}: {
  overview: MoneyOverview;
  now: Date;
  base?: string;
  example?: boolean;
}) {
  const info = (item: MoneyOpenItem) => {
    if (item.lastReminder) return t.lastReminder(formatDay(item.lastReminder), item.reminders);
    const next = overview.autoReminders ? nextAutoReminder(item.since, now) : null;
    return next ? t.nextAuto(formatDay(next)) : null;
  };
  const count = overview.open.length + overview.openInvoices.length;
  return (
    <div className="@container">
      <div className="grid grid-cols-1 items-start gap-5 @4xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <section
            aria-labelledby="a-encaisser"
            className="@container overflow-hidden rounded-card border border-border bg-surface shadow-card"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2 px-4 pt-4 pb-3 sm:px-5">
              <h2 id="a-encaisser" className="text-lg font-semibold">
                {t.openTitle}
              </h2>
              {count > 0 && (
                <span className="text-sm text-muted-foreground">
                  {t.openTotal(
                    money(openTotalCents([...overview.open, ...overview.openInvoices])),
                    count,
                  )}
                </span>
              )}
            </div>
            {count === 0 ? (
              <p className="border-t border-border px-4 py-5 text-sm text-muted-foreground sm:px-5">
                {t.openEmpty}
              </p>
            ) : (
              <>
                <div
                  aria-hidden="true"
                  className="hidden gap-4 bg-background px-5 py-2 text-xs font-bold text-muted-foreground @2xl:flex"
                >
                  <span className="flex-1">{t.columns.item}</span>
                  <span className="w-52 text-center">{t.columns.reminders}</span>
                  <span className="w-52 text-right">{t.columns.amount}</span>
                </div>
                <ul className="flex flex-col">
                  {overview.open.map((item) => {
                    const days = daysSince(item.since, now);
                    const level = openItemLevel(days);
                    const line = info(item);
                    return (
                      <li
                        key={`${item.chantierId}-${item.kind}-${item.amendmentId ?? ""}`}
                        className="flex flex-col gap-2.5 border-t border-border px-4 py-4 sm:px-5 @2xl:flex-row @2xl:items-center @2xl:gap-4"
                      >
                        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                          <div className="flex items-start justify-between gap-3">
                            <span className="flex min-w-0 flex-col">
                              <Link
                                href={`${base}/chantiers/${item.chantierId}` as Route}
                                className="font-semibold hover:underline max-sm:line-clamp-2 sm:truncate"
                              >
                                {item.chantier}
                              </Link>
                              <span className="text-[0.8125rem] text-muted-foreground">
                                {item.kind === "acompte_avenant" && item.amendmentNumber
                                  ? t.amendmentDeposit(item.amendmentNumber)
                                  : t.kinds[item.kind]}
                              </span>
                            </span>
                            <span className="font-semibold whitespace-nowrap tabular-nums @2xl:hidden">
                              {money(item.amountCents)}
                            </span>
                          </div>
                          <span className="flex flex-wrap items-center gap-1.5">
                            {days !== null && (
                              <StatusBadge
                                tone={
                                  level === "en_retard"
                                    ? "danger"
                                    : level === "a_relancer"
                                      ? "warning"
                                      : "neutral"
                                }
                              >
                                {t.dueSince(days)}
                              </StatusBadge>
                            )}
                            {item.failed && <StatusBadge tone="danger">{t.failed}</StatusBadge>}
                          </span>
                          {line && <span className="text-xs text-muted-foreground">{line}</span>}
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-3 @2xl:contents">
                          <span className="@2xl:flex @2xl:w-52 @2xl:justify-center">
                            <ReminderTrail sent={item.reminders} />
                          </span>
                          <span className="flex flex-wrap items-center gap-2 @2xl:w-52 @2xl:flex-col @2xl:items-end">
                            <span className="font-display hidden text-lg font-bold whitespace-nowrap tabular-nums @2xl:block">
                              {money(item.amountCents)}
                            </span>
                            <ExampleLock locked={example}>
                              <RemindButton
                                chantierId={item.chantierId}
                                kind={item.kind}
                                allowed={canRemindNow(item.lastReminder, now)}
                              />
                            </ExampleLock>
                            <ExampleLock locked={example}>
                              <SettlementButton
                                chantierId={item.chantierId}
                                kind={item.kind}
                                amountCents={item.amountCents}
                                clientName={item.chantier}
                                amendmentId={item.amendmentId ?? null}
                                heading={
                                  item.kind === "acompte_avenant" && item.amendmentNumber
                                    ? t.amendmentDeposit(item.amendmentNumber)
                                    : null
                                }
                              />
                            </ExampleLock>
                          </span>
                        </div>
                      </li>
                    );
                  })}
                  {/* Factures libres à régler (lot 111 C2a) : pas de relance, règlement noté. */}
                  {overview.openInvoices.map((item) => {
                    const today = now.toISOString().slice(0, 10);
                    const late = item.dueOn !== null && item.dueOn < today;
                    return (
                      <li
                        key={item.invoiceId}
                        className="flex flex-col gap-2.5 border-t border-border px-4 py-4 sm:px-5 @2xl:flex-row @2xl:items-center @2xl:gap-4"
                      >
                        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                          <div className="flex items-start justify-between gap-3">
                            <span className="flex min-w-0 flex-col">
                              <a
                                href={`/factures/${item.invoiceId}/pdf`}
                                target="_blank"
                                rel="noopener"
                                className="font-semibold hover:underline max-sm:line-clamp-2 sm:truncate"
                              >
                                {item.client || item.title}
                              </a>
                              <span className="text-[0.8125rem] text-muted-foreground">
                                {[
                                  item.kind === "situation"
                                    ? t.situationNumber(item.situation ?? 1)
                                    : t.kinds.libre,
                                  item.numero,
                                  item.client ? item.title : null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </span>
                            </span>
                            <span className="font-semibold whitespace-nowrap tabular-nums @2xl:hidden">
                              {money(item.amountCents)}
                            </span>
                          </div>
                          {item.dueOn && (
                            <span className="flex flex-wrap items-center gap-1.5">
                              <StatusBadge tone={late ? "danger" : "neutral"}>
                                {t.dueOn(formatDay(item.dueOn))}
                              </StatusBadge>
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-end gap-3 @2xl:contents">
                          <span className="hidden @2xl:block @2xl:w-52" />
                          <span className="flex flex-wrap items-center gap-2 @2xl:w-52 @2xl:flex-col @2xl:items-end">
                            <span className="font-display hidden text-lg font-bold whitespace-nowrap tabular-nums @2xl:block">
                              {money(item.amountCents)}
                            </span>
                            <ExampleLock locked={example}>
                              <InvoiceSettleButton
                                invoiceId={item.invoiceId}
                                numero={item.numero}
                                kind={item.kind}
                                amountCents={item.amountCents}
                                clientName={item.client || null}
                              />
                            </ExampleLock>
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </section>
          {/* Retenues de garantie (lot 114) : à part de ce qui est à encaisser. */}
          <MoneyRetentions retentions={overview.retentions} base={base} example={example} />
        </div>

        <div className="flex flex-col gap-4 @4xl:sticky @4xl:top-6">
          {/* Virements annoncés par le client (lot 113) : l'artisan confirme ou non. */}
          <MoneyTransfers transfers={overview.transfers} base={base} example={example} />
          {/* Trop-perçus à rembourser (lot 112 F2) : rappel tant que ce n'est pas fait. */}
          <MoneyRefunds refunds={overview.refunds} base={base} example={example} />
          <Card className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">{t.autoTitle}</h2>
              <ExampleLock locked={example}>
                <AutoRemindersForm enabled={overview.autoReminders} />
              </ExampleLock>
            </div>
            <p className="text-sm text-muted-foreground">{t.autoShort}</p>
            <ul className="flex flex-col gap-2.5">
              {t.autoSteps.map(([step, label]) => (
                <li key={step} className="flex items-center gap-3 text-sm text-label">
                  <span className="inline-flex h-7 w-12 shrink-0 items-center justify-center rounded-lg bg-background text-xs font-bold text-foreground">
                    {step}
                  </span>
                  {label}
                </li>
              ))}
            </ul>
            <p className="text-[0.8125rem] text-muted-foreground">{t.autoManual}</p>
          </Card>

          {overview.withoutInvoice.length > 0 && (
            <Card className="flex flex-col gap-3">
              <h2 className="text-lg font-semibold">{t.checkTitle}</h2>
              <ul className="flex flex-col divide-y divide-border">
                {overview.withoutInvoice.map((item) => (
                  <li
                    key={`${item.chantierId}-${item.kind}-${item.paidAt}`}
                    className="flex items-start justify-between gap-3 py-2.5 first:pt-0"
                  >
                    <span className="flex min-w-0 flex-col">
                      <Link
                        href={`${base}/chantiers/${item.chantierId}` as Route}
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
                <Link
                  href="/pro/aide"
                  className="font-semibold text-primary-strong hover:underline"
                >
                  {t.help}
                </Link>
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * « À rembourser » (lot 112 F2) : avoirs de trop-perçu pas encore remboursés, rappelés dans Argent
 * quelle que soit la formule (F-297), avec le lien vers l'avenant pour rembourser.
 */
export function MoneyRefunds({
  refunds,
  base = "/pro",
  example = false,
}: {
  refunds: MoneyOverview["refunds"];
  base?: string;
  example?: boolean;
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
                href={`${base}/chantiers/${item.chantierId}` as Route}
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
              <ExampleLock locked={example}>
                <Link
                  href={
                    `${base}/chantiers/${item.chantierId}/avenants/${item.amendmentId}` as Route
                  }
                  className="text-sm font-semibold text-primary-strong hover:underline"
                >
                  {t.refundOpen}
                </Link>
              </ExampleLock>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
