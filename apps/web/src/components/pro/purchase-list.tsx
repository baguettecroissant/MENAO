"use client";

import {
  agentDay,
  formatQuantity,
  frenchSpacing,
  type PurchaseItem,
  supplierFor,
} from "@menao/core";
import { csvFile } from "@menao/documents/csv";
import { Check, ChevronDown, Copy, FileSpreadsheet, LoaderCircle, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { DrawerFooter } from "@/components/drawer";
import { Alert, Button, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { PurchasesPayload } from "@/lib/artisan/purchases";

const t = fr.pro.purchases;
const units: Record<string, string> = fr.pro.quote.unitsShort;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const euro = (cents: number) => euros.format(cents / 100);

const amount = ({ quantityMilli, unit }: PurchaseItem) =>
  unit === "forfait"
    ? t.lots(quantityMilli / 1000)
    : `${formatQuantity(quantityMilli)}\u00a0${units[unit] ?? unit}`;

/** Fournitures déjà en stock : une note de l'artisan, gardée sur son appareil. */
const stockKey = (href: string) => `menao:stock:${href}`;
function readStock(href: string): ReadonlySet<string> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(stockKey(href)) ?? "[]");
    return new Set(Array.isArray(saved) ? saved.filter((x) => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}
function keepStock(href: string, stock: ReadonlySet<string>) {
  try {
    localStorage.setItem(stockKey(href), JSON.stringify([...stock]));
  } catch {
    // Stockage fermé par le navigateur : la note vaut jusqu'à la fermeture du tiroir.
  }
}

/**
 * Contenu du tiroir « Fournitures à commander » (F-421, ADR 0589), lu à l'ouverture. `href` :
 * l'adresse des données, celle d'un chantier ou d'un appel d'offres.
 */
export function PurchaseListPanel({ href }: { href: string }) {
  const [payload, setPayload] = useState<PurchasesPayload | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    fetch(href)
      .then((response) => {
        if (!response.ok || response.redirected) throw new Error("fournitures illisibles");
        return response.json() as Promise<PurchasesPayload>;
      })
      .then(
        (read) => alive && setPayload(read),
        () => alive && setFailed(true),
      );
    return () => {
      alive = false;
    };
  }, [href, attempt]);

  if (failed) {
    return (
      <div className="flex flex-col items-start gap-3">
        <p role="alert" className="text-sm text-danger">
          {t.loadError}
        </p>
        <Button
          type="button"
          variant="secondary"
          block={false}
          onClick={() => {
            setFailed(false);
            setAttempt((n) => n + 1);
          }}
        >
          {t.retry}
        </Button>
      </div>
    );
  }
  if (!payload) {
    return (
      <p role="status" className="flex items-center gap-2.5 text-sm text-muted-foreground">
        <LoaderCircle
          aria-hidden="true"
          className="size-4 animate-spin motion-reduce:animate-none"
        />
        {t.loading}
      </p>
    );
  }
  return <Purchases payload={payload} href={href} />;
}

