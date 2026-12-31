"use client";

import { installmentsAmountOk, type LinkPaymentView } from "@menao/core";
import { formatIban } from "@menao/validation";
import { Landmark } from "lucide-react";
import { useActionState } from "react";
import { InstallmentsPay } from "@/components/project/installments-pay";
import { sheetCard } from "@/components/pro/sheet";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { formatDay, formatDayMonth } from "@/lib/format";
import { announceTransferByLink, payByLink } from "@/lib/project/link-payment-actions";

const t = fr.linkPayment;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/** Intitulé d'une somme due (lot 113) : « Acompte », « Situation n° 1 »… */
export function linkDueLabel(due: NonNullable<LinkPaymentView["due"]>): string {
  switch (due.kind) {
    case "situation":
      return t.due.situation(due.situationNumber);
    case "acompte_avenant":
      return t.due.acompte_avenant(due.amendmentNumber);
    default:
      return t.due[due.kind];
  }
}

/**
 * « À payer maintenant » sur le lien du devis (F-298, lot 113, ADR 0491, maquette « Le lien
 * devient son chantier ») : la somme due la plus ancienne, calculée en base ; carte (paiements
 * ouverts et compte Stripe de l'artisan prêt), virement (IBAN et référence, ou « comme convenu »)
 * et « J'ai fait le virement », qui prévient l'artisan sans rien marquer payé.
 * TODO(legal) : IBAN de l'artisan affiché en entier sur un lien personnel, à faire valider.
 */
export function LinkPaymentPanel({
  token,
  view,
  cardOpen,
}: {
  token: string;
  view: LinkPaymentView;
  /** Paiements ouverts (launch.ts) : sinon, pas de bouton carte, le virement reste. */
  cardOpen: boolean;
}) {
  const due = view.due;
  const [payState, payAction, paying] = useActionState(
    reachAction(payByLink.bind(null, token, false)),
    initialFormState,
  );
  const [announceState, announceAction, announcing] = useActionState(
    reachAction(announceTransferByLink.bind(null, token)),
    initialFormState,
  );
  if (!due) return null;
  // Retenue de garantie réclamée (lot 114, maquette P114Alerte) : son intitulé en tête.
  const retention = due.kind === "retenue";
  const detail = retention
    ? t.retentionHint
    : [
        linkDueLabel(due),
        ...(due.dueOn ? [t.before(formatDayMonth(due.dueOn))] : []),
        ...(due.invoiceNumero ? [due.invoiceNumero] : []),
      ].join(" · ");
  return (
    <section aria-labelledby="a-payer" className={sheetCard}>
      <div className="flex flex-col items-center gap-1 rounded-card bg-foreground px-4 py-5 text-center text-background">
        <h2 id="a-payer" className="font-sans text-sm font-semibold opacity-80">
          {retention ? t.due.retenue : t.payNow}
        </h2>
        <span className="font-display text-[2.25rem] leading-none font-bold tracking-[-0.03em] tabular-nums">
          {euros.format(due.amountCents / 100)}
        </span>
        <span className="text-xs opacity-80">{detail}</span>
      </div>
      {cardOpen && view.card && (
        <form action={payAction} className="flex flex-col gap-3">
          {payState.error && <Alert tone="error">{payState.error}</Alert>}
          <Button type="submit" size="lg" disabled={paying}>
            {paying ? t.paying : t.payCard}
          </Button>
        </form>
      )}
      {cardOpen && view.card && view.installments && installmentsAmountOk(due.amountCents) && (
        <InstallmentsPay action={payByLink.bind(null, token, true)} />
      )}
      <div className="flex flex-col gap-2.5 rounded-xl border border-border bg-card p-3.5">
        <div className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid size-9 shrink-0 place-items-center rounded-xl bg-background text-label"
          >
            <Landmark className="size-4" />
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="text-sm font-semibold">{t.transferTitle}</span>
            <span className="text-xs text-muted-foreground">
              {view.iban ? t.transferTo(view.company) : t.asAgreed(view.company)}
            </span>
          </div>
        </div>
        {view.iban && (
          <p className="rounded-lg bg-background px-2.5 py-2 font-mono text-[0.8125rem] break-all text-label">
            {t.iban(formatIban(view.iban))}
            {view.reference && (
              <>
                <br />
                {t.reference(view.reference)}
              </>
            )}
          </p>
        )}
        {view.announcedAt ? (
          <p className="text-sm text-label">
            {t.announced(formatDay(view.announcedAt), view.company)}
          </p>
        ) : (
          <form action={announceAction} className="flex flex-col gap-2">
            {announceState.error && <Alert tone="error">{announceState.error}</Alert>}
            <button
              type="submit"
              disabled={announcing}
              className="self-start text-sm font-semibold text-primary-strong underline-offset-2 hover:underline disabled:opacity-60"
            >
              {announcing ? t.announcing : t.announce}
            </button>
          </form>
        )}
      </div>
    </section>
  );
}
