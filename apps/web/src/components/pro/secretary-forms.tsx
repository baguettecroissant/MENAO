"use client";

import { Play } from "lucide-react";
import { useActionState } from "react";
import { VoiceCall } from "@/components/assistant/voice-call";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { prepareSecretaryCall, setSecretaryPaused } from "@/lib/artisan/secretary-actions";

const t = fr.pro.onboarding.plans.secretary;

/**
 * Appel d'essai de la secrétaire. `compact` : bouton plein « L'essayer » de la carte de la
 * secrétaire (refonte « Nette », ADR 0249), au lieu du bouton avec sa précision.
 */
export function SecretaryTestCall({
  compact = false,
  soft,
}: {
  compact?: boolean;
  /** Bouton blanc avec ce texte (lot 103 : carte « Entendre Manon »). */
  soft?: string;
}) {
  return (
    <VoiceCall
      assistant="secretary"
      session={prepareSecretaryCall}
      labels={{ start: t.testStart, hint: t.testHint, live: t.live, speaking: t.speaking }}
      trigger={
        soft
          ? (start) => (
              <button
                type="button"
                onClick={start}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-pill border border-border-strong bg-surface px-4 text-sm font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
              >
                <Play aria-hidden="true" className="size-4" />
                {soft}
              </button>
            )
          : compact
            ? (start) => (
                <button
                  type="button"
                  onClick={start}
                  className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-pill bg-foreground px-4 text-sm font-semibold text-surface hover:opacity-90 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                >
                  <Play aria-hidden="true" className="size-4" />
                  {t.testTitle}
                </button>
              )
            : undefined
      }
    />
  );
}

/**
 * Interrupteur « En service » / « En pause » de l'en-tête (F-275, ADR 0471 ; V2, F-280) : vert en
 * service, gris en pause.
 */
export function SecretaryPauseButton({ paused, name }: { paused: boolean; name: string }) {
  const [state, action, pending] = useActionState(setSecretaryPaused, initialFormState);
  const tl = fr.pro.secretaryPage.line;
  return (
    <form action={action} className="flex flex-col items-start gap-1">
      <input type="hidden" name="paused" value={paused ? "non" : "oui"} />
      <button
        type="submit"
        role="switch"
        aria-checked={!paused}
        aria-label={tl.switchLabel(name)}
        disabled={pending}
        className="inline-flex min-h-11 items-center gap-2.5 rounded-pill border border-border bg-surface py-0 pr-4 pl-2.5 text-sm font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-60"
      >
        <span
          aria-hidden="true"
          className={`flex h-[1.375rem] w-9 items-center rounded-full p-0.5 transition-colors ${
            paused ? "justify-start bg-border-strong" : "justify-end bg-[#22c55e]"
          }`}
        >
          <span className="size-[1.125rem] rounded-full bg-white shadow-sm" />
        </span>
        <span aria-hidden="true">{paused ? tl.switchOff : tl.switchOn}</span>
      </button>
      {state.error && (
        <p role="alert" className="text-xs text-danger">
          {state.error}
        </p>
      )}
    </form>
  );
}
