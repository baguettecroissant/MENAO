"use client";

import { useActionState } from "react";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { payBalance, payRetention, payStart } from "@/lib/project/reception-actions";

const t = fr.balance;

/**
 * « Payer le solde » (F-32), le paiement au démarrage (F-146) ou la retenue de garantie (F-308) :
 * redirection vers le paiement Stripe du compte de l'artisan.
 */
export function BalancePayButton({
  chantierId,
  amount,
  kind = "solde",
}: {
  chantierId: string;
  amount: string;
  kind?: "solde" | "demarrage" | "retenue";
}) {
  const action = { solde: payBalance, demarrage: payStart, retenue: payRetention }[kind];
  const [state, formAction, pending] = useActionState(
    action.bind(null, chantierId),
    initialFormState,
  );
  return (
    <form action={formAction} className="flex flex-col gap-3">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? t.submitting : kind === "retenue" ? t.retentionSubmit : t.submit(amount)}
      </Button>
    </form>
  );
}
