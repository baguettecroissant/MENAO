"use client";

import {
  type ConnectTokenPrefill,
  completeConnectPrefill,
  type ConnectDetails,
  typedBirthDate,
} from "@menao/core";
import { connectDetailsSchema } from "@menao/validation";
import { type FormEvent, useRef, useState, useSyncExternalStore, useTransition } from "react";
import { z } from "zod";
import { Alert, Button, CheckboxField, Field } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { createConnectAccount } from "@/lib/artisan/actions";
import { forgetBirthDate, recallBirthDate } from "@/lib/artisan/birth-date-memo";
import { createConnectTokens } from "@/lib/artisan/connect-tokens";
import { uploadIdentityToStripe } from "@/lib/artisan/stripe-identity";
import { useFirstError } from "@/lib/first-error";
import { useSettingsRoute } from "@/components/pro/use-settings-route";
import { connectStripePath } from "./stripe-link";

const t = fr.pro.onboarding.connect;

type Errors = Record<string, string[] | undefined>;

const noSubscribe = () => () => {};

/**
 * Premier passage à l'étape Paiements (ADR 0215) : l'artisan saisit dans MENAO ce que Stripe
 * demanderait encore (date de naissance, adresse personnelle, IBAN, associé unique). Ces données
 * partent directement chez Stripe dans des jetons créés par le navigateur ; le compte est créé
 * pré-rempli, puis le formulaire Stripe intégré s'ouvre. Sans clé publique, un simple bouton.
 * La date de naissance arrive remplie quand MENAO l'a lue sur la pièce d'identité déposée depuis
 * ce navigateur (ADR 0375) ; elle n'est pas enregistrée et s'efface une fois envoyée à Stripe.
 */
