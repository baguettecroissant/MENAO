"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { addCommercialZoneCode } from "@/lib/admin/commercial-actions";

const t = fr.commercialTeam.map;

/** « Confier à » : ajoute le code postal d'une commune au secteur d'un conseiller (ADR 0399). */
export function AssignZoneForm({
  code,
  commune,
  commercials,
}: {
  code: string;
  commune: string;
  commercials: { id: string; nom: string }[];
}) {
  const [state, action, pending] = useActionState(addCommercialZoneCode, initialFormState);
  if (state.success) return <span className="text-xs text-success">{state.success}</span>;
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="code" value={code} />
      <label className="sr-only" htmlFor={`assign-${code}`}>
        {t.assign} — {commune}
      </label>
      <select
        id={`assign-${code}`}
        name="commercial"
        defaultValue=""
        required
        className="h-8 max-w-[9rem] rounded-input border border-border-strong bg-surface px-2 text-xs"
      >
        <option value="" disabled>
          {t.choose}
        </option>
        {commercials.map((c) => (
          <option key={c.id} value={c.id}>
            {c.nom}
          </option>
        ))}
      </select>
      <Button type="submit" variant="secondary" size="sm" block={false} disabled={pending}>
        {t.assignButton}
      </Button>
      {state.error && <span className="text-xs text-danger">{state.error}</span>}
    </form>
  );
}
