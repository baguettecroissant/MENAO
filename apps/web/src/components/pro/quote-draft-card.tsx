"use client";

import { settingsHref } from "@/lib/artisan/settings-paths";
import { formatQuantity } from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { CircleAlert, CircleCheck, ClipboardCheck, LoaderCircle } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { Alert, Button, ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { ficheKey } from "@/lib/artisan/fiche-queries";
import { prepareQuoteDraft, settleQuoteDraft } from "@/lib/artisan/quote-actions";
import { quoteEditorKey } from "@/lib/artisan/quote-editor-queries";
import type { QuoteDraftCardState } from "@/lib/artisan/quote-auto-draft";
import { sheetCard } from "./sheet";

const t = fr.pro.quoteDraft;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);

/** Relecture pendant la préparation (environ 30 secondes). */
const POLL_MS = 4000;

function Point({ tone, children }: { tone: "ok" | "warn"; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2.5 text-[0.9375rem]">
      {tone === "ok" ? (
        <CircleCheck aria-hidden="true" className="mt-0.5 size-4.5 shrink-0 text-success" />
      ) : (
        <CircleAlert aria-hidden="true" className="mt-0.5 size-4.5 shrink-0 text-warning" />
      )}
      <span className="flex flex-col gap-0.5">{children}</span>
    </li>
  );
}

/**
 * « À vérifier pendant la visite » (maquette du lot 94) : ce que la demande ne dit pas et qui
 * change le prix, dans la colonne de la demande.
 */
