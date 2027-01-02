"use client";

import {
  einvoiceAttention,
  einvoiceBlockState,
  ereportingBlockState,
  parisToday,
  type EInvoiceBlockState,
  type EInvoiceConnectionView,
  type VatRegime,
} from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, Check, Inbox, Link2, Lock, Plug, Receipt, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Alert, Button, ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  disconnectEInvoice,
  keepEInvoiceElsewhere,
  receiveEInvoiceHere,
  setEReporting,
  startEInvoiceConnection,
} from "@/lib/artisan/einvoice-actions";
import { COMPANY_KEY } from "@/lib/artisan/menu-queries";
import { MONEY_KEY } from "@/lib/artisan/money-data";
import { formatDay, formatTimeAgo } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { HashFold } from "./hash-fold";

const t = fr.pro.company.einvoice;

/** État dans le résumé de la ligne : en couleur s'il attend un geste. */
const DETAIL_TONE: Record<EInvoiceBlockState, string> = {
  bientot: "",
  a_relier: "font-medium text-warning",
  en_cours: "",
  transfert: "",
  reliee: "",
  ailleurs: "font-medium text-warning",
  refusee: "font-medium text-danger",
  a_reconnecter: "font-medium text-danger",
};

/** Retours de SUPER PDP (`/pro/entreprise?fe=…`). */
const RETURNS = ["retour", "annule", "erreur", "expire", "autre_siren"] as const;
type ReturnState = (typeof RETURNS)[number];

/** Page des factures reçues : Dépenses › À vérifier. */
const RECEIVED_HREF = "/pro/depenses#depenses-a-verifier";

/**
 * « Facture électronique » de Mon entreprise (lot 120, F-313, ADR 0504), une ligne qui s'ouvre
 * (F-454, ADR 0616) : le responsable relie son entreprise à la plateforme agréée SUPER PDP, une
 * fois pour toutes, puis voit l'état du raccordement. « Avant de commencer » dessous tant que
 * l'entreprise est à relier.
 */
