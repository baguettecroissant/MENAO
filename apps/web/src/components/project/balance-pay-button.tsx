"use client";

import { useActionState } from "react";
import { InstallmentsPay } from "@/components/project/installments-pay";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { payBalance, payRetention, payStart } from "@/lib/project/reception-actions";

const t = fr.balance;

/**
 * « Payer le solde » (F-32), le paiement au démarrage (F-146) ou la retenue de garantie (F-308) :
 * redirection vers le paiement Stripe du compte de l'artisan, en une fois ou, si l'artisan
 * l'accepte, en plusieurs fois (F-447).
 */
export function BalancePayButton({
  chantierId,
  amount,
  kind = "solde",
  installments = false,
}: {
  chantierId: string;
  amount: string;
  kind?: "solde" | "demarrage" | "retenue";
  installments?: boolean;
}) {
  const action = { solde: payBalance, demarrage: payStart, retenue: payRetention }[kind];
  const [state, formAction, pending] = useActionState(
    reachAction(action.bind(null, chantierId, false)),
    initialFormState,
  );
  return (
    <>
      <form action={formAction} className="flex flex-col gap-3">
        {state.error && <Alert tone="error">{state.error}</Alert>}
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? t.submitting : kind === "retenue" ? t.retentionSubmit : t.submit(amount)}
        </Button>
      </form>
      {installments && <InstallmentsPay action={action.bind(null, chantierId, true)} />}
    </>
  );
}
