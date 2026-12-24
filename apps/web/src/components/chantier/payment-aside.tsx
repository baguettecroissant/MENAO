import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { RealObject } from "@/components/objects/objects";

/**
 * Colonne de paiement du particulier (acompte, démarrage, solde) : le montant du jour à côté du
 * terminal, à qui il est versé, puis le bouton vers Stripe (F-353). Paiement direct sur le compte de
 * l'artisan (règle 12).
 */
export function PaymentAside({
  label,
  amount,
  beneficiary,
  notes,
  secure,
  children,
}: {
  label: string;
  amount: string;
  beneficiary: string;
  notes: readonly string[];
  secure: string;
  /** Bouton de paiement, ou paiement en cours de confirmation. */
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5 shadow-raised sm:p-6">
      <div className="group flex items-center gap-4">
        <RealObject name="terminal" className="-ml-1 size-20 lg:max-xl:size-16" />
        <div className="flex min-w-0 flex-col gap-1.5">
          <span className="text-sm font-semibold text-label">{label}</span>
          <span className="font-display text-[2.25rem] leading-none font-bold tracking-tight whitespace-nowrap tabular-nums lg:max-xl:text-[1.75rem]">
            {amount}
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-2 border-t border-border pt-4">
        <p className="text-sm">{beneficiary}</p>
        {notes.map((note) => (
          <p key={note} className="text-xs text-muted-foreground">
            {note}
          </p>
        ))}
      </div>
      {children}
      <p className="inline-flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground">
        <Lock aria-hidden="true" className="size-3.5 shrink-0" />
        {secure}
      </p>
    </section>
  );
}