export function QuoteDraftChecks({ state }: { state: QuoteDraftCardState }) {
  if (state.kind !== "ready" || state.checks.length === 0) return null;
  return (
    <section aria-labelledby="a-verifier" className={sheetCard}>
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-background text-label">
          <ClipboardCheck aria-hidden="true" className="size-5" />
        </span>
        <div className="flex flex-col gap-0.5">
          <h2 id="a-verifier" className="text-lg sm:text-xl">
            {t.checksTitle}
          </h2>
          <p className="text-sm text-muted-foreground">{t.checksHint}</p>
        </div>
      </div>
      <ul className="flex flex-col gap-2 pl-1">
        {state.checks.map((check) => (
          <li key={check} className="flex items-start gap-2.5 text-[0.9375rem]">
            <span
              aria-hidden="true"
              className="mt-1 size-3.5 shrink-0 rounded-[4px] border-2 border-border-strong"
            />
            <span>{check}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Carte du brouillon de devis préparé dès l'acceptation (F-235, ADR 0433), maquette du lot 94 :
 * en préparation, prêt à relire, échec, pas encore préparé, ou formule sans brouillon. Rien n'est
 * envoyé au client : l'artisan relit, ajuste et envoie depuis l'éditeur.
 */
export function QuoteDraftCard({
  state,
  requestId,
  chantierId,
  clientFirstName,
  refresh,
  base = "/pro",
  example = false,
}: {
  state: QuoteDraftCardState;
  requestId: string;
  /** Chantier né (visite fixée) : l'éditeur du devis est ouvert ; sinon aperçu des lignes. */
  chantierId: string | null;
  clientFirstName: string;
  /** Fiche à relire pendant la préparation (mode appli, ADR 0415). */
  refresh: { kind: "chantier" | "demande"; id: string };
  base?: string;
  example?: boolean;
}) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const editorHref = chantierId ? (`${base}/chantiers/${chantierId}/devis` as Route) : null;

  useEffect(() => {
    if (state.kind !== "preparing" || example) return;
    const timer = window.setInterval(() => {
      void queryClient.invalidateQueries({ queryKey: ficheKey(refresh.kind, refresh.id) });
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [state.kind, example, queryClient, refresh.kind, refresh.id]);

  const reload = () =>
    queryClient.invalidateQueries({ queryKey: ficheKey(refresh.kind, refresh.id) });

  function prepare() {
    setError(null);
    startTransition(async () => {
      const result = await prepareQuoteDraft(requestId);
      if (!result.ok) setError(result.error);
      await reload();
    });
  }

  /** « Devis vide » : le brouillon est écarté, l'éditeur s'ouvre sans lignes. */
  function empty() {
    if (!editorHref) return;
    startTransition(async () => {
      await settleQuoteDraft(requestId);
      if (chantierId) await queryClient.invalidateQueries({ queryKey: quoteEditorKey(chantierId) });
      router.push(editorHref);
    });
  }

  if (state.kind === "locked") {
    if (!editorHref) return null;
    return (
      <section aria-labelledby="brouillon-devis" className={sheetCard}>
        <h2 id="brouillon-devis" className="text-lg sm:text-xl">
          {t.idleTitle}
        </h2>
        <p className="text-[0.9375rem] text-label">{t.lockedText}</p>
        <div className="flex flex-col gap-2">
          <ButtonLink href={editorHref} block>
            {t.dictate}
          </ButtonLink>
          <ButtonLink href={editorHref} variant="secondary" block>
            {t.createEmpty}
          </ButtonLink>
        </div>
        <p className="text-sm text-muted-foreground">
          {t.lockedUpsell}{" "}
          <Link
            href={settingsHref("formule")}
            className="font-semibold text-primary-strong hover:underline"
          >
            {t.plans}
          </Link>
        </p>
      </section>
    );
  }

  if (state.kind === "idle") {
    return (
      <section aria-labelledby="brouillon-devis" className={sheetCard}>
        <h2 id="brouillon-devis" className="text-lg sm:text-xl">
          {t.idleTitle}
        </h2>
        <p className="text-[0.9375rem] text-label">{t.idleText}</p>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex flex-col gap-2">
          <Button type="button" onClick={prepare} disabled={pending || example}>
            {t.prepare}
          </Button>
          {editorHref && (
            <ButtonLink href={editorHref} variant="secondary" block>
              {t.createEmpty}
            </ButtonLink>
          )}
        </div>
      </section>
    );
  }

  if (state.kind === "preparing") {
    return (
      <section aria-labelledby="brouillon-devis" aria-live="polite" className={sheetCard}>
        <h2 id="brouillon-devis" className="text-lg sm:text-xl">
          {t.preparingTitle}
        </h2>
        <ul className="flex flex-col gap-2">
          {t.preparingSteps.map((step, i) => (
            <li key={step} className="flex items-center gap-2.5 text-[0.9375rem]">
              {i < t.preparingSteps.length - 1 ? (
                <CircleCheck aria-hidden="true" className="size-4.5 text-success" />
              ) : (
                <LoaderCircle
                  aria-hidden="true"
                  className="size-4.5 animate-spin text-primary motion-reduce:animate-none"
                />
              )}
              <span className={i === t.preparingSteps.length - 1 ? "text-muted-foreground" : ""}>
                {step}
              </span>
            </li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">{t.preparingHint}</p>
      </section>
    );
  }

  if (state.kind === "failed") {
    return (
      <section aria-labelledby="brouillon-devis" className={sheetCard}>
        <h2 id="brouillon-devis" className="text-lg sm:text-xl">
          {t.failedTitle}
        </h2>
        <p className="text-[0.9375rem] text-label">{t.failed[state.failure]}</p>
        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex gap-2">
          {state.canRetry && (
            <Button type="button" onClick={prepare} disabled={pending || example}>
              {t.retry}
            </Button>
          )}
          {editorHref && (
            <ButtonLink href={editorHref} variant="secondary" block={!state.canRetry}>
              {t.empty}
            </ButtonLink>
          )}
        </div>
      </section>
    );
  }

  if (state.settled) return null;
  const { summary } = state;
  const ownLines = summary.bySource.bibliotheque + summary.bySource.devis;
  return (
    <section
      aria-labelledby="brouillon-devis"
      className="flex flex-col gap-3.5 rounded-card border-2 border-primary bg-surface p-5 shadow-card sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="brouillon-devis" className="text-lg sm:text-xl">
          {t.readyTitle}
        </h2>
        <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-semibold text-primary-strong">
          {t.readyChip}
        </span>
      </div>
      <p className="text-sm text-muted-foreground">{t.readyIntro(state.seconds, state.photos)}</p>
      <ul className="flex flex-col gap-2.5">
        <Point tone="ok">{t.groups(summary.lines, summary.groups)}</Point>
        {summary.priced > 0 &&
          (ownLines > 0 ? (
            <Point tone="ok">
              <span>{t.priced(summary.priced)}</span>
              <span className="text-sm text-muted-foreground">{t.pricedHint}</span>
            </Point>
          ) : (
            <Point tone="ok">{t.pricedMenao(summary.priced)}</Point>
          ))}
        {summary.toPrice > 0 && (
          <Point tone="warn">
            <span>{ownLines > 0 ? t.toPrice(summary.toPrice) : t.toPriceNew(summary.toPrice)}</span>
            {summary.toPriceNames.length > 0 && (
              <span className="text-sm text-muted-foreground">
                {summary.toPriceNames.join(", ")}
              </span>
            )}
          </Point>
        )}
        {summary.estimated > 0 && <Point tone="warn">{t.estimated(summary.estimated)}</Point>}
      </ul>
      {state.noHourPrice && summary.toPrice > 0 && (
        <p className="rounded-input bg-primary-softer px-3.5 py-2.5 text-sm">
          {t.hourPrice}{" "}
          <Link
            href={`${base}/devis/reglages` as Route}
            className="font-semibold text-primary-strong hover:underline"
          >
            {t.hourPriceLink}
          </Link>
        </p>
      )}
      <div className="flex items-baseline justify-between gap-3 border-t border-border pt-3">
        <span className="text-sm text-muted-foreground">{t.total}</span>
        <span className="font-display text-xl font-bold tabular-nums">
          {t.totalHt(money(summary.totalHtCents))}
        </span>
      </div>
      {editorHref ? (
        <>
          <ButtonLink href={editorHref} size="lg" block>
            {t.review}
          </ButtonLink>
          <div className="flex gap-2">
            <ButtonLink href={editorHref} variant="secondary" block>
              {t.manon}
            </ButtonLink>
            <Button
              type="button"
              variant="secondary"
              block={false}
              onClick={empty}
              disabled={pending || example}
            >
              {t.empty}
            </Button>
          </div>
        </>
      ) : (
        <>
          <Button type="button" size="lg" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
            {open ? t.hide : t.review}
          </Button>
          {open && (
            <ul className="flex flex-col divide-y divide-border rounded-input border border-border">
              {state.lines.map((line, i) => (
                <li key={`${i}-${line.designation}`} className="flex flex-col gap-0.5 px-3 py-2">
                  <span className="text-sm font-medium">{line.designation}</span>
                  <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                    <span>
                      {formatQuantity(line.quantityMilli)} {fr.pro.quote.unitsShort[line.unit]}
                      {line.origin.estimated ? ` · ${t.estimatedShort}` : ""}
                    </span>
                    <span>·</span>
                    <span>{t.sources[line.origin.source]}</span>
                    <span className="ml-auto font-semibold text-foreground tabular-nums">
                      {money(Math.round((line.quantityMilli * line.unitPriceHtCents) / 1000))}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="text-sm text-muted-foreground">{t.afterVisit}</p>
        </>
      )}
      <p className="text-sm text-muted-foreground">{t.nothingSent(clientFirstName)}</p>
    </section>
  );
}
