"use client";

import { ArrowRight, Lock, PenLine } from "lucide-react";
import { useActionState, useEffect, type ReactNode } from "react";
import { Alert, Button, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { signContract, startCheckout, type CheckoutState } from "@/lib/artisan/actions";
import { initialFormState, type FormState } from "@/lib/auth/form";
import { keepInput } from "@/lib/keep-input";
import { reachAction } from "@/lib/reach-server";

const t = fr.pro.onboarding.plans.contract;
const c = fr.pro.onboarding.plans.checkout;

/**
 * Les deux cases, jamais cochées d'avance : engagement (contrat, article 3.4), puis contrat et
 * annexes. La signature s'ouvre chez DocuSeal, avec un code reçu par e-mail.
 */
export function SignContractForm({
  engagement,
  annexes,
  children,
}: {
  engagement: string;
  annexes: number;
  /** L'essentiel du contrat, dans le même encadré que la case (article 3.4). */
  children: ReactNode;
}) {
  const [state, action, pending] = useActionState(
    reachAction<FormState>(signContract),
    initialFormState,
  );
  const box = "mt-0.5 size-5 shrink-0 accent-primary";
  return (
    <form
      action={action}
      onSubmit={keepInput(action)}
      data-signup-demo="sign"
      className="ob-sheet ob-pad flex flex-col gap-4 rounded-card bg-surface p-5 shadow-card"
    >
      {children}
      <div className="flex flex-col gap-3 rounded-2xl border-[1.5px] border-primary/30 bg-primary-soft p-4">
        <label className="flex cursor-pointer gap-3 text-sm text-label">
          <input type="checkbox" name="engagement" value="oui" required className={box} />
          <b className="text-foreground">{engagement}</b>
        </label>
        <label className="flex cursor-pointer gap-3 text-sm text-label">
          <input type="checkbox" name="contrat" value="oui" required className={box} />
          <span>
            {t.acceptBefore}
            <TextLink href="#contrat">{t.acceptContract(annexes)}</TextLink>
            {t.acceptMiddle}
            <TextLink href="/cgu-professionnels" target="_blank">
              {t.acceptTerms}
            </TextLink>
            {t.acceptAfter}
          </span>
        </label>
      </div>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <Button type="submit" size="lg" disabled={pending}>
        <PenLine aria-hidden="true" className="size-5" />
        {pending ? t.signing : t.sign}
      </Button>
      <p className="text-center text-[0.8125rem] text-muted-foreground">{t.signHint}</p>
    </form>
  );
}

/** Contrat signé : ouvre le formulaire de Stripe pour l'IBAN ou la carte. */
export function BankDetailsForm({ byCard }: { byCard: boolean }) {
  const [state, action, pending] = useActionState<CheckoutState, FormData>(
    reachAction(startCheckout),
    initialFormState,
  );
  // La page du formulaire se charge en entier : ses en-têtes autorisent Stripe (next.config).
  const { href } = state;
  useEffect(() => {
    if (href) window.location.assign(href);
  }, [href]);
  return (
    <form action={action} className="flex w-full flex-col gap-3">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <Button type="submit" size="lg" disabled={pending || Boolean(href)}>
        <ArrowRight aria-hidden="true" className="size-5" />
        {byCard ? c.submitCard : c.submitDebit}
      </Button>
      <p className="flex items-center justify-center gap-1.5 text-[0.8125rem] text-muted-foreground">
        <Lock aria-hidden="true" className="size-3.5" />
        {c.secure}
      </p>
    </form>
  );
}
