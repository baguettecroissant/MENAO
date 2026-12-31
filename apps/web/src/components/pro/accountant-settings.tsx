"use client";

import { ACCOUNTANT_PERIODS } from "@menao/core";
import { Send } from "lucide-react";
import { useActionState, useState, useTransition } from "react";
import { Alert, Button, Card, CheckboxField, Field, RadioGroup } from "@/components/ui";
import { formatDay } from "@/lib/format";
import { fr } from "@/i18n/fr";
import {
  saveAccountantSettings,
  sendAccountantExportNow,
  type AccountantSendResult,
} from "@/lib/artisan/accountant-actions";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";

const t = fr.pro.accountant;

export type AccountantSettingsValues = {
  enabled: boolean;
  email: string;
  period: (typeof ACCOUNTANT_PERIODS)[number];
  includeInvoices: boolean;
  includeExpenses: boolean;
};

/**
 * Réglages de l'envoi au comptable (F-63) : envoi automatique, adresse, rythme et parties
 * envoyées ; puis « Envoyer maintenant » pour la dernière période complète.
 */
export function AccountantSettingsForm({
  initial,
  saved,
  lastPeriod,
  nextSend,
  alreadySent,
}: {
  initial: AccountantSettingsValues;
  /** Réglages déjà enregistrés : l'envoi à la main est possible. */
  saved: boolean;
  /** « septembre 2026 » : période envoyée par « Envoyer maintenant ». */
  lastPeriod: string;
  /** Date du prochain envoi automatique, en toutes lettres (null : désactivé). */
  nextSend: string | null;
  /** Période de « Envoyer maintenant » déjà envoyée (F-267) : date et adresse du dernier envoi. */
  alreadySent: { at: string; recipient: string } | null;
}) {
  const [state, formAction, pending] = useActionState(
    reachAction(saveAccountantSettings),
    initialFormState,
  );
  const [result, setResult] = useState<AccountantSendResult | null>(null);
  // Second envoi de la même période (F-267) : avertissement, puis « Renvoyer quand même ».
  const [warning, setWarning] = useState<{ at: string; recipient: string } | null>(null);
  const [sending, startSending] = useTransition();
  const send = (confirm: boolean) =>
    startSending(async () => {
      setResult(null);
      const outcome = await sendAccountantExportNow(confirm);
      if (outcome.status === "already_sent") {
        setWarning({ at: outcome.sentAt, recipient: outcome.recipient });
        return;
      }
      setWarning(null);
      setResult(outcome);
    });
  const errors = state.fieldErrors ?? {};
  const values = state.values;
  const checked = (name: keyof AccountantSettingsValues) =>
    values ? values[name] === "on" : Boolean(initial[name]);

  return (
    <>
      <Card className="flex flex-col gap-5">
        <h2 className="sr-only">{t.settingsTitle}</h2>
        <form action={formAction} className="flex flex-col gap-5" noValidate>
          <Field
            label={t.email}
            name="email"
            type="email"
            autoComplete="email"
            defaultValue={values?.email ?? initial.email}
            errors={errors.email}
            required
          />
          <CheckboxField name="enabled" defaultChecked={checked("enabled")}>
            {t.enabled}
          </CheckboxField>
          <RadioGroup
            legend={t.period}
            name="period"
            defaultValue={values?.period ?? initial.period}
            options={ACCOUNTANT_PERIODS.map((value) => ({
              value,
              label: t.periods[value].label,
              description: t.periods[value].detail,
            }))}
            errors={errors.period}
          />
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1.5 text-sm font-semibold">{t.parts}</legend>
            <CheckboxField name="includeInvoices" defaultChecked={checked("includeInvoices")}>
              {t.invoices}
            </CheckboxField>
            <CheckboxField
              name="includeExpenses"
              defaultChecked={checked("includeExpenses")}
              errors={errors.includeExpenses}
            >
              {t.expenses}
            </CheckboxField>
          </fieldset>
          {state.error && <Alert tone="error">{state.error}</Alert>}
          {state.success && <Alert tone="success">{state.success}</Alert>}
          <p className="text-sm text-muted-foreground">{nextSend ? t.next(nextSend) : t.off}</p>
          <Button type="submit" disabled={pending} block={false} className="self-start">
            {pending ? t.saving : t.save}
          </Button>
        </form>
      </Card>

      <Card className="flex flex-col gap-4">
        <h2 className="text-lg font-medium">{t.sendTitle}</h2>
        {saved ? (
          <>
            <p className="text-sm text-muted-foreground">{t.sendLead(lastPeriod, initial.email)}</p>
            {alreadySent && !warning && result?.status !== "envoye" && (
              <p className="text-sm text-muted-foreground">
                {t.alreadySentNote(formatDay(alreadySent.at))}
              </p>
            )}
            {result?.status === "envoye" && <Alert tone="success">{t.sent(result.period)}</Alert>}
            {result && result.status !== "envoye" && result.status !== "already_sent" && (
              <Alert tone="error">{t.sendErrors[result.status]}</Alert>
            )}
            {warning ? (
              <div
                role="alertdialog"
                aria-labelledby="accountant-resend-title"
                className="flex flex-col gap-3 rounded-input border border-warning/40 bg-warning-soft p-4"
              >
                <p id="accountant-resend-title" className="text-sm font-semibold">
                  {t.resend.title(lastPeriod, formatDay(warning.at), warning.recipient)}
                </p>
                <p className="text-sm text-label">{t.resend.text}</p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" block={false} disabled={sending} onClick={() => send(true)}>
                    {sending ? t.sending : t.resend.confirm}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    block={false}
                    disabled={sending}
                    onClick={() => setWarning(null)}
                  >
                    {t.resend.cancel}
                  </Button>
                </div>
              </div>
            ) : (
              <Button
                type="button"
                variant="outline"
                block={false}
                className="self-start"
                disabled={sending}
                onClick={() => {
                  // Déjà parti (historique) : l'avertissement avant tout envoi.
                  if (alreadySent) setWarning(alreadySent);
                  else send(false);
                }}
              >
                <Send aria-hidden="true" className="size-4" />
                {sending ? t.sending : t.send(lastPeriod)}
              </Button>
            )}
          </>
        ) : (
          <p className="text-sm text-muted-foreground">{t.saveFirst}</p>
        )}
      </Card>
    </>
  );
}