export function CompanyEInvoice({
  einvoice,
  vat,
}: {
  einvoice: EInvoiceConnectionView;
  vat: { regime: VatRegime; debits: boolean } | null;
}) {
  const queryClient = useQueryClient();
  const params = useSearchParams();
  // Message du retour de SUPER PDP, gardé après le nettoyage de l'adresse.
  const [notice] = useState<ReturnState | null>(() => {
    const fe = params.get("fe");
    return (RETURNS as readonly string[]).includes(fe ?? "") ? (fe as ReturnState) : null;
  });
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const state = einvoiceBlockState(einvoice);
  const attention = einvoiceAttention(einvoice, parisToday());
  // « Garder l'autre » choisi : plus rien n'attend.
  const tone = state === "ailleurs" && einvoice.keepElsewhere ? "" : DETAIL_TONE[state];

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: COMPANY_KEY });
    void queryClient.invalidateQueries({ queryKey: MONEY_KEY });
  };

  useEffect(() => {
    if (!notice) return;
    void queryClient.invalidateQueries({ queryKey: COMPANY_KEY });
    void queryClient.invalidateQueries({ queryKey: MONEY_KEY });
    window.history.replaceState(null, "", `${window.location.pathname}#facture-electronique`);
  }, [notice, queryClient]);

  /** Une action : bouton occupé, message d'erreur, puis données relues. */
  const run = async (action: () => Promise<{ error?: string }>) => {
    setPending(true);
    setError(null);
    try {
      const result = await action();
      if (result.error) setError(result.error);
      refresh();
    } catch {
      setError(t.errors.unavailable);
    } finally {
      setPending(false);
    }
  };

  const start = async () => {
    setPending(true);
    setError(null);
    try {
      const result = await startEInvoiceConnection();
      if ("url" in result) {
        window.location.assign(result.url);
        return;
      }
      setError(result.error);
    } catch {
      setError(t.errors.unavailable);
    }
    setPending(false);
  };

  const disconnect = () => {
    if (!window.confirm(t.linked.disconnectConfirm)) return;
    void run(disconnectEInvoice);
  };

  let body: ReactNode;
  switch (state) {
    case "bientot":
      body = <Text>{t.soon}</Text>;
      break;
    case "a_relier":
      body = (
        <>
          <ul className="flex flex-col gap-3">
            {t.points.map((point) => (
              <Tick key={point.title} title={point.title} text={point.text} />
            ))}
          </ul>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1">
            <Button type="button" block={false} disabled={pending} onClick={() => void start()}>
              <Link2 aria-hidden="true" className="size-4" />
              {pending ? t.opening : t.connect}
            </Button>
            <span className="text-[0.8125rem] text-muted-foreground">{t.connectHint}</span>
          </div>
        </>
      );
      break;
    case "en_cours":
    case "transfert":
    case "refusee":
      body = (
        <>
          <Text>
            {state === "en_cours" ? t.pending : state === "transfert" ? t.transfer : t.refused}
          </Text>
          {state !== "transfert" && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              block={false}
              className="self-start"
              disabled={pending}
              onClick={() => void start()}
            >
              <Link2 aria-hidden="true" className="size-4" />
              {pending ? t.opening : t.resume}
            </Button>
          )}
        </>
      );
      break;
    case "a_reconnecter":
      body = (
        <>
          <Text>{t.reconnectText}</Text>
          <Button
            type="button"
            block={false}
            className="self-start"
            disabled={pending}
            onClick={() => void start()}
          >
            <Link2 aria-hidden="true" className="size-4" />
            {pending ? t.opening : t.reconnect}
          </Button>
        </>
      );
      break;
    case "ailleurs":
      body = einvoice.keepElsewhere ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <Text>{t.elsewhere.kept}</Text>
          <button
            type="button"
            disabled={pending}
            onClick={() => void run(receiveEInvoiceHere)}
            className="text-sm font-semibold text-primary-strong underline-offset-2 hover:underline disabled:opacity-60"
          >
            {t.elsewhere.receiveHere}
          </button>
        </div>
      ) : (
        <>
          <Text>{t.elsewhere.text}</Text>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              block={false}
              size="sm"
              disabled={pending}
              onClick={() => void run(receiveEInvoiceHere)}
            >
              {t.elsewhere.receiveHere}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              block={false}
              disabled={pending}
              onClick={() => void run(() => keepEInvoiceElsewhere(true))}
            >
              {t.elsewhere.keep}
            </Button>
          </div>
          <p className="text-[0.8125rem] leading-snug text-muted-foreground">{t.elsewhere.help}</p>
        </>
      );
      break;
    case "reliee": {
      const l = t.linked;
      const production = einvoice.env === "production";
      body = (
        <>
          <dl className="flex flex-col gap-2 text-[0.875rem]">
            {einvoice.directoryIdentifier && (
              <Row
                label={l.address}
                value={
                  production ? l.siren(einvoice.directoryIdentifier) : einvoice.directoryIdentifier
                }
              />
            )}
            {production && einvoice.connectedAt && (
              <Row label={l.directory} value={l.registered(formatDay(einvoice.connectedAt))} />
            )}
            <Row
              label={l.lastSync}
              value={einvoice.lastSyncAt ? formatTimeAgo(einvoice.lastSyncAt) : l.noSync}
            />
            <Row label={l.received} value={l.receivedValue(einvoice.receivedThisMonth)} />
          </dl>
          <p className="text-[0.8125rem] leading-snug text-muted-foreground">{l.help}</p>
          <EReporting einvoice={einvoice} vat={vat} pending={pending} run={run} />
          <div className="flex flex-wrap gap-2">
            <ButtonLink href={RECEIVED_HREF as AnyRoute} variant="secondary" size="sm">
              <Inbox aria-hidden="true" className="size-4" />
              {l.see}
            </ButtonLink>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              block={false}
              disabled={pending}
              onClick={disconnect}
            >
              <X aria-hidden="true" className="size-4" />
              {l.disconnect}
            </Button>
          </div>
        </>
      );
      break;
    }
  }

  return (
    <HashFold
      id="facture-electronique"
      open={notice !== null}
      icon={Plug}
      title={t.title}
      detail={
        <>
          <span className={tone}>{t.badges[state]}</span>
          {attention && (
            <span className="font-medium text-warning"> · {t.attention[attention]}</span>
          )}
        </>
      }
    >
      {notice && (
        <Alert tone={notice === "retour" ? "success" : notice === "annule" ? "info" : "error"}>
          {t.returns[notice]}
        </Alert>
      )}
      <p className="text-sm text-muted-foreground">{t.platform}</p>
      {body}
      {error && <Alert tone="error">{error}</Alert>}
      {state === "a_relier" && (
        <div className="flex flex-col gap-3 border-t border-border pt-4">
          <h3 className="font-sans text-[0.9375rem] font-bold">{t.before.title}</h3>
          <ul className="flex flex-col gap-3">
            {t.before.points.map((point) => (
              <Tick key={point.title} title={point.title} text={point.text} />
            ))}
          </ul>
          <p className="flex items-start gap-2 text-sm text-label">
            <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {t.before.note}
          </p>
        </div>
      )}
    </HashFold>
  );
}

