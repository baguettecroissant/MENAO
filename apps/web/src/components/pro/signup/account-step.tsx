"use client";

import {
  sentSignupFor,
  signupZoneInput,
  type ArtisanSignupDraft,
  type OAuthProvider,
  type SentSignup,
} from "@menao/core";
import { PASSWORD_MIN_LENGTH } from "@menao/validation";
import { ArrowRight } from "lucide-react";
import { useRef, useState, useTransition, type FormEvent } from "react";
import { SignOutForm } from "@/components/auth/sign-out-form";
import { PasswordField, PhoneField } from "@/components/form-fields";
import { OAuthButtons } from "@/components/oauth-buttons";
import { Alert, Button, CheckboxField, Field, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { useFirstError } from "@/lib/first-error";
import {
  completeArtisanOAuthSignup,
  continueAsArtisanWithProvider,
  signUpArtisan,
  type ArtisanSignupState,
} from "@/lib/auth/artisan-signup-actions";
import { usePreparedPrefill } from "@/lib/artisan/prepared-prefill";
import { usePartnerCode } from "@/lib/partners/use-partner-code";
import { reachServer } from "@/lib/reach-server";
import { StepFooter, StepTitle } from "./signup-ui";

const t = fr.pro.signUp.account;
const s = fr.signUp;

export type OAuthIdentity = {
  providerLabel: string;
  email: string | null;
  firstName: string;
  lastName: string;
};

/**
 * Ce qui a été tapé à l'étape « compte », gardé en mémoire le temps du parcours : tout est encore là
 * en revenant du code ou d'une étape précédente. Jamais enregistré dans le navigateur (mot de passe).
 */
export type AccountEntry = Omit<ReturnType<typeof accountFields>, "firstName" | "lastName"> & {
  /** null : nom proposé, laissé tel quel (il suit l'entreprise choisie). */
  firstName: string | null;
  lastName: string | null;
};

/** Choix du parcours, dans la forme attendue par le serveur (revérifiée là-bas). */
function profilePayload(draft: ArtisanSignupDraft) {
  return {
    tradeCodes: draft.tradeCodes,
    jobRange: draft.jobRange,
    siret: draft.company?.siret,
    isDirigeant: draft.isDirigeant,
    assujettiTva: draft.assujettiTva,
    zone: signupZoneInput(draft),
  };
}

function accountFields(form: FormData) {
  const value = (name: string) => String(form.get(name) ?? "");
  return {
    firstName: value("firstName"),
    lastName: value("lastName"),
    phone: value("phone"),
    email: value("email"),
    password: value("password"),
    acceptTerms: form.get("acceptTerms") === "on",
    marketingOptIn: form.get("marketingOptIn") === "on",
    referralCode: value("referralCode"),
  };
}

/** Étape « compte » : par e-mail (puis code reçu par e-mail), ou finalisation Google ou Apple. */
export function AccountStep({
  draft,
  providers,
  oauth,
  entry,
  onEntry,
  sent,
  onCodeSent,
  onProfileInvalid,
}: {
  draft: ArtisanSignupDraft;
  providers: readonly OAuthProvider[];
  oauth?: OAuthIdentity;
  entry: AccountEntry | null;
  onEntry: (entry: AccountEntry) => void;
  sent: SentSignup | null;
  onCodeSent: (sent: SentSignup) => void;
  onProfileInvalid: () => void;
}) {
  const [state, setState] = useState<ArtisanSignupState>({});
  const [pending, startTransition] = useTransition();
  const errors = state.fieldErrors ?? {};
  const formRef = useRef<HTMLFormElement>(null);
  useFirstError(formRef, state.fieldErrors);
  // Le dirigeant qui s'est reconnu à l'étape « entreprise » n'a pas à retaper son nom.
  const manager = draft.isDirigeant ? draft.company?.managers[0] : undefined;
  // Lien partenaire ou de parrainage suivi (F-59, F-60) : lu dans l'adresse, transmis avec le
  // compte ; sinon, code de parrainage saisi (facultatif).
  const linkCode = usePartnerCode();
  // Inscription préparée par un conseiller (ADR 0395) : coordonnées pré-remplies, modifiables.
  const prepared = usePreparedPrefill();
  const proposed = {
    firstName: oauth?.firstName || prepared?.firstName || manager?.firstName || "",
    lastName: oauth?.lastName || prepared?.lastName || manager?.lastName || "",
  };
  // Saisie retrouvée à l'arrivée sur l'étape ; ensuite, les champs vivent leur vie.
  const [saved] = useState(entry);
  const [referralOpen, setReferralOpen] = useState(Boolean(saved?.referralCode));

  function remember(form: HTMLFormElement) {
    const typed = accountFields(new FormData(form));
    onEntry({
      ...typed,
      firstName: typed.firstName === proposed.firstName ? null : typed.firstName,
      lastName: typed.lastName === proposed.lastName ? null : typed.lastName,
    });
    return typed;
  }

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const { referralCode, ...account } = remember(e.currentTarget);
    const profile = profilePayload(draft);
    const partnerCode = linkCode ?? referralCode;
    const key = JSON.stringify([profile, account, partnerCode]);
    // Même saisie : le code est déjà parti, en demander un autre serait refusé (une minute).
    const alreadySent = sentSignupFor(sent, key, Date.now());
    if (alreadySent) return onCodeSent(alreadySent);
    startTransition(async () => {
      // La finalisation Google ou Apple redirige en cas de succès : elle ne renvoie alors rien.
      const result = (
        oauth
          ? await reachServer(
              completeArtisanOAuthSignup({ profile, account, partnerCode, offer: draft.offer }),
            )
          : await reachServer(
              signUpArtisan({
                profile,
                account,
                partnerCode,
                previousPassword: sent?.password,
                offer: draft.offer,
              }),
            )
      ) as ArtisanSignupState | undefined;
      if (!result) return;
      if (result.codeSentTo) {
        return onCodeSent({
          email: result.codeSentTo,
          password: account.password,
          key,
          at: Date.now(),
        });
      }
      setState(result);
      if (result.profileInvalid) onProfileInvalid();
    });
  }

  return (
    <>
      <StepTitle
        title={oauth ? t.oauthTitle : t.title}
        lead={oauth ? t.oauthLead(oauth.providerLabel, oauth.email) : t.lead}
      />
      {!oauth && (
        <OAuthButtons
          providers={providers}
          action={continueAsArtisanWithProvider}
          next={linkCode ? `?p=${linkCode}` : null}
        />
      )}

      <form
        ref={formRef}
        id="artisan-account"
        onSubmit={submit}
        onChange={(e) => remember(e.currentTarget)}
        className="flex flex-col gap-5"
        noValidate
      >
        {state.error && <Alert tone="error">{state.error}</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field
            label={s.firstName}
            name="firstName"
            autoComplete="given-name"
            required
            defaultValue={saved?.firstName ?? proposed.firstName}
            errors={errors.firstName}
          />
          <Field
            label={s.lastName}
            name="lastName"
            autoComplete="family-name"
            required
            defaultValue={saved?.lastName ?? proposed.lastName}
            errors={errors.lastName}
          />
        </div>
        {!oauth && (
          <>
            <Field
              label={t.email}
              name="email"
              type="email"
              autoComplete="email"
              required
              defaultValue={saved?.email ?? prepared?.email ?? undefined}
              errors={errors.email}
            />
            <PasswordField
              label={s.password}
              name="password"
              autoComplete="new-password"
              required
              minLength={PASSWORD_MIN_LENGTH}
              hint={s.passwordHint}
              defaultValue={saved?.password}
              errors={errors.password}
            />
          </>
        )}
        <PhoneField
          label={t.phone}
          name="phone"
          required
          hint={t.phoneHint}
          defaultValue={saved?.phone ?? prepared?.phone?.replace(/^\+33/, "0") ?? undefined}
          errors={errors.phone}
        />
        {linkCode ? (
          <p className="text-sm text-muted-foreground">{t.referralApplied(linkCode)}</p>
        ) : referralOpen ? (
          <Field
            label={t.referralLabel}
            name="referralCode"
            autoComplete="off"
            autoCapitalize="none"
            maxLength={32}
            hint={t.referralHint}
            defaultValue={saved?.referralCode}
          />
        ) : (
          <button
            type="button"
            onClick={() => setReferralOpen(true)}
            className="self-start text-sm font-medium text-primary-strong underline-offset-2 hover:underline"
          >
            {t.referralToggle}
          </button>
        )}
        <div className="flex flex-col gap-3">
          <CheckboxField
            name="acceptTerms"
            required
            defaultChecked={saved?.acceptTerms}
            errors={errors.acceptTerms}
          >
            {s.acceptTermsBefore}
            <TextLink href="/cgu-professionnels" target="_blank">
              {t.terms}
            </TextLink>
            {s.acceptTermsMiddle}
            <TextLink href="/confidentialite-professionnels" target="_blank">
              {s.privacy}
            </TextLink>
            .
          </CheckboxField>
          <CheckboxField name="marketingOptIn" defaultChecked={saved?.marketingOptIn}>
            {s.marketing}
          </CheckboxField>
        </div>
      </form>

      {oauth && (
        <SignOutForm>
          <button
            type="submit"
            className="min-h-touch text-sm font-medium text-muted-foreground underline-offset-2 hover:underline"
          >
            {t.notYou}
          </button>
        </SignOutForm>
      )}

      <StepFooter>
        <Button size="lg" type="submit" form="artisan-account" disabled={pending}>
          {oauth ? t.oauthSubmit : t.submit}
          <ArrowRight aria-hidden="true" className="size-5" />
        </Button>
      </StepFooter>
    </>
  );
}
