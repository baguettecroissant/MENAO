"use client";

import { useActionState } from "react";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState, type FormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";

const t = fr.installments;

/**
 * « Payer en 2, 3 ou 4 fois » (F-447, ADR 0609), sous le paiement en une fois : ouvre la page de
 * paiement avec Alma seul. Montré seulement si l'artisan l'accepte et si la somme est possible.
 * TODO(legal) : crédit à la consommation ; textes et mention à faire valider avant d'activer Alma.
 */
export function InstallmentsPay({ action }: { action: () => Promise<FormState> }) {
  const [state, formAction, pending] = useActionState(reachAction(action), initialFormState);
  return (
    <form action={formAction} className="flex flex-col gap-2">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <Button type="submit" size="lg" variant="secondary" disabled={pending}>
        {pending ? t.opening : t.pay}
      </Button>
      <p className="text-center text-xs leading-relaxed text-pretty text-muted-foreground">
        {t.payHint} <strong className="font-semibold text-label">{t.creditNotice}</strong>
      </p>
    </form>
  );
}
