import type { RetentionView } from "@menao/core";
import { BalancePayButton } from "@/components/project/balance-pay-button";
import { fr } from "@/i18n/fr";

const t = fr.linkPayment;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/**
 * « Payer la retenue de garantie » dans l'espace du particulier (F-308, ADR 0500), avec les textes
 * de la page de paiement par lien : une fois réclamée par l'artisan, sans réserve en cours ;
 * paiement par carte sur le compte de l'artisan.
 */
export function RetentionPay({
  chantierId,
  retention,
}: {
  chantierId: string;
  retention: RetentionView;
}) {
  if (retention?.mode !== "retenue" || retention.state !== "reclamee") return null;
  if (retention.retainedCents <= 0) return null;
  const amount = euros.format(retention.retainedCents / 100);
  return (
    <section className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <span className="flex flex-col gap-0.5">
          <h2 className="font-sans text-[0.9375rem] font-bold">{t.due.retenue}</h2>
          <span className="text-[0.8125rem] text-label">{t.retentionHint}</span>
        </span>
        <span className="font-display text-lg font-bold tabular-nums">{amount}</span>
      </div>
      {retention.inProgress ? (
        <p className="text-[0.8125rem] text-label">{fr.balance.retentionInProgress}</p>
      ) : (
        <BalancePayButton chantierId={chantierId} amount={amount} kind="retenue" />
      )}
    </section>
  );
}