function Purchases({ payload, href }: { payload: PurchasesPayload; href: string }) {
  const { services, missing, trades } = payload;
  // Une commande par fournisseur (F-486) : chacun chez le moins cher, d'après ses factures.
  const suppliers = [...new Set(payload.items.map(supplierFor))].filter((x) => x !== null).sort();
  const [supplier, setSupplier] = useState<string | null | undefined>(undefined);
  const items =
    supplier === undefined
      ? payload.items
      : payload.items.filter((item) => supplierFor(item) === supplier);
  const without = payload.items.filter((item) => supplierFor(item) === null).length;
  const [stock, setStock] = useState(() => readStock(href));
  const [copied, setCopied] = useState<"done" | "failed" | null>(null);
  const wanted = items.filter((item) => !stock.has(item.key));
  const total = wanted.reduce((sum, item) => sum + (item.totalCents ?? 0), 0);
  const unpriced = wanted.filter((item) => item.totalCents === null).length;
  const near = payload.sources.filter((source) => source.near);
  // Une seule ligne au devis, ou tout à vérifier : dit une fois, pas sur chaque fourniture.
  const severalLines = new Set(items.flatMap((item) => item.lines)).size > 1;
  const allNear = items.every((item) => item.near);
  const groups = [...new Set(items.map((item) => item.trade))].map((trade) => ({
    trade,
    items: items.filter((item) => item.trade === trade),
  }));

  const toggle = (key: string) => {
    const next = new Set(stock);
    if (!next.delete(key)) next.add(key);
    setStock(next);
    keepStock(href, next);
  };
  // Sans aucun prix : la liste part chez le fournisseur, c'est lui qui donne les siens.
  const text = [
    supplier ? t.messageTo(supplier, payload.title) : t.message(payload.title),
    ...wanted.map(
      (item) =>
        `- ${amount(item)} ${item.designation}${item.reference ? ` (${t.reference(item.reference)})` : ""}`,
    ),
  ].join("\n");

  async function send() {
    // Sur un téléphone : WhatsApp, SMS ou e-mail, au choix ; ailleurs, la liste est copiée.
    if (matchMedia("(pointer: coarse)").matches && "share" in navigator) {
      try {
        await navigator.share({ text });
      } catch {
        // Partage refermé sans choisir : rien à dire.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
    setTimeout(() => setCopied(null), 4000);
  }

  function download() {
    const file = csvFile([
      [...t.csv.headers],
      ...wanted.map((item) => [
        item.designation,
        item.reference ?? "",
        formatQuantity(item.quantityMilli).replace(/\s/g, ""),
        units[item.unit] ?? item.unit,
        "",
      ]),
    ]);
    const url = URL.createObjectURL(new Blob([file], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${t.csv.filename(payload.title)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  if (payload.items.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">{t.empty}</p>
        <Services items={services} />
        <Missing lines={missing} open />
      </div>
    );
  }
  return (
    <>
      <dl className="grid grid-cols-2 gap-2.5">
        <div className="rounded-2xl bg-primary-soft px-4 py-3">
          <dt className="text-[0.8125rem] text-label">{t.total}</dt>
          <dd className="font-display text-[1.375rem] leading-tight font-extrabold tracking-[-0.03em] tabular-nums">
            {euro(total)}
          </dd>
          {unpriced > 0 && <dd className="text-[0.8125rem] text-label">{t.unpriced(unpriced)}</dd>}
        </div>
        <div className="rounded-2xl bg-[#eceae4] px-4 py-3">
          <dt className="text-[0.8125rem] text-label">{t.hours}</dt>
          <dd className="font-display text-[1.375rem] leading-tight font-extrabold tracking-[-0.03em] tabular-nums">
            {t.hoursValue(Math.round(payload.hoursMilli / 1000))}
          </dd>
        </div>
      </dl>
      {allNear && <Alert tone="info">{t.allNear}</Alert>}
      {suppliers.length > 0 && (
        <div role="group" aria-label={t.bySupplier} className="flex flex-wrap gap-2">
          {[
            { value: undefined, label: t.allSuppliers, count: payload.items.length },
            ...suppliers.map((value) => ({
              value,
              label: value,
              count: payload.items.filter((item) => supplierFor(item) === value).length,
            })),
            ...(without > 0 ? [{ value: null, label: t.noSupplier, count: without }] : []),
          ].map(({ value, label, count }) => (
            <button
              key={String(value)}
              type="button"
              aria-pressed={supplier === value}
              onClick={() => setSupplier(value)}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-pill border border-border-strong px-3.5 text-sm font-semibold aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-surface ${focusRing}`}
            >
              {label}
              <span className="font-normal opacity-70 tabular-nums">{count}</span>
            </button>
          ))}
        </div>
      )}
      <p className="text-sm text-muted-foreground">{t.hint}</p>

      {groups.map(({ trade, items: rows }) => (
        <section key={trade ?? ""} className="flex flex-col">
          {groups.length > 1 && (
            <h3 className="pb-1 font-sans text-sm font-bold tracking-normal">
              {(trade && trades[trade]) || t.common}
            </h3>
          )}
          <ul className="flex flex-col">
            {rows.map((item) => {
              const has = stock.has(item.key);
              return (
                <li key={item.key} className="border-t border-border first:border-t-0">
                  <label
                    className={`flex cursor-pointer items-start gap-3 py-3 ${has ? "text-muted-foreground" : ""}`}
                  >
                    <input
                      type="checkbox"
                      checked={!has}
                      onChange={() => toggle(item.key)}
                      className="mt-0.5 size-5 shrink-0 accent-primary"
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                      <span
                        className={`text-[0.9375rem] leading-snug font-semibold ${has ? "line-through" : ""}`}
                      >
                        {frenchSpacing(item.designation)}
                      </span>
                      <span className="line-clamp-2 text-[0.8125rem] text-muted-foreground">
                        {[
                          item.reference && t.reference(item.reference),
                          item.paid.length === 0 && item.supplier,
                          severalLines && t.usedBy(item.lines[0] ?? "", item.lines.length - 1),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                      {item.paid[0] && <Paid prices={item.paid} />}
                      {item.near && !allNear && (
                        <span className="mt-0.5 self-start rounded-pill bg-[#fff7ed] px-2 py-0.5 text-[0.75rem] font-semibold text-[#c2410c]">
                          {t.toCheck}
                        </span>
                      )}
                    </span>
                    <span className="flex shrink-0 flex-col items-end">
                      <b className="text-[0.9375rem] leading-snug tabular-nums">{amount(item)}</b>
                      <span className="text-[0.8125rem] text-muted-foreground tabular-nums">
                        {item.totalCents === null ? t.noPrice : euro(item.totalCents)}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <Services items={services} />
      <Missing lines={missing} />
      {near.length > 0 && (
        <More title={t.near(near.length)} hint={t.nearHint}>
          {near.map((source) => (
            <li key={`${source.line} ${source.work}`} className="flex flex-col py-2">
              <span className="font-medium">{source.line}</span>
              <span className="text-muted-foreground">{t.nearWork(source.work)}</span>
            </li>
          ))}
        </More>
      )}

      <DrawerFooter>
        <div className="flex flex-col gap-2.5">
          <div className="grid grid-cols-[1fr_auto] gap-2.5">
            <Button type="button" onClick={send} disabled={wanted.length === 0}>
              {copied === "done" ? (
                <Check aria-hidden="true" className="size-4" />
              ) : (
                <>
                  <Send aria-hidden="true" className="hidden size-4 pointer-coarse:block" />
                  <Copy aria-hidden="true" className="size-4 pointer-coarse:hidden" />
                </>
              )}
              {copied === "done" ? (
                t.copied
              ) : (
                <>
                  <span className="hidden pointer-coarse:inline">{t.send}</span>
                  <span className="pointer-coarse:hidden">{t.copy}</span>
                </>
              )}
            </Button>
            <Button
              type="button"
              variant="secondary"
              block={false}
              onClick={download}
              disabled={wanted.length === 0}
            >
              <FileSpreadsheet aria-hidden="true" className="size-4" />
              {t.excel}
            </Button>
          </div>
          <p role="status" className="text-center text-[0.8125rem] text-muted-foreground">
            {copied === "failed" ? t.copyFailed : t.withoutPrices}
          </p>
        </div>
      </DrawerFooter>
    </>
  );
}

/** Son dernier prix, et ce que l'autre fournisseur demande. */
function Paid({ prices }: { prices: PurchasesPayload["items"][number]["paid"] }) {
  const [low, ...others] = prices;
  const high = others.at(-1);
  if (!low) return null;
  return (
    <span className="text-[0.8125rem] font-medium text-success">
      {frenchSpacing(
        high && high.cents > low.cents
          ? t.cheaper(low.supplier, euro(low.cents), high.supplier, euro(high.cents))
          : t.paid(low.supplier, euro(low.cents), agentDay(low.on)),
      )}
      {low.near && (
        <span className="block font-normal text-muted-foreground">
          {frenchSpacing(t.nearName(low.near))}
        </span>
      )}
    </span>
  );
}

/** Locations, bennes et décharge : à prévoir, mais hors de la liste du fournisseur. */
function Services({ items }: { items: readonly PurchaseItem[] }) {
  if (items.length === 0) return null;
  const total = items.reduce((sum, item) => sum + (item.totalCents ?? 0), 0);
  return (
    <More title={t.services(euro(total))} hint={t.servicesHint}>
      {items.map((item) => (
        <li key={item.key} className="flex items-baseline justify-between gap-4 py-2">
          <span>{frenchSpacing(item.designation)}</span>
          <span className="flex shrink-0 flex-col items-end">
            <b className="tabular-nums">{amount(item)}</b>
            <span className="text-[0.8125rem] text-muted-foreground tabular-nums">
              {item.totalCents === null ? t.noPrice : euro(item.totalCents)}
            </span>
          </span>
        </li>
      ))}
    </More>
  );
}

/** Lignes du devis dont les fournitures ne sont pas connues : dites, jamais devinées. */
function Missing({ lines, open = false }: { lines: readonly string[]; open?: boolean }) {
  if (lines.length === 0) return null;
  return (
    <More title={t.missing(lines.length)} hint={t.missingHint} open={open}>
      {lines.map((line) => (
        <li key={line} className="py-2">
          {line}
        </li>
      ))}
    </More>
  );
}

function More({
  title,
  hint,
  open = false,
  children,
}: {
  title: string;
  hint: string;
  open?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details open={open} className="group rounded-input border border-border px-4">
      <summary
        className={`flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-input text-sm font-semibold [&::-webkit-details-marker]:hidden ${focusRing}`}
      >
        {title}
        <ChevronDown
          aria-hidden="true"
          className="size-4 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <p className="pb-1 text-sm text-muted-foreground">{hint}</p>
      <ul className="divide-y divide-border pb-2 text-sm">{children}</ul>
    </details>
  );
}
