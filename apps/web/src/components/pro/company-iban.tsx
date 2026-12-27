"use client";

import { formatIban } from "@menao/validation";
import { Landmark } from "lucide-react";
import { useActionState, useState } from "react";
import { Alert, Button, FieldError, Hint, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { saveIban } from "@/lib/artisan/bank-actions";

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
      const result = await saveIban(prev, formData);
      if (result.success) setOpen(false);
      return result;
    },
    initialFormState,
  );
  const error = state.fieldErrors?.iban?.[0];
  return (
    <li className="border-t border-border py-2">
      <div className="flex min-h-[2.25rem] items-center gap-3">
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-[0.7rem] bg-background text-label"
        >
          <Landmark className="size-[18px]" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[0.9rem] font-medium">{t.iban}</span>
          <span
            className={`text-[0.78rem] text-muted-foreground ${iban ? "font-mono break-all" : ""}`}
          >
            {iban ? formatIban(iban) : t.ibanHint}
          </span>
        </span>
        {!open && !example && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            block={false}
            onClick={() => setOpen(true)}
          >
            {iban ? t.ibanEdit : t.ibanAdd}
          </Button>
        )}
      </div>
      {state.success && !open && (
        <p role="status" className="pt-1 text-[0.8125rem] text-success">
          {state.success}
        </p>
      )}
      {open && (
        <form action={formAction} noValidate className="flex flex-col gap-2 pt-2">
          {state.error && <Alert tone="error">{state.error}</Alert>}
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
    </li>
  );
}
