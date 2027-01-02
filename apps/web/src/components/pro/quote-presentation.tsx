"use client";

import {
  QUOTE_NOTE_MAX_LENGTH,
  QUOTE_VALIDITY_CHOICES,
  paymentSchedule,
  quoteTotals,
  quoteValidUntil,
  lineTotalHtCents,
  parisToday,
} from "@menao/core";
import { quoteDocumentModel, type QuotePdfData } from "@menao/documents";
import { useQueryClient } from "@tanstack/react-query";
import { Eye, Receipt } from "lucide-react";
import Link from "next/link";
import { useId, useState, useTransition, type ReactNode } from "react";
import { Alert, Button, Card, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { QUOTE_SETTINGS_KEY } from "@/lib/artisan/quote-settings-queries";
import { saveQuotePresentation } from "@/lib/artisan/quote-settings-actions";
import type { QuoteSettingsView } from "@/lib/artisan/quote-settings-view";
import { reachServer } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";
import { QuotePaper } from "./quote-paper";

const t = fr.pro.quoteSettings.presentation;
const send = fr.pro.quote.send;
const vatLabel = (bp: number) => `${(bp / 100).toLocaleString("fr-FR")} %`;

/** Lignes du devis fictif de l'aperçu (aucune donnée réelle). */
const SAMPLE_LINES = [
  { designation: "Dépose de l'ancienne faïence", quantityMilli: 12_000, unit: "m2", price: 1800 },
  { designation: "Pose de faïence murale", quantityMilli: 12_000, unit: "m2", price: 5200 },
  { designation: "Fourniture de faïence 30 × 60", quantityMilli: 13_000, unit: "m2", price: 3400 },
  { designation: "Protection du chantier", quantityMilli: 1000, unit: "forfait", price: 9000 },
] as const;

/** Pastille numérotée, la même que sur l'aperçu du devis. */
function Marker({ n }: { n: number }) {
  return (
    <span
      aria-hidden="true"
      className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-bold text-white"
    >
      {n}
    </span>
  );
}

function Section({
  n,
  title,
  chip,
  children,
}: {
  n: number;
  title: string;
  chip?: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3 border-t border-border pt-5">
      <div className="flex items-center gap-2.5">
        <Marker n={n} />
        <h3 className="flex-1 text-base font-bold">{title}</h3>
        {chip && (
          <span className="rounded-chip bg-background px-2 py-0.5 text-xs font-semibold text-muted-foreground">
            {chip}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

/** Le devis fictif avec les réglages en cours, construit comme le vrai (même modèle que le PDF). */
function sampleQuote(
  p: QuoteSettingsView["presentation"],
  vatBp: number | null,
  validityDays: number,
  note: string,
): QuotePdfData {
  const rate = p.vatExempt ? 0 : (vatBp ?? 1000);
  const lines = SAMPLE_LINES.map((l) => ({
    type: "autre" as const,
    designation: l.designation,
    description: null,
    quantityMilli: l.quantityMilli,
    unit: l.unit,
    unitPriceHtCents: l.price,
    vatRateBp: rate,
    totalHtCents: lineTotalHtCents(l.quantityMilli, l.price),
  }));
  const totals = quoteTotals(lines);
  const today = parisToday();
  return {
    preview: false,
    numero: "D-2026-0158",
    issuedOn: today,
    validUntil: quoteValidUntil(today, validityDays),
    validityDays,
    issuer: {
      name: p.companyName || t.sampleCompany,
      tradeName: null,
      addressLines: [],
      siret: null,
      legalForm: null,
      vatNumber: null,
      vatExempt: p.vatExempt,
      email: null,
      phone: null,
      insurance: null,
      insuranceExempt: true,
    },
    client: { name: "Camille Dubois", addressLines: ["12 rue des Lilas", "06000 Nice"] },
    site: { title: "Rénovation de la salle de bains", addressLines: ["12 rue des Lilas, Nice"] },
    startDate: null,
    duration: null,
    note,
    schedule: paymentSchedule(totals.totalTtcCents, p.depositPercent, p.startPercent),
    lines,
    totals,
  };
}

/**
 * Onglet « Présentation » de « Mes réglages de devis » (F-236, ADR 0434, maquette du lot 95) :
 * TVA proposée, validité, rappel de l'échéancier et note en bas des devis ; chaque réglage porte
 * une pastille qui le relie à sa place sur l'aperçu.
 */
export function QuotePresentation({ initial }: { initial: QuoteSettingsView["presentation"] }) {
  const queryClient = useQueryClient();
  const id = useId();
  const [vat, setVat] = useState<number | null>(initial.defaultVatBp);
  const [validity, setValidity] = useState(initial.validityDays);
  const [note, setNote] = useState(initial.note);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const model = quoteDocumentModel(sampleQuote(initial, vat, validity, note));
  const schedule = paymentSchedule(10_000, initial.depositPercent, initial.startPercent);

  function save() {
    setMessage(null);
    startTransition(async () => {
      const result = await reachServer(
        saveQuotePresentation({
          defaultVatBp: vat === null ? "" : String(vat),
          validityDays: String(validity),
          note,
        }),
      );
      setMessage(
        result.ok ? { tone: "success", text: t.saved } : { tone: "error", text: result.error },
      );
      if (result.ok) await queryClient.invalidateQueries({ queryKey: QUOTE_SETTINGS_KEY });
    });
  }

  const vatChoices: { bp: number | null; title: string; text: string }[] = [
    ...t.vatOptions,
    { bp: null, title: t.vatNone, text: t.vatNoneText },
  ];

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_28rem]">
      <Card className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-lg">{t.title}</h2>
          <p className="text-sm text-muted-foreground">{t.intro}</p>
        </div>

        <Section n={1} title={t.vatTitle}>
          {initial.vatExempt ? (
            <>
              <div className="flex items-start gap-3 rounded-input bg-background p-4 text-sm">
                <Receipt
                  aria-hidden="true"
                  className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                />
                <span>
                  <strong>{t.vatExempt}</strong> {t.vatExemptText}
                </span>
              </div>
              <p className="text-[0.8125rem] text-muted-foreground">
                {t.vatExemptSource}{" "}
                <Link
                  href={"/pro/entreprise#tva" as AnyRoute}
                  className="font-semibold text-primary-strong hover:underline"
                >
                  {t.vatExemptLink}
                </Link>
              </p>
            </>
          ) : (
            <>
              <div role="radiogroup" aria-label={t.vatTitle} className="flex flex-col gap-2">
                {vatChoices.map((option) => {
                  const on = vat === option.bp;
                  return (
                    <label
                      key={option.bp ?? "aucun"}
                      className={`flex cursor-pointer items-start gap-3 rounded-card border p-4 transition-colors has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/20 ${
                        on
                          ? "border-primary bg-primary-softer in-[.app-nette]:border-ink in-[.app-nette]:bg-surface in-[.app-nette]:shadow-[inset_0_0_0_1px_var(--color-ink)]"
                          : "border-border bg-surface hover:bg-background"
                      }`}
                    >
                      <input
                        type="radio"
                        name={`${id}-tva`}
                        checked={on}
                        onChange={() => setVat(option.bp)}
                        className="mt-1 size-4 accent-primary in-[.app-nette]:accent-ink"
                      />
                      <span className="flex min-w-0 flex-col gap-0.5">
                        <span className="flex flex-wrap items-baseline gap-x-2.5">
                          {option.bp !== null && (
                            <span className="font-display text-lg font-bold">
                              {vatLabel(option.bp)}
                            </span>
                          )}
                          <span className="font-semibold">{option.title}</span>
                        </span>
                        <span className="text-[0.8125rem] text-muted-foreground">
                          {option.text}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
              <p className="text-[0.8125rem] text-muted-foreground">{t.vatHint}</p>
            </>
          )}
        </Section>

        <Section n={2} title={t.validityTitle}>
          <div
            role="radiogroup"
            aria-label={t.validityTitle}
            className="grid grid-cols-2 gap-1 rounded-pill border border-border bg-background p-1 sm:grid-cols-4"
          >
            {QUOTE_VALIDITY_CHOICES.map((days) => (
              <label
                key={days}
                className={`flex min-h-10 cursor-pointer items-center justify-center rounded-pill text-sm font-medium has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/20 ${
                  validity === days ? "bg-ink font-semibold text-surface" : "hover:bg-surface"
                }`}
              >
                <input
                  type="radio"
                  name={`${id}-validite`}
                  checked={validity === days}
                  onChange={() => setValidity(days)}
                  className="sr-only"
                />
                {send.validityLabel(days)}
              </label>
            ))}
          </div>
          <p className="text-[0.8125rem] text-muted-foreground">{t.validityHint}</p>
        </Section>

        <Section n={3} title={t.scheduleTitle}>
          <div className="flex items-center gap-3 rounded-input bg-background px-4 py-3">
            <span className="flex flex-1 flex-col gap-0.5">
              <span className="text-[0.9375rem]">
                {schedule
                  .map((tranche) => send.short(tranche.percent, tranche.trigger))
                  .join(" · ")}
              </span>
              <span className="text-[0.8125rem] text-muted-foreground">{t.scheduleSource}</span>
            </span>
            <Link
              href={"/pro/devis/reglages?bloc=conditions" as AnyRoute}
              className="shrink-0 text-sm font-semibold text-primary-strong hover:underline"
            >
              {t.scheduleLink} →
            </Link>
          </div>
        </Section>

        <Section n={4} title={t.noteTitle} chip={t.optional}>
          <label htmlFor={`${id}-note`} className="sr-only">
            {t.noteLabel}
          </label>
          <textarea
            id={`${id}-note`}
            value={note}
            maxLength={QUOTE_NOTE_MAX_LENGTH}
            rows={3}
            onChange={(e) => setNote(e.currentTarget.value)}
            aria-describedby={`${id}-note-aide`}
            className={`${inputClasses} min-h-24 py-3`}
          />
          <p
            id={`${id}-note-aide`}
            className="flex justify-between gap-3 text-[0.8125rem] text-muted-foreground"
          >
            <span>{t.noteHint}</span>
            <span className="tabular-nums">{t.noteCount(note.length, QUOTE_NOTE_MAX_LENGTH)}</span>
          </p>
        </Section>

        {message && <Alert tone={message.tone}>{message.text}</Alert>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
          <p className="text-[0.8125rem] text-muted-foreground">{t.footer}</p>
          <Button type="button" onClick={save} disabled={pending}>
            {pending ? t.saving : t.save}
          </Button>
        </div>
      </Card>

      <div className="flex flex-col items-center gap-3 rounded-card bg-[linear-gradient(160deg,#f4f1ea,#e6e1d4)] px-4 pt-5 pb-6 xl:sticky xl:top-4">
        <span className="flex items-center gap-2 text-[0.8125rem] font-bold tracking-wide text-muted-foreground uppercase">
          <Eye aria-hidden="true" className="size-4" />
          {t.previewTitle}
        </span>
        <QuotePaper model={model} label={t.previewLabel} markers />
        <span className="text-center text-[0.8125rem] text-muted-foreground">{t.previewHint}</span>
      </div>
    </div>
  );
}
