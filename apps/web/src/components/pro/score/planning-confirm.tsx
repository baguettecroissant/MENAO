"use client";

import { Check } from "lucide-react";
import { useActionState } from "react";
import { Alert, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { confirmPlanning } from "@/lib/artisan/score-actions";

const t = fr.pro.score;

/** Bouton « Mon planning est à jour » (confirmation sans modification). */
export function PlanningConfirm() {
  const [state, action, pending] = useActionState(reachAction(confirmPlanning), initialFormState);
  return (
    <form action={action} className="flex flex-col gap-2">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.success && <Alert tone="success">{state.success}</Alert>}
      <button
        type="submit"
        disabled={pending}
        className={`flex min-h-touch w-full items-center justify-center gap-2.5 rounded-pill bg-primary-soft px-5 font-semibold text-ink transition-colors hover:bg-primary-soft/70 disabled:opacity-60 ${focusRing}`}
      >
        <Check aria-hidden="true" className="size-5" />
        {t.confirm}
      </button>
    </form>
  );
}
