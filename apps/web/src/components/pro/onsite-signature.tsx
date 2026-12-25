"use client";

import { onsiteSignatureConsents } from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { PenLine } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState, useTransition, type FormEvent } from "react";
import { Drawer } from "@/components/drawer";
import { Alert, Button, Field, Hint } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { amendmentSignatureConsents } from "@/lib/amendments/view";
import {
  loadOnsiteAmendmentSignature,
  startOnsiteAmendmentSignature,
} from "@/lib/artisan/amendment-actions";
import {
  loadOnsiteSignature,
  startOnsiteSignature,
  type OnsiteSignatureSetup,
} from "@/lib/artisan/onsite-signature-actions";
import { firstOfMonth } from "@/lib/format";
import { reachServer } from "@/lib/reach-server";

const t = fr.pro.onsiteSignature;
const ta = fr.pro.amendment.onsite;
const tl = fr.clientQuote.signature.links;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const linkClasses = "text-xs font-medium text-primary-strong underline-offset-2 hover:underline";

/**
 * « Faire signer sur place » (lot 111 D, ADR 0484) : le client signe le devis envoyé sur le
 * téléphone de l'artisan. Cases, information de rétractation (particulier), puis signature chez
 * le prestataire avec un code envoyé par e-mail au client ; retour sur la fiche du chantier.
 */
