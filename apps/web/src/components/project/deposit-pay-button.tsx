"use client";

import { useActionState } from "react";
import { InstallmentsPay } from "@/components/project/installments-pay";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { payDeposit } from "@/lib/project/quote-actions";

const t = fr.clientQuote.deposit;

/**
 * « Payer l'acompte » (F-31) : redirection vers le paiement Stripe du compte de l'artisan, en une
 * fois ou, si l'artisan l'accepte, en plusieurs fois (F-447).
 */
export function DepositPayButton({
  quoteId,
  amount,
  installments = false,
}: {
  quoteId: string;
  amount: string;
  installments?: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    reachAction(payDeposit.bind(null, quoteId, false)),
    initialFormState,
  );
  return (
    <>
      <form action={formAction} className="flex flex-col gap-3">
        {state.error && <Alert tone="error">{state.error}</Alert>}
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? t.submitting : t.submit(amount)}
        </Button>
      </form>
      {installments && <InstallmentsPay action={payDeposit.bind(null, quoteId, true)} />}
    </>
  );
}
