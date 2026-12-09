"use client";

import { useActionState } from "react";
import { Alert, Button, FieldError } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { eraseAccount } from "@/lib/admin/account-actions";
import { initialFormState } from "@/lib/auth/form";

const t = fr.admin.deletion.erase;

/**
 * « Effacer le compte » (F-261, ADR 0457) : dernière étape d'une demande de suppression, après la
 * réponse à la personne. Effet annoncé selon les chantiers à garder, case de confirmation.
 */
export function EraseAccount({ userId, chantiers }: { userId: string; chantiers: number }) {
  const [state, erase, erasing] = useActionState(eraseAccount, initialFormState);
  const confirmError = state.fieldErrors?.confirm?.[0];
  return (
    <form action={erase} noValidate className="flex flex-col gap-2 border-t border-border pt-4">
      <input type="hidden" name="userId" value={userId} />
      <p className="text-sm font-medium">{t.title}</p>
      <p className="text-sm text-muted-foreground">{t.effect(chantiers)}</p>
      {state.success && <Alert tone="success">{state.success}</Alert>}
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          name="confirm"
          className="mt-0.5 size-4"
          aria-invalid={confirmError ? true : undefined}
          aria-describedby={confirmError ? "erase-confirm-error" : undefined}
        />
        {t.confirm}
      </label>
      {confirmError && <FieldError id="erase-confirm-error">{confirmError}</FieldError>}
      <Button
        type="submit"
        variant="danger"
        size="sm"
        block={false}
        disabled={erasing}
        className="self-start"
      >
        {t.submit}
      </Button>
    </form>
  );
}
