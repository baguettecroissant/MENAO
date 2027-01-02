import type { ClientChantierAction } from "@menao/core";
import { RealObject, TODO_OBJECTS } from "@/components/objects/objects";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AnyRoute } from "@/lib/route";

const t = fr.chantier.action;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/**
 * Action attendue du client (maquettes « Mes chantiers ») : signer le devis reçu, payer l'acompte
 * une fois le devis signé, le paiement au démarrage pendant les travaux (F-146), puis le solde une
 * fois le chantier réceptionné (F-32). L'objet de l'action (terminal, devis et stylo) l'illustre,
 * comme dans « À faire » (F-353).
 */
export function ChantierActionBlock({
  action,
  totalTtcCents,
  chantierId,
  startPercent = null,
}: {
  action: ClientChantierAction;
  totalTtcCents: number | null;
  chantierId: string;
  /** Part prévue au démarrage, pour la carte du paiement au démarrage. */
  startPercent?: number | null;
}) {
  const start = action.kind === "payer_demarrage";
  const expired = action.kind === "devis_expire";
  const sign = action.kind === "signer_devis" || action.kind === "devis_expire";
  const title = start ? t.startTitle : expired ? t.expiredTitle : sign ? t.signTitle : t.payTitle;
  const text = start
    ? startPercent !== null && t.startText(startPercent)
    : sign
      ? expired
        ? t.expiredText
        : t.signText
      : action.kind === "payer_solde"
        ? t.payBalanceText
        : t.payText;
  const href = start
    ? `/mon-espace/chantiers/${chantierId}/demarrage`
    : action.kind === "payer_solde"
      ? `/mon-espace/chantiers/${chantierId}/solde`
      : action.kind === "payer_acompte"
        ? `/mon-espace/devis/${action.quoteId}/acompte`
        : `/mon-espace/devis/${action.quoteId}`;
  return (
    <section
      aria-label={title}
      className="group flex flex-col gap-4 rounded-card border border-primary/45 bg-surface p-4 shadow-raised sm:p-5 md:flex-row md:items-center md:gap-6"
    >
      <div className="flex min-w-0 flex-1 items-center gap-4 sm:gap-6">
        <RealObject name={TODO_OBJECTS[action.kind]} className="size-16 sm:size-24" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {start && (
            <span className="mb-1 self-start rounded-pill bg-primary-soft px-2.5 py-1 text-xs font-semibold text-primary-strong">
              {t.startChip}
            </span>
          )}
          <h2 className="text-lg leading-snug font-bold">{title}</h2>
          {text && <p className="text-sm text-label">{text}</p>}
          {!sign && (
            <dl className="mt-1.5 flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <div>
                <dt className="sr-only">{t.payNow}</dt>
                <dd className="font-display text-[1.75rem] leading-none font-bold tracking-tight tabular-nums">
                  {euros.format(action.amountCents / 100)}
                </dd>
              </div>
              {!start && totalTtcCents !== null && (
                <div className="flex gap-1.5 text-sm text-muted-foreground">
                  <dt>{t.total}</dt>
                  <dd className="tabular-nums">{euros.format(totalTtcCents / 100)}</dd>
                </div>
              )}
            </dl>
          )}
        </div>
      </div>
      <ButtonLink href={href as AnyRoute} size="lg" block className="md:w-auto md:min-w-56">
        {start
          ? fr.startPayment.submit(euros.format(action.amountCents / 100))
          : sign
            ? expired
              ? t.expired
              : t.sign
            : t.pay}
      </ButtonLink>
    </section>
  );
}
