"use client";

import { ArrowLeft } from "lucide-react";
import { useActionState, type ReactNode } from "react";
import { Alert, Button, CheckboxField, Field, TextLink, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { requestProCallback } from "@/lib/site/actions";
import { keepInput } from "@/lib/keep-input";

const f = fr.pro.assistant.callbackForm;

/**
 * Être rappelé sans compte : assistant des pages Pro (ADR 0218) et « Besoin d'aide ? » au début de
 * l'inscription (ADR 0521). La demande arrive dans « À appeler ».
 */
export function CallbackFields({
  submitLabel,
  sent,
}: {
  submitLabel?: ReactNode;
  sent: ReactNode;
}) {
  const [state, action, pending] = useActionState(requestProCallback, initialFormState);
  const errors = state.fieldErrors ?? {};
  if (state.success) return sent;
  return (
    <form action={action} onSubmit={keepInput(action)} className="flex flex-col gap-3" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <Field
        label={f.firstName}
        name="first_name"
        id="callback-first-name"
        autoComplete="given-name"
        maxLength={60}
        required
        defaultValue={state.values?.first_name}
        errors={errors.first_name}
      />
      <Field
        label={f.phone}
        name="phone"
        id="callback-phone"
        type="tel"
        autoComplete="tel"
        required
        defaultValue={state.values?.phone}
        errors={errors.phone}
      />
      <Field
        label={f.email}
        name="email"
        id="callback-email"
        type="email"
        autoComplete="email"
        required
        defaultValue={state.values?.email}
        errors={errors.email}
      />
      <Field
        label={f.trade}
        labelNote={f.optional}
        name="trade"
        id="callback-trade"
        maxLength={80}
        defaultValue={state.values?.trade}
        errors={errors.trade}
      />
      <Field
        label={f.city}
        labelNote={f.optional}
        name="city"
        id="callback-city"
        autoComplete="address-level2"
        maxLength={100}
        defaultValue={state.values?.city}
        errors={errors.city}
      />
      <CheckboxField name="consent" id="callback-consent" errors={errors.consent}>
        {f.consent}{" "}
        <TextLink href="/confidentialite-professionnels" target="_blank">
          {f.privacy}
        </TextLink>
      </CheckboxField>
      <Button type="submit" disabled={pending}>
        {submitLabel ?? f.submit}
      </Button>
    </form>
  );
}

export function CallbackForm({ onBack }: { onBack: () => void }) {
  return (
    <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-4 py-4">
      <button
        type="button"
        onClick={onBack}
        className={`inline-flex items-center gap-1.5 self-start rounded-sm text-sm font-medium text-primary-strong ${focusRing}`}
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {f.back}
      </button>
      <div className="flex flex-col gap-1">
        <h3 className="font-medium">{f.title}</h3>
        <p className="text-sm text-muted-foreground">{f.intro}</p>
      </div>
      <CallbackFields sent={<Alert tone="success">{f.sent}</Alert>} />
    </div>
  );
}
