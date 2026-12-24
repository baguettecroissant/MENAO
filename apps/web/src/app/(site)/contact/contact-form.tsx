"use client";

import { useActionState } from "react";
import { Alert, Button, Field, FieldError, TextLink, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState, type FormState } from "@/lib/auth/form";
import { sendContactMessage } from "@/lib/site/actions";

const t = fr.pages.contact;

/** `defaultEmail` : adresse du compte connecté (aide de l'espace commercial, ADR 0510). */
export function ContactForm({ defaultEmail }: { defaultEmail?: string | null } = {}) {
  const [state, action, pending] = useActionState(sendContactMessage, initialFormState);
  if (state.success) {
    return (
      <div className="flex flex-col gap-3">
        <Alert tone="success">{state.success}</Alert>
        {state.values?.suivi && (
          <TextLink href="/echanges" className="self-start text-sm">
            {t.follow}
          </TextLink>
        )}
      </div>
    );
  }
  return (
    <ContactFields state={state} action={action} pending={pending} defaultEmail={defaultEmail} />
  );
}

/** Champs du formulaire, sans la confirmation : la page Contact l'affiche à sa façon. */
export function ContactFields({
  state,
  action,
  pending,
  defaultEmail,
}: {
  state: FormState;
  action: (data: FormData) => void;
  pending: boolean;
  defaultEmail?: string | null;
}) {
  const errors = state.fieldErrors ?? {};
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <div className="grid items-start gap-4 sm:grid-cols-2">
        <Field
          label={t.email}
          name="email"
          type="email"
          autoComplete="email"
          required
          hint={t.privacy}
          defaultValue={state.values?.email ?? defaultEmail ?? undefined}
          errors={errors.email}
        />
        <Field
          label={t.subject}
          name="subject"
          maxLength={150}
          defaultValue={state.values?.subject}
          errors={errors.subject}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor="contact-message" className="text-sm font-medium text-foreground">
          {t.message}
        </label>
        <textarea
          id="contact-message"
          name="message"
          rows={6}
          maxLength={2000}
          required
          defaultValue={state.values?.message}
          aria-invalid={errors.message ? true : undefined}
          aria-describedby={errors.message ? "contact-message-error" : undefined}
          className={`${inputClasses} min-h-40 resize-y py-3 leading-relaxed`}
        />
        {errors.message && <FieldError id="contact-message-error">{errors.message[0]}</FieldError>}
      </div>
      <Button type="submit" size="lg" block={false} disabled={pending} className="self-start">
        {t.submit}
      </Button>
    </form>
  );
}
