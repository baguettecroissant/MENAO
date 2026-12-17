"use client";

import { useActionState } from "react";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { sendProjectSelection } from "@/lib/admin/ticket-actions";
import { initialFormState } from "@/lib/auth/form";

const t = fr.admin.tickets.selection;

/**
 * Nouvelle sélection (lot 117, ADR 0501) : jusqu'à 3 artisans du classement habituel, cochés par
 * défaut ; le particulier la reçoit et choisit.
 */
export function ProjectSelection({
  projectId,
  artisans,
}: {
  projectId: string;
  artisans: {
    artisan_id: string;
    display_name: string;
    distance_km: number;
    available_now: boolean;
  }[];
}) {
  const [state, formAction, pending] = useActionState(sendProjectSelection, initialFormState);
  if (state.success) return <Alert tone="success">{state.success}</Alert>;
  if (!artisans.length) return <p className="text-sm text-muted-foreground">{t.none}</p>;
  return (
    <form action={formAction} noValidate className="flex flex-col gap-3">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <input type="hidden" name="projectId" value={projectId} />
      <ul className="flex flex-col gap-2">
        {artisans.map((a) => (
          <li key={a.artisan_id}>
            <label className="flex min-h-touch items-center gap-3 rounded-input border border-border px-3 text-sm">
              <input
                type="checkbox"
                name="artisanId"
                value={a.artisan_id}
                defaultChecked
                className="size-4 accent-primary"
              />
              <span className="font-medium">{a.display_name}</span>
              <span className="text-muted-foreground">
                {[t.distance(a.distance_km), a.available_now ? t.availableNow : null]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </label>
          </li>
        ))}
      </ul>
      <Button type="submit" block={false} disabled={pending}>
        {t.submit}
      </Button>
    </form>
  );
}
