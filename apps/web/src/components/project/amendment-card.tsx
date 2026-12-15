"use client";

import { FileText, MessageCircle } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import { sheetCard, SheetRow } from "@/components/pro/sheet";
import { Alert, Button, FieldError, Hint, buttonClasses, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { amendmentLineTtcCents, signedEuros, type AmendmentView } from "@/lib/amendments/view";
import { initialFormState } from "@/lib/auth/form";
import { refuseAmendment, startAmendmentSignature } from "@/lib/project/amendment-actions";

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
        <p>{t.payment}</p>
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
            href={messageHref as Route}
            className={buttonClasses({ variant: "outline", size: "sm", block: false })}
          >
            <MessageCircle aria-hidden="true" className="size-4" />
            {t.ask}
          </Link>
        )}
      </div>
      {signing ? (
        <SignForm target={target} askEmail={askEmail} />
      ) : (
        <Button type="button" size="lg" onClick={() => setSigning(true)}>
          {t.sign}
        </Button>
      )}
      {refusal?.error && <Alert tone="error">{refusal.error}</Alert>}
      <Button
        type="button"
        variant={refusing ? "danger" : "danger-text"}
        disabled={pending}
        onClick={() => {
          if (!refusing) return setRefusing(true);
          start(async () => setRefusal(await refuseAmendment(target)));
        }}
      >
        {pending ? t.refusing : refusing ? t.refuseConfirm : t.refuse}
      </Button>
    </section>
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
    startAmendmentSignature.bind(null, target),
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