export function ConnectPrepareForm({
  prefill,
  today,
  userId,
}: {
  prefill: ConnectTokenPrefill | null;
  /** Date du jour (AAAA-MM-JJ, heure de Paris). */
  today: string;
  userId: string;
}) {
  // Lue dans le navigateur après l'affichage (rien côté serveur).
  const readBirthDate = useSyncExternalStore(
    noSubscribe,
    () => recallBirthDate(userId),
    () => null,
  );
  // Null tant que l'artisan n'a rien tapé : le champ montre alors la date lue, s'il y en a une.
  const [typed, setTyped] = useState<string | null>(null);
  const birthDate = typed ?? typedBirthDate(readBirthDate ?? "");
  const [pending, startTransition] = useTransition();
  const settings = useSettingsRoute();
  const [error, setError] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const formRef = useRef<HTMLFormElement>(null);
  useFirstError(formRef, errors);
  const [sameAddress, setSameAddress] = useState(false);
  const personal = prefill?.person != null || prefill?.account?.business_type === "individual";
  const businessAddress = prefill?.businessAddress ?? null;
  const askSoleOwner = prefill?.person != null && prefill.soleOwnerDefault != null;

  /** Crée les jetons (si possible), puis le compte, puis ouvre le formulaire Stripe intégré. */
  function open(details: ConnectDetails | null) {
    startTransition(async () => {
      // Pièce d'identité déposée dans MENAO (ADR 0378) : envoyée à Stripe avec le reste, pour
      // que l'artisan n'ait pas à la refaire.
      const identityDocument =
        prefill && personal ? await uploadIdentityToStripe(prefill.publishableKey) : null;
      const tokens = prefill
        ? await createConnectTokens(
            prefill.publishableKey,
            completeConnectPrefill(prefill, { ...(details ?? {}), identityDocument }),
          )
        : {};
      const result = await createConnectAccount(tokens, details?.website ?? null);
      if (result.error) return setError(result.error);
      // Partie chez Stripe : la date de naissance gardée par le navigateur n'a plus d'usage.
      forgetBirthDate(userId);
      window.location.assign(connectStripePath(settings));
    });
  }

  if (!prefill) {
    return (
      <div className="flex flex-col gap-2">
        {error && <Alert tone="error">{error}</Alert>}
        <Button
          type="button"
          disabled={pending}
          data-signup-demo="stripe"
          onClick={() => open(null)}
          className="sm:w-auto sm:self-start sm:px-6"
        >
          {t.start}
        </Button>
      </div>
    );
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "");
    const parsed = connectDetailsSchema({ personal, today, businessAddress }).safeParse({
      birthDate: value("birthDate"),
      sameAddress,
      line1: value("line1"),
      postalCode: value("postalCode"),
      city: value("city"),
      iban: value("iban"),
      soleOwner: form.get("soleOwner") === "on",
      website: value("website"),
    });
    if (!parsed.success) {
      setErrors(z.flattenError(parsed.error).fieldErrors);
      return;
    }
    setErrors({});
    open(parsed.data);
  }

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      data-signup-demo="stripe"
      className="flex flex-col gap-4"
      noValidate
    >
      <div className="flex flex-col gap-1">
        <h3 className="font-semibold">{t.prepare.title}</h3>
        <p className="text-sm text-muted-foreground">{t.prepare.intro}</p>
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      {personal && (
        <>
          <Field
            label={t.prepare.birthDate}
            name="birthDate"
            // Au clavier, sans calendrier : une date de naissance est trop loin pour le parcourir.
            inputMode="numeric"
            placeholder={t.prepare.birthDatePlaceholder}
            autoComplete="bday"
            required
            value={birthDate}
            onChange={(event) => {
              const { value, selectionStart } = event.currentTarget;
              // Correction au milieu : laissée telle quelle, sinon le curseur saute à la fin.
              setTyped(selectionStart === value.length ? typedBirthDate(value) : value);
            }}
            onBlur={() => setTyped(typedBirthDate(birthDate))}
            hint={readBirthDate && typed === null ? t.prepare.birthDateRead : undefined}
            errors={errors.birthDate}
          />
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-1.5 text-sm font-medium">{t.prepare.homeAddress}</legend>
            {businessAddress && (
              <CheckboxField
                name="sameAddress"
                checked={sameAddress}
                onChange={(event) => setSameAddress(event.currentTarget.checked)}
              >
                {t.prepare.sameAddress}
              </CheckboxField>
            )}
            {!(sameAddress && businessAddress) && (
              <>
                <Field
                  label={t.prepare.line1}
                  name="line1"
                  autoComplete="street-address"
                  required
                  errors={errors.line1}
                />
                <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
                  <Field
                    label={t.prepare.postalCode}
                    name="postalCode"
                    inputMode="numeric"
                    autoComplete="postal-code"
                    maxLength={5}
                    required
                    errors={errors.postalCode}
                  />
                  <Field
                    label={t.prepare.city}
                    name="city"
                    autoComplete="address-level2"
                    required
                    errors={errors.city}
                  />
                </div>
              </>
            )}
          </fieldset>
        </>
      )}
      {askSoleOwner && (
        <div className="flex flex-col gap-1">
          <CheckboxField name="soleOwner" defaultChecked={prefill.soleOwnerDefault === true}>
            {t.prepare.soleOwner}
          </CheckboxField>
          <p className="pl-[1.875rem] text-xs text-muted-foreground">{t.prepare.soleOwnerHint}</p>
        </div>
      )}
      <Field
        label={t.prepare.iban}
        name="iban"
        hint={t.prepare.ibanHint}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        required
        errors={errors.iban}
      />
      <Field
        label={t.prepare.website}
        labelNote={t.prepare.optional}
        name="website"
        hint={t.prepare.websiteHint}
        inputMode="url"
        autoComplete="url"
        autoCapitalize="none"
        spellCheck={false}
        errors={errors.website}
      />
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <Button type="submit" disabled={pending} className="sm:w-auto sm:px-6">
          {pending ? t.prepare.sending : t.prepare.submit}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={pending}
          data-signup-demo="stripe"
          onClick={() => open(null)}
          className="sm:w-auto"
        >
          {t.prepare.skip}
        </Button>
      </div>
    </form>
  );
}
