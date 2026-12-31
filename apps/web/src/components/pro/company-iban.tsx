"use client";

import { formatIban } from "@menao/validation";
import { Landmark } from "lucide-react";
import { useActionState, useState } from "react";
import { Alert, Button, FieldError, Hint, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { saveIban } from "@/lib/artisan/bank-actions";
import { reachAction } from "@/lib/reach-server";
import { FoldLine } from "./fold";

const t = fr.pro.company.money;

/**
 * IBAN facultatif dans « Être payé » (F-298, lot 113, ADR 0491) : affiché sur les liens de
 * paiement et imprimé sur les factures à régler. Responsable de l'entreprise seulement.
 */
export function CompanyIbanLine({
  iban,
  example = false,
}: {
  iban: string | null;
  example?: boolean;
}) {
  const [open, setOpen] = useState(false);
  // Enregistré : le formulaire se referme, le message reste.
  const [state, formAction, pending] = useActionState(
    async (prev: Awaited<ReturnType<typeof saveIban>>, formData: FormData) => {
      const result = await reachAction(saveIban)(prev, formData);
      if (result.success) setOpen(false);
      return result;
    },
    initialFormState,
  );
  const error = state.fieldErrors?.iban?.[0];
  return (
    <FoldLine
      icon={Landmark}
      title={t.iban}
      detail={
        iban ? <span className="font-mono break-all">{formatIban(iban)}</span> : t.ibanMissing
      }
      trailing={
        !open &&
        !example && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            block={false}
            onClick={() => setOpen(true)}
          >
            {iban ? t.ibanEdit : t.ibanAdd}
          </Button>
        )
      }
    >
      {state.success && !open && (
        <p role="status" className="px-4 pb-3.5 text-sm text-success sm:px-5">
          {state.success}
        </p>
      )}
      {open && (
        <form action={formAction} noValidate className="flex flex-col gap-2 px-4 pb-5 sm:px-5">
          {state.error && <Alert tone="error">{state.error}</Alert>}
          <p className="text-sm text-muted-foreground">{t.ibanHint}</p>
          <label htmlFor="entreprise-iban" className="text-sm font-medium">
            {t.ibanLabel}
          </label>
          <input
            id="entreprise-iban"
            name="iban"
            autoComplete="off"
            spellCheck={false}
            placeholder="FR76 …"
            defaultValue={state.values?.iban ?? (iban ? formatIban(iban) : "")}
            aria-invalid={error ? true : undefined}
            aria-describedby="entreprise-iban-hint"
            className={`${inputClasses} font-mono`}
          />
          {error ? (
            <FieldError id="entreprise-iban-hint">{error}</FieldError>
          ) : (
            <Hint id="entreprise-iban-hint">{t.ibanEmptyHint}</Hint>
          )}
          <div className="flex gap-2">
            <Button type="submit" size="sm" block={false} disabled={pending}>
              {pending ? t.ibanSaving : t.ibanSave}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              block={false}
              onClick={() => setOpen(false)}
            >
              {t.ibanCancel}
            </Button>
          </div>
        </form>
      )}
    </FoldLine>
  );
}
