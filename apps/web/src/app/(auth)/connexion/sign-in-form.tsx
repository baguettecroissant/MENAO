"use client";

import { ArrowRight, Check, KeyRound, Mail } from "lucide-react";
import { useActionState, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { AuthHeading } from "@/components/auth/auth-page";
import { Alert, Button, ButtonLink, Field, focusRing, TextLink } from "@/components/ui";
import { PasswordField } from "@/components/form-fields";
import { fr } from "@/i18n/fr";
import { sendMagicLink, signIn } from "@/lib/auth/actions";
import { initialFormState, type FormState } from "@/lib/auth/form";

const t = fr.authShell;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Attente avant de pouvoir redemander un lien, en secondes. */
const RESEND_DELAY = 45;

/**
 * Connexion en deux temps (F-228, ADR 0426) : l'adresse e-mail d'abord, puis le mot de passe ou
 * un lien reçu par e-mail. L'étape 1 ne consulte pas le serveur : rien ne dit si un compte existe.
 */
export function SignInForm({
  next,
  signUpHref,
  context,
  intro,
  before,
}: {
  next: string;
  signUpHref: "/inscription" | "/pro/inscription";
  /** Pastille « pourquoi on se connecte ». */
  context: string | null;
  intro: string;
  /** Alertes et boutons Google / Apple, montrés à la première étape seulement. */
  before: ReactNode;
}) {
  const [email, setEmail] = useState("");
  const [step, setStep] = useState<"email" | "method">("email");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [password, passwordAction, passwordPending] = useActionState(signIn, initialFormState);
  // Écran « lien envoyé », quitté par « Utiliser mon mot de passe ».
  const [showSent, setShowSent] = useState(false);
  const [wait, setWait] = useState(0);
  const [link, linkAction, linkPending] = useActionState(
    async (prev: FormState, formData: FormData) => {
      const result = await sendMagicLink(prev, formData);
      if (result.success) {
        setShowSent(true);
        setWait(RESEND_DELAY);
      }
      return result;
    },
    initialFormState,
  );

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  function toMethod(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = email.trim();
    if (!EMAIL.test(value)) {
      setEmailError(t.emailInvalid);
      return;
    }
    setEmail(value);
    setEmailError(null);
    setStep("method");
  }

  const chip = (
    <div className="flex min-h-13 items-center gap-3 rounded-input border border-border bg-surface py-1 pr-2 pl-4">
      <Mail aria-hidden="true" className="size-[1.125rem] shrink-0 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate font-semibold">{email}</span>
      <button
        type="button"
        aria-label={t.editLabel}
        onClick={() => {
          setStep("email");
          setShowSent(false);
        }}
        className={`min-h-touch rounded-md px-3 text-sm font-semibold text-primary-strong ${focusRing}`}
      >
        {t.edit}
      </button>
    </div>
  );

  if (step === "email") {
    return (
      <>
        <AuthHeading title={t.signInTitle} intro={intro} context={context} />
        {before}
        <form onSubmit={toMethod} className="flex flex-col gap-4" noValidate>
          <Field
            label={fr.signIn.email}
            name="email"
            type="email"
            autoComplete="username"
            inputMode="email"
            placeholder={t.emailPlaceholder}
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            errors={emailError ? [emailError] : undefined}
          />
          <Button type="submit" className="rounded-full">
            {t.continue}
            <ArrowRight aria-hidden="true" className="size-[1.125rem]" />
          </Button>
        </form>
        <div className="flex flex-col gap-2.5 pt-1">
          <p className="text-center text-sm text-muted-foreground">{t.noAccount}</p>
          <ButtonLink href={signUpHref} variant="outline" block className="rounded-full">
            {t.createAccount}
          </ButtonLink>
        </div>
      </>
    );
  }

  if (showSent) {
    return (
      <>
        <AuthHeading title={t.sentTitle} />
        <Alert tone="success">{link.success}</Alert>
        {chip}
        <ul className="flex flex-col gap-3 rounded-2xl border border-border bg-surface px-5 py-4 text-[0.9375rem] text-label">
          {t.sentSteps.map((line) => (
            <li key={line} className="flex items-start gap-2.5">
              <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
              {line}
            </li>
          ))}
        </ul>
        <form action={linkAction}>
          <input type="hidden" name="email" value={email} />
          <Button
            type="submit"
            variant="outline"
            disabled={linkPending || wait > 0}
            className="rounded-full"
          >
            {wait > 0 ? t.resendIn(wait) : t.resend}
          </Button>
        </form>
        {link.error && <Alert tone="error">{link.error}</Alert>}
        <button
          type="button"
          onClick={() => setShowSent(false)}
          className={`inline-flex min-h-touch items-center justify-center gap-2 self-center rounded-md px-3 text-sm font-semibold text-primary-strong ${focusRing}`}
        >
          <KeyRound aria-hidden="true" className="size-4" />
          {t.usePassword}
        </button>
      </>
    );
  }

  return (
    <>
      <AuthHeading title={t.methodTitle} intro={t.methodIntro} context={context} />
      {chip}
      <form
        data-step="method"
        action={passwordAction}
        className="flex flex-col gap-3.5 rounded-[1.25rem] border border-border bg-surface p-5"
        noValidate
      >
        {password.error && <Alert tone="error">{password.error}</Alert>}
        <input type="hidden" name="next" value={next} />
        {/* Adresse gardée dans le formulaire : les gestionnaires de mots de passe s'y fient. */}
        <input
          type="email"
          name="email"
          autoComplete="username"
          value={email}
          readOnly
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
        />
        <PasswordField
          label={fr.signIn.password}
          name="password"
          autoComplete="current-password"
          required
          autoFocus
          errors={password.fieldErrors?.password ?? password.fieldErrors?.email}
        />
        <Button type="submit" disabled={passwordPending} className="rounded-full">
          {fr.signIn.submit}
        </Button>
        <p className="text-center text-sm">
          <TextLink href="/mot-de-passe-oublie">{fr.signIn.forgotPassword}</TextLink>
        </p>
      </form>
      <p className="flex items-center gap-3 text-sm text-muted-foreground">
        <span aria-hidden="true" className="h-px flex-1 bg-border-strong" />
        {t.orLink}
        <span aria-hidden="true" className="h-px flex-1 bg-border-strong" />
      </p>
      <form action={linkAction} className="flex flex-col gap-2">
        {link.error && <Alert tone="error">{link.error}</Alert>}
        <input type="hidden" name="email" value={email} />
        <button
          type="submit"
          disabled={linkPending}
          className={`inline-flex min-h-13 items-center justify-center gap-2.5 rounded-full bg-primary-soft px-5 font-semibold text-primary-strong transition-colors hover:bg-primary-soft/70 disabled:opacity-60 ${focusRing}`}
        >
          {t.sendLink}
          <Mail aria-hidden="true" className="size-[1.125rem]" />
        </button>
        <p className="text-center text-[0.8125rem] text-muted-foreground">{t.sendLinkHint}</p>
      </form>
    </>
  );
}