export function OnsiteSignButton({
  quoteId,
  amendmentId,
  variant = "outline",
  label = t.open,
  block = true,
}: {
  quoteId?: string;
  /** Avenant envoyé (lot 112 F1) : même signature sur place, cases de l'avenant. */
  amendmentId?: string;
  variant?: "primary" | "outline";
  label?: string;
  block?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant={variant} size="lg" block={block} onClick={() => setOpen(true)}>
        <PenLine aria-hidden="true" className="size-4" />
        {label}
      </Button>
      {open && (
        <OnsiteSignDrawer
          quoteId={quoteId}
          amendmentId={amendmentId}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

export function OnsiteSignDrawer({
  quoteId,
  amendmentId,
  onClose,
}: {
  quoteId?: string;
  amendmentId?: string;
  onClose: () => void;
}) {
  const { data, isError } = useQuery({
    queryKey: ["onsite-signature", amendmentId ?? quoteId],
    queryFn: () =>
      amendmentId ? loadOnsiteAmendmentSignature(amendmentId) : loadOnsiteSignature(quoteId ?? ""),
    staleTime: 0,
    gcTime: 0,
  });
  const error = isError ? fr.errors.generic : data && !data.ok ? data.error : null;
  return (
    <Drawer open onClose={onClose} title={t.title} backLabel={t.cancel}>
      {error ? (
        <Alert tone="error">{error}</Alert>
      ) : !data?.ok ? (
        <p className="text-sm text-muted-foreground">{amendmentId ? ta.loading : t.loading}</p>
      ) : (
        <OnsiteSignForm setup={data.setup} />
      )}
    </Drawer>
  );
}

export function OnsiteSignForm({ setup }: { setup: OnsiteSignatureSetup }) {
  const amendment = setup.amendment ?? null;
  const names = amendment
    ? amendmentSignatureConsents(setup.withdrawal !== null)
    : onsiteSignatureConsents({ menao: setup.menao, retractation: setup.withdrawal !== null });
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const labels: Record<string, string> = {
    document: amendment ? ta.consent : t.consents.document,
    retractation: t.consents.retractation,
    echeancier: t.consents.echeancier(setup.schedule),
    cgu_prestataire: t.consents.cgu_prestataire,
    cgu_menao: t.consents.cgu_menao,
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (names.some((n) => !checked[n])) return setError(t.checkAll);
    const mail = email.trim();
    if (setup.needEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mail)) return setError(t.emailError);
    setError(null);
    start(async () => {
      const consents = Object.fromEntries(names.map((n) => [n, true as const]));
      const email = setup.needEmail ? mail : undefined;
      const retractation = setup.withdrawal !== null;
      const r = await reachServer(
        amendment
          ? startOnsiteAmendmentSignature({
              amendmentId: amendment.id,
              consents,
              email,
              retractation,
            })
          : startOnsiteSignature({
              quoteId: setup.quoteId,
              consents,
              email,
              menao: setup.menao,
              retractation,
            }),
      );
      if (!r.ok) {
        setError(r.error);
        return;
      }
      window.location.assign(r.url);
    });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      <p className="text-[0.9375rem] text-muted-foreground">
        {amendment ? ta.handOver(setup.clientName) : t.handOver(setup.clientName)}
      </p>
      <div className="flex flex-col gap-1 rounded-card border border-border px-4 py-3">
        {amendment ? (
          <span className="text-sm text-muted-foreground">
            {ta.title(amendment.number, setup.numero)}
          </span>
        ) : (
          setup.numero && (
            <span className="text-sm text-muted-foreground">{t.quote(setup.numero)}</span>
          )
        )}
        <span className="font-display text-3xl font-bold tabular-nums">
          {amendment && setup.totalTtcCents > 0 ? "+" : ""}
          {euros.format(setup.totalTtcCents / 100)}
        </span>
        <a
          href={
            amendment
              ? `/devis/${setup.quoteId}/avenants/${amendment.id}/pdf`
              : `/devis/${setup.quoteId}/pdf`
          }
          target="_blank"
          rel="noopener"
          className={`${linkClasses} self-start`}
        >
          {amendment ? ta.read : t.readQuote}
        </a>
      </div>

      <div className="flex flex-col gap-3">
        {names.map((name) => (
          <div key={name} className="flex flex-col gap-1">
            <label className="flex items-start gap-3 text-[0.9375rem]">
              <input
                type="checkbox"
                name={name}
                checked={checked[name] ?? false}
                onChange={(e) => setChecked((c) => ({ ...c, [name]: e.target.checked }))}
                className="mt-0.5 size-[1.125rem] shrink-0 accent-foreground"
              />
              <span>{labels[name]}</span>
            </label>
            {name === "cgu_prestataire" && (
              <p className="pl-7">
                <a
                  href="https://www.docuseal.com/terms"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={linkClasses}
                >
                  {tl.provider}
                </a>
              </p>
            )}
            {name === "cgu_menao" && (
              <p className="flex gap-3 pl-7">
                <a href="/cgu" target="_blank" rel="noopener" className={linkClasses}>
                  {tl.terms}
                </a>
                <a href="/confidentialite" target="_blank" rel="noopener" className={linkClasses}>
                  {tl.privacy}
                </a>
              </p>
            )}
            {name === "retractation" && setup.withdrawal && (
              <details className="ml-7 rounded-card bg-background px-3.5 py-2.5 text-[0.8125rem]">
                <summary className="cursor-pointer font-semibold">{t.withdrawalOpen}</summary>
                <div className="mt-2 flex flex-col gap-2 text-muted-foreground">
                  <b className="text-foreground">{setup.withdrawal.title}</b>
                  {setup.withdrawal.info.map((p) => (
                    <p key={p}>{p}</p>
                  ))}
                  <b className="mt-1 text-foreground">{setup.withdrawal.formTitle}</b>
                  <p>{setup.withdrawal.formIntro}</p>
                  {setup.withdrawal.formLines.map((l) => (
                    <p key={l}>{l}</p>
                  ))}
                  <p className="text-foreground">
                    {amendment ? ta.withdrawalAttached : t.withdrawalAttached}
                  </p>
                </div>
              </details>
            )}
          </div>
        ))}
      </div>

      {setup.needEmail && (
        <Field
          label={t.email}
          name="email"
          type="email"
          inputMode="email"
          autoComplete="off"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          hint={amendment ? ta.emailHint : t.emailHint}
          required
        />
      )}
      <Hint>{t.otp}</Hint>
      {error && <Alert tone="error">{error}</Alert>}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? t.submitting : t.submit}
      </Button>
    </form>
  );
}

/** Retour du prestataire après la signature sur place : l'enregistrement prend quelques secondes. */
export function OnsiteSignatureReturned() {
  const params = useSearchParams();
  if (params.get("signature") !== "sur-place") return null;
  return <Alert tone="success">{t.returned}</Alert>;
}

/** Délai de 7 jours sans paiement après une signature sur place (L221-10) : avertissement seul. */
export function OnsitePaymentNotice({
  until,
  text = t.paymentWait,
}: {
  until: string | null;
  /** Texte de l'avertissement (avenant signé sur place, lot 112 F2). */
  text?: (date: string) => string;
}) {
  if (!until) return null;
  const [y, m, d] = until.split("-").map(Number);
  const date = firstOfMonth(
    new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", timeZone: "UTC" }).format(
      new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1)),
    ),
  );
  return <Alert tone="info">{text(date)}</Alert>;
}