const vatT = fr.pro.company.vat;

/**
 * « Ventes aux particuliers » (lot 121, F-315, ADR 0505, maquette P121Declarer) : la question
 * posée une fois au responsable, puis qui déclare, le premier envoi ou la dernière déclaration.
 */
function EReporting({
  einvoice,
  vat,
  pending,
  run,
}: {
  einvoice: EInvoiceConnectionView;
  vat: { regime: VatRegime; debits: boolean } | null;
  pending: boolean;
  run: (action: () => Promise<{ error?: string }>) => Promise<void>;
}) {
  const e = t.ereporting;
  const state = ereportingBlockState(einvoice, parisToday());
  if (!state) return null;
  const vatValue = vat
    ? e.vatValue(
        vatT.regime.options[vat.regime].title,
        vat.regime === "franchise" ? null : vat.debits,
      )
    : null;
  const choose = (by: "menao" | "autre") => {
    if (by === "autre" && state !== "question" && !window.confirm(e.toOtherConfirm)) return;
    void run(() => setEReporting(by));
  };
  return (
    <div className="flex flex-col gap-3 border-t border-border pt-3">
      <h3 className="flex items-center gap-2 font-sans text-[0.9375rem] font-bold">
        <Receipt aria-hidden="true" className="size-4 text-label" />
        {e.title}
      </h3>
      {state === "question" ? (
        <>
          <p className="text-[0.875rem] font-semibold">{e.question}</p>
          <p className="text-[0.8125rem] leading-snug text-muted-foreground">{e.questionHelp}</p>
          <div className="grid gap-2 sm:grid-cols-2">
            {(
              [
                ["menao", e.menao, e.menaoHint],
                ["autre", e.other, e.otherHint],
              ] as const
            ).map(([by, title, hint]) => (
              <button
                key={by}
                type="button"
                disabled={pending}
                onClick={() => choose(by)}
                className="flex flex-col items-start rounded-xl border border-border px-3.5 py-2.5 text-left transition-colors hover:border-primary hover:bg-primary-soft disabled:opacity-60"
              >
                <span className="text-[0.875rem] font-semibold">{title}</span>
                <span className="text-[0.78rem] text-muted-foreground">{hint}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <dl className="flex flex-col gap-2 text-[0.875rem]">
            <Row label={e.by} value={state === "autre" ? e.byOther : e.byMenao} />
            {state !== "autre" && vatValue && <Row label={e.vat} value={vatValue} />}
            {state === "pret" && <Row label={e.firstSend} value={e.firstSendValue} />}
            {state === "actif" && (
              <>
                <Row
                  label={e.lastDeclaration}
                  value={
                    einvoice.lastDeclarationStatus && einvoice.lastDeclarationPeriodEnd
                      ? e.declaration[einvoice.lastDeclarationStatus](
                          formatDay(einvoice.lastDeclarationPeriodEnd),
                        )
                      : e.noDeclaration
                  }
                />
                <Row
                  label={e.thisMonth}
                  value={e.thisMonthValue(
                    einvoice.reportedTransactionsThisMonth,
                    einvoice.reportedPaymentsThisMonth,
                  )}
                />
              </>
            )}
          </dl>
          {state === "pret" && (
            <p className="flex items-start gap-2.5 rounded-xl bg-[#f3f4ff] px-3.5 py-3 text-[0.8125rem] leading-snug">
              <CalendarCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary" />
              {e.ready}
            </p>
          )}
          {state === "actif" && einvoice.reportsInCorrection > 0 && (
            <Alert tone="info">{e.correction}</Alert>
          )}
          <p className="text-[0.8125rem] leading-snug text-muted-foreground">
            {state === "autre" ? e.otherHelp : e.outside}
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            block={false}
            className="self-start"
            disabled={pending}
            onClick={() => choose(state === "autre" ? "menao" : "autre")}
          >
            {state === "autre" ? e.toMenao : e.toOther}
          </Button>
        </>
      )}
    </div>
  );
}

function Text({ children }: { children: ReactNode }) {
  return <p className="text-[0.875rem] leading-relaxed text-label">{children}</p>;
}

function Tick({ title, text }: { title: string; text: string }) {
  return (
    <li className="flex items-start gap-2.5">
      <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
      <span className="flex flex-col">
        <span className="text-[0.875rem] font-semibold">{title}</span>
        <span className="text-[0.8125rem] text-muted-foreground">{text}</span>
      </span>
    </li>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-label">{label}</dt>
      <dd className="text-right font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
