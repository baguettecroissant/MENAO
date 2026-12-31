"use client";

import { PRESENTATION_MIN_LENGTH } from "@menao/core";
import { ArrowRight, Sparkles } from "lucide-react";
import type { Route } from "next";
import { useActionState, useState } from "react";
import { GuideBar } from "@/components/pro/guide-bar";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { savePresentation } from "@/lib/artisan/actions";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";

const t = fr.pro.onboarding.profile;

/**
 * Présentation de la fiche publique (100 caractères au moins), avec un compteur « 12 / 100 ». Sans
 * présentation enregistrée, le champ arrive rempli avec un brouillon construit avec ce que MENAO
 * sait déjà (ADR 0372) : l'artisan relit, corrige s'il veut et enregistre. « Proposer un texte »
 * le remet s'il a tout effacé.
 */
export function PresentationForm({
  presentation,
  draft,
  guide,
}: {
  presentation: string | null;
  /** Présentation proposée (presentationDraft). */
  draft: string;
  /** Parcours guidé (ADR 0373) : le bouton passe dans la barre du bas et mène à la suite. */
  guide?: { backHref: Route; nextNote: string };
}) {
  const [state, action, pending] = useActionState(reachAction(savePresentation), initialFormState);
  const [value, setValue] = useState(
    state.values?.presentation ?? (presentation?.trim() ? presentation : draft),
  );
  // Brouillon affiché et pas encore enregistré : on le dit, pour qu'il soit relu.
  const prefilled = !presentation?.trim() && draft.trim() !== "" && value === draft;
  const error = state.fieldErrors?.presentation?.[0];
  const length = value.trim().length;

  return (
    <form action={action} data-signup-demo="next" className="flex flex-col gap-2" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.success && <Alert tone="success">{state.success}</Alert>}
      <label htmlFor="presentation" className="text-lg font-medium">
        {t.presentation}
      </label>
      <p id="presentation-hint" className="text-sm text-muted-foreground">
        {t.presentationHint}
      </p>
      {prefilled && (
        <p className="flex items-start gap-2 rounded-input bg-primary-softer px-3 py-2.5 text-sm text-primary-strong">
          <Sparkles aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {t.presentationPrefilled}
        </p>
      )}
      <textarea
        id="presentation"
        name="presentation"
        rows={6}
        maxLength={2000}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        aria-invalid={error ? true : undefined}
        aria-describedby={["presentation-hint", "presentation-count", error && "presentation-error"]
          .filter(Boolean)
          .join(" ")}
        className="rounded-input border border-border bg-surface p-3 aria-invalid:border-danger focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      />
      <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-pill bg-border">
        <span
          className={`block h-full rounded-pill transition-[width] ${length >= PRESENTATION_MIN_LENGTH ? "bg-success" : "bg-primary"}`}
          style={{ width: `${Math.min(100, (length / PRESENTATION_MIN_LENGTH) * 100)}%` }}
        />
      </span>
      <p
        id="presentation-count"
        className={`text-sm ${length >= PRESENTATION_MIN_LENGTH ? "text-success" : "text-muted-foreground"}`}
      >
        {t.presentationCount(length, PRESENTATION_MIN_LENGTH)}
      </p>
      {length < PRESENTATION_MIN_LENGTH && (
        <button
          type="button"
          onClick={() => setValue(draft)}
          className="inline-flex min-h-touch items-center gap-2 self-start text-sm font-semibold text-primary-strong underline underline-offset-4"
        >
          <Sparkles aria-hidden="true" className="size-4" />
          {t.presentationDraft}
        </button>
      )}
      {error && (
        <p id="presentation-error" className="text-sm text-danger">
          {error}
        </p>
      )}
      {guide ? (
        <>
          <input type="hidden" name="suite" value="profil" />
          <GuideBar backHref={guide.backHref} note={guide.nextNote}>
            <Button type="submit" size="lg" disabled={pending}>
              {fr.pro.onboarding.guide.saveAndContinue}
              <ArrowRight aria-hidden="true" className="size-5" />
            </Button>
          </GuideBar>
        </>
      ) : (
        <Button type="submit" disabled={pending} className="sm:w-auto sm:self-start sm:px-6">
          {t.presentationSave}
        </Button>
      )}
    </form>
  );
}
