"use client";

import { useActionState, useEffect } from "react";
import { Alert, Button, FieldError, Hint, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { markQuoteLinkOpened, startSignatureByLink } from "@/lib/project/quote-link-actions";

const t = fr.clientQuote.signature;
const tl = fr.quoteLink;
const linkClasses = "font-medium text-primary-strong underline-offset-2 hover:underline";

/**
 * Signature du devis reçu par lien (F-285, ADR 0480) : trois cases (pas les conditions de MENAO,
 * dont le client n'utilise pas le service), l'adresse e-mail si l'artisan ne l'a pas notée, puis
 * la signature chez le prestataire.
 */
export function QuoteLinkSignForm({
  token,
  schedule,
  askEmail,
}: {
  token: string;
  schedule: string;
  askEmail: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    reachAction(startSignatureByLink.bind(null, token)),
    initialFormState,
  );
  const errors = state.fieldErrors ?? {};
  const items = [
    { name: "document", label: t.consents.document, link: null },
    {
      name: "cgu_prestataire",
      label: t.consents.cgu_prestataire,
      link: { href: "https://www.docuseal.com/terms", label: t.links.provider },
    },
    { name: "echeancier", label: t.consents.echeancier(schedule), link: null },
  ];
  return (
    <form action={formAction} noValidate className="flex flex-col gap-4">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {askEmail && (
        <div className="flex flex-col gap-1.5">
          <label htmlFor="link-email" className="text-sm font-medium">
            {tl.email}
          </label>
          <input
            id="link-email"
            name="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            required
            defaultValue={state.values?.email}
            aria-describedby="link-email-hint"
            className={inputClasses}
          />
          <Hint id="link-email-hint">{tl.emailHint}</Hint>
        </div>
      )}
      <div className="flex flex-col gap-3">
        {items.map((item) => {
          const error = errors[item.name]?.[0];
          return (
            <div key={item.name} className="flex flex-col gap-1">
              <label className="flex items-start gap-3 text-[0.9375rem]">
                <input
                  type="checkbox"
                  name={item.name}
                  defaultChecked={state.values?.[item.name] === "on"}
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? `${item.name}-error` : undefined}
                  className="mt-0.5 size-[1.125rem] shrink-0 accent-foreground"
                />
                <span>{item.label}</span>
              </label>
              {item.link && (
                <p className="pl-7 text-xs">
                  <a
                    href={item.link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={linkClasses}
                  >
                    {item.link.label}
                  </a>
                </p>
              )}
              {error && (
                <div className="pl-7">
                  <FieldError id={`${item.name}-error`}>{error}</FieldError>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <Hint>{t.otp}</Hint>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? t.submitting : tl.signTitle}
      </Button>
    </form>
  );
}

/** Compte l'ouverture une fois par visite, depuis le navigateur (les aperçus de lien ne comptent pas). */
export function QuoteLinkOpened({ token }: { token: string }) {
  useEffect(() => {
    const key = `menao-devis-ouvert-${token.slice(0, 16)}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch {
      // Stockage refusé : l'ouverture est comptée quand même.
    }
    void markQuoteLinkOpened(token);
  }, [token]);
  return null;
}
