"use client";

import { FileText, MessageCircle } from "lucide-react";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { sheetCard, SheetRow } from "@/components/pro/sheet";
import { Alert, Button, FieldError, Hint, buttonClasses, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { amendmentLineTtcCents, signedEuros, type AmendmentView } from "@/lib/amendments/view";
import { initialFormState } from "@/lib/auth/form";
import { reachAction, reachServer } from "@/lib/reach-server";
import { formatDay } from "@/lib/format";
import {
  payAmendmentDeposit,
  refuseAmendment,
  startAmendmentSignature,
} from "@/lib/project/amendment-actions";
import type { AnyRoute } from "@/lib/route";

const t = fr.clientAmendment;
const ts = fr.clientQuote.signature;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const linkClasses = "font-medium text-primary-strong underline-offset-2 hover:underline";

/**
 * Avenant reçu (lot 112 F1, F-295, maquette P112Client) : ce qui change ligne par ligne (TTC),
 * devis signé, avenant et nouveau total, planning et paiement, puis lire, poser une question,
 * signer (mêmes cases que le devis) ou refuser. Espace particulier, ou page du lien (`token`).
 */
export function AmendmentCard({
  view,
  pdfHref,
  messageHref = null,
  token,
  askEmail = false,
}: {
  view: AmendmentView;
  pdfHref: string;
  /** Messagerie du chantier (particulier de MENAO) ; rien pour le client du carnet. */
  messageHref?: string | null;
  token?: string;
  /** Client du carnet sans adresse e-mail : demandée pour le code et l'avenant signé. */
  askEmail?: boolean;
}) {
  const target = { amendmentId: view.id, ...(token ? { token } : {}) };
  const [signing, setSigning] = useState(false);
  const [refusing, setRefusing] = useState(false);
  const [refusal, setRefusal] = useState<{ error?: string; success?: string } | null>(null);
  const [pending, start] = useTransition();
  const titleId = `avenant-${view.id}`;

  if (refusal?.success) return <Alert tone="info">{refusal.success}</Alert>;

  return (
    <section aria-labelledby={titleId} className={sheetCard}>
      <div className="flex flex-col gap-1">
        <h2 id={titleId} className="text-lg sm:text-xl">
          {t.proposes(view.issuer)}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t.numbered(view.number, view.quote.numero)}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <span className="text-[0.8125rem] font-bold tracking-[0.04em] text-muted-foreground uppercase">
          {t.changes}
        </span>
        <ul className="flex flex-col">
          {view.lines.map((line, i) => {
            const ttc = amendmentLineTtcCents(line);
            return (
              <li
                key={`${i}-${line.designation}`}
                className="flex items-baseline justify-between gap-4 border-t border-border py-2 text-sm first:border-t-0"
              >
                <span>{line.designation}</span>
                <span
                  className={`font-semibold whitespace-nowrap tabular-nums ${
                    ttc < 0 ? "text-danger" : "text-success"
                  }`}
                >
                  {signedEuros(ttc)}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      <dl className="rounded-xl bg-background p-3.5">
        <SheetRow label={t.quote}>{euros.format(view.contract.beforeTtcCents / 100)}</SheetRow>
        <SheetRow label={t.amendment}>{signedEuros(view.totals.totalTtcCents)}</SheetRow>
        <SheetRow label={t.after}>
          <span className="text-base">{euros.format(view.contract.afterTtcCents / 100)}</span>
        </SheetRow>
      </dl>
      <div className="flex flex-col gap-1 text-sm text-label">
        {view.extraDays !== 0 && <p>{t.planning(view.extraDays)}</p>}
        <p>
          {view.payment.mode === "acompte" &&
          view.payment.depositPercent &&
          view.payment.depositCents > 0
            ? t.paymentDeposit(
                view.payment.depositPercent,
                euros.format(view.payment.depositCents / 100),
              )
            : t.payment}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <a
          href={pdfHref}
          target="_blank"
          rel="noopener"
          className={buttonClasses({ variant: "outline", size: "sm", block: false })}
        >
          <FileText aria-hidden="true" className="size-4" />
          {t.readPdf}
          <span className="sr-only"> {fr.clientQuote.newTab}</span>
        </a>
        {messageHref && (
          <Link
            href={messageHref as AnyRoute}
            className={buttonClasses({ variant: "outline", size: "sm", block: false })}
          >
            <MessageCircle aria-hidden="true" className="size-4" />
            {t.ask}
          </Link>
        )}
      </div>
      {signing && <SignForm target={target} askEmail={askEmail} />}
      {refusal?.error && <Alert tone="error">{refusal.error}</Alert>}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        {!signing && (
          <Button type="button" size="lg" onClick={() => setSigning(true)} className="sm:flex-1">
            {t.sign}
          </Button>
        )}
        <Button
          type="button"
          size="lg"
          block={false}
          variant={refusing ? "danger" : "danger-text"}
          disabled={pending}
          onClick={() => {
            if (!refusing) return setRefusing(true);
            start(async () => setRefusal(await reachServer(refuseAmendment(target))));
          }}
        >
          {pending ? t.refusing : refusing ? t.refuseConfirm : t.refuse}
        </Button>
      </div>
    </section>
  );
}

/**
 * Avenant signé (lot 112 F2, F-296, maquettes P112F2Acompte et P112F2Avoir) : acompte demandé à
 * la signature (« Payer par carte » pour le particulier connecté ; sur la page du lien,
 * l'information seule), et trop-perçu (« <Entreprise> vous doit … », puis « Remboursé le … »).
 */
export function SignedAmendmentCard({
  view,
  canPayOnline,
}: {
  view: AmendmentView;
  /** Particulier connecté : paiement par carte ouvert (deposit-checkout). */
  canPayOnline: boolean;
}) {
  const deposit = view.deposit;
  const due = deposit && (deposit.status === "a_payer" || deposit.status === "en_cours");
  const refund = view.refund;
  if (!due && !refund) return null;
  const titleId = `avenant-signe-${view.id}`;
  return (
    <section aria-labelledby={titleId} className={sheetCard}>
      <span className="inline-flex items-center gap-1.5 self-start rounded-chip bg-success-soft px-2.5 py-1 text-xs font-bold text-success">
        <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
        {t.signed(view.number)}
      </span>
      {due && deposit ? (
        <>
          <div className="flex flex-col gap-1">
            <h2 id={titleId} className="text-lg sm:text-xl">
              {t.depositTitle}
            </h2>
            {view.payment.depositPercent && (
              <p className="text-sm text-label">
                {t.depositIntro(view.payment.depositPercent, view.number)}
              </p>
            )}
          </div>
          <dl className="rounded-xl bg-background p-3.5">
            <SheetRow label={t.amendmentTtc(view.number)}>
              {euros.format(view.totals.totalTtcCents / 100)}
            </SheetRow>
            {view.payment.depositPercent && (
              <SheetRow label={t.depositLine(view.payment.depositPercent)}>
                {euros.format(deposit.amountCents / 100)}
              </SheetRow>
            )}
            <SheetRow label={t.withBalance}>
              {euros.format((view.totals.totalTtcCents - deposit.amountCents) / 100)}
            </SheetRow>
          </dl>
          {deposit.status === "en_cours" ? (
            <Alert tone="info">{t.depositPending}</Alert>
          ) : (
            <>
              <div className="flex flex-col items-center gap-1 rounded-card bg-ink px-4 py-5 text-background">
                <span className="text-sm opacity-80">{t.payNow}</span>
                <span className="font-display text-[2rem] leading-none font-bold tracking-[-0.02em] tabular-nums">
                  {euros.format(deposit.amountCents / 100)}
                </span>
              </div>
              {canPayOnline && deposit.canPay && <PayDepositButton amendmentId={view.id} />}
            </>
          )}
          <p className="text-center text-xs text-muted-foreground">{t.direct(view.issuer)}</p>
        </>
      ) : (
        <h2 id={titleId} className="sr-only">
          {t.signed(view.number)}
        </h2>
      )}
      {refund && (
        <div className="flex flex-col gap-1 rounded-card bg-background p-3.5 text-sm">
          <span className="font-semibold">
            {t.owes(view.issuer, euros.format(refund.amountCents / 100))}
          </span>
          {refund.status === "rembourse" && (
            <span className="text-success">
              {t.refunded(refund.refundedOn ? formatDay(refund.refundedOn) : null)}
            </span>
          )}
        </div>
      )}
    </section>
  );
}

function PayDepositButton({ amendmentId }: { amendmentId: string }) {
  const [state, formAction, pending] = useActionState(
    reachAction(payAmendmentDeposit.bind(null, amendmentId)),
    initialFormState,
  );
  return (
    <form action={formAction} className="flex flex-col gap-3">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? t.paying : t.payCard}
      </Button>
    </form>
  );
}

function SignForm({
  target,
  askEmail,
}: {
  target: { amendmentId: string; token?: string };
  askEmail: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    reachAction(startAmendmentSignature.bind(null, target)),
    initialFormState,
  );
  const errors = state.fieldErrors ?? {};
  const items = [
    { name: "document", label: t.consent, link: null },
    {
      name: "cgu_prestataire",
      label: ts.consents.cgu_prestataire,
      link: { href: "https://www.docuseal.com/terms", label: ts.links.provider },
    },
  ];
  const emailId = `avenant-email-${target.amendmentId}`;
  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {askEmail && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor={emailId} className="text-sm font-medium">
            {fr.quoteLink.email}
          </label>
          <input
            id={emailId}
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            defaultValue={state.values?.email}
            aria-describedby={`${emailId}-hint`}
            className={inputClasses}
          />
          <Hint id={`${emailId}-hint`}>{t.emailHint}</Hint>
        </div>
      )}
      <div className="flex flex-col gap-3">
        {items.map((item) => {
          const error = errors[item.name]?.[0];
          const errorId = `${target.amendmentId}-${item.name}-error`;
          return (
            <div key={item.name} className="flex flex-col gap-1">
              <label className="flex items-start gap-3 text-[0.9375rem]">
                <input
                  type="checkbox"
                  name={item.name}
                  defaultChecked={state.values?.[item.name] === "on"}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? errorId : undefined}
                  className="mt-0.5 size-[1.125rem] shrink-0 accent-foreground"
                />
                <span>{item.label}</span>
              </label>
              {item.link && (
                <p className="pl-7 text-xs">
                  <a
                    href={item.link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={linkClasses}
                  >
                    {item.link.label}
                  </a>
                </p>
              )}
              {error && (
                <div className="pl-7">
                  <FieldError id={errorId}>{error}</FieldError>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <Hint>{ts.otp}</Hint>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? t.submitting : t.sign}
      </Button>
    </form>
  );
}
