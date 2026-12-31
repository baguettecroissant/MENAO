"use client";

import { useActionState } from "react";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { setPlanOption } from "@/lib/admin/actions";
import { initialFormState } from "@/lib/auth/form";
import { formatDay } from "@/lib/format";

const t = fr.admin.detail.planOption;

/**
 * Option « plans de l'architecte » d'une entreprise en Premium (F-492, ADR 0653) : son état pour
 * toute l'équipe, le geste pour la direction seule (vérifié et journalisé par la base).
 */
export function PlanOption({
  artisanId,
  option,
  canChange,
}: {
  artisanId: string;
  option: { perMonth: number; since: string | null };
  canChange: boolean;
}) {
  const [state, action, pending] = useActionState(setPlanOption, initialFormState);
  const on = option.since !== null;
  return (
    <form
      action={action}
      className="mt-4 flex flex-col items-start gap-3 border-t border-border pt-4"
    >
      <input type="hidden" name="artisanId" value={artisanId} />
      <input type="hidden" name="active" value={on ? "non" : "oui"} />
      <div>
        <p className="font-medium">{t.label}</p>
        <p className="text-label">
          {option.since ? t.on(option.perMonth, formatDay(option.since)) : t.off(option.perMonth)}
        </p>
      </div>
      {state.success && <Alert tone="success">{state.success}</Alert>}
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {canChange && (
        <Button
          type="submit"
          variant={on ? "outline" : "primary"}
          size="sm"
          block={false}
          disabled={pending}
        >
          {on ? t.disable : t.enable}
        </Button>
      )}
    </form>
  );
}
