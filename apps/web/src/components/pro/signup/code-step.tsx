"use client";

import type { SignupOffer } from "@menao/core";
import { ArrowRight } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  resendArtisanEmailCode,
  verifyArtisanEmailCode,
  type ArtisanSignupState,
} from "@/lib/auth/artisan-signup-actions";
import { reachServer } from "@/lib/reach-server";
import { LinkButton, StepFooter, StepTitle } from "./signup-ui";

const t = fr.pro.signUp.code;

/** Étape « code » : le code à 6 chiffres reçu par e-mail confirme l'adresse sans quitter la page. */
export function CodeStep({
  email,
  password,
  offer = null,
  onChangeEmail,
}: {
  email: string;
  /** Mot de passe tapé à l'étape « compte » (ADR 0529). */
  password: string;
  /** Logiciel seul (F-515) : l'espace s'ouvre dans la foulée. */
  offer?: SignupOffer | null;
  onChangeEmail: () => void;
}) {
  const [code, setCode] = useState("");
  const [state, setState] = useState<ArtisanSignupState & { resent?: boolean }>({});
  const [pending, startTransition] = useTransition();

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    startTransition(async () => {
      // En cas de succès, l'action ouvre la session et redirige vers « Votre profil est créé » :
      // elle ne renvoie alors rien.
      const result = (await reachServer(
        verifyArtisanEmailCode({ email, code, password, offer }),
      )) as ArtisanSignupState | undefined;
      if (result) setState(result);
    });
  }

  function resend() {
    startTransition(async () => {
      const result = await reachServer(resendArtisanEmailCode(email, offer));
      setState(result.error ? result : { resent: true });
    });
  }

  return (
    <>
      <StepTitle title={t.title} lead={t.lead(email)} />
      <form id="artisan-code" onSubmit={submit} className="flex flex-col gap-3" noValidate>
        <label htmlFor="artisan-code-input" className="text-sm font-medium">
          {t.label}
        </label>
        <div className="su-code relative" data-error={state.error ? "" : undefined}>
          <span aria-hidden="true" className="su-cells">
            {Array.from({ length: 6 }, (_, i) => (
              <span key={i} data-next={i === code.length ? "" : undefined} />
            ))}
          </span>
          <input
            id="artisan-code-input"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="000000"
            aria-invalid={state.error ? true : undefined}
            className="relative placeholder:text-subtle-foreground/60"
          />
        </div>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {state.resent && <Alert tone="success">{t.resent}</Alert>}
        <p className="text-sm text-muted-foreground">
          {t.linkToo} {t.spam}
        </p>
      </form>
      <div className="flex flex-wrap gap-x-6">
        <LinkButton onClick={resend}>{t.resend}</LinkButton>
        <LinkButton onClick={onChangeEmail}>{t.changeEmail}</LinkButton>
      </div>
      <StepFooter>
        <Button size="lg" type="submit" form="artisan-code" disabled={pending || code.length !== 6}>
          {t.submit}
          <ArrowRight aria-hidden="true" className="size-5" />
        </Button>
      </StepFooter>
    </>
  );
}
