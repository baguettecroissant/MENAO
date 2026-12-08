"use client";

import { RECAP_HOURS, type EmailPreferences, type RecapPreferences } from "@menao/core";
import { useActionState, useEffect } from "react";
import { Alert, Button, Select } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import {
  markAllNotificationsRead,
  saveNotificationPreferences,
  saveRecapPreferences,
} from "@/lib/notifications/actions";

const t = fr.notificationCenter;

/** Centre affiché : les notifications sont marquées lues (elles restent signalées à l'écran). */
export function MarkAllRead() {
  useEffect(() => {
    void markAllNotificationsRead();
  }, []);
  return null;
}

/**
 * Préférences d'e-mail (F-41) : activité du chantier et rappels, désactivables ; actualités de
 * MENAO dans le même formulaire quand `marketingOptIn` est fourni (lot 107, un seul bouton).
 */
export function EmailPreferencesForm({
  initial,
  marketingOptIn,
}: {
  initial: EmailPreferences;
  marketingOptIn?: boolean;
}) {
  const [state, formAction, pending] = useActionState(
    saveNotificationPreferences,
    initialFormState,
  );
  return (
    <form action={formAction} className="flex flex-col gap-3">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.success && <Alert tone="success">{state.success}</Alert>}
      {(["activite", "rappels"] as const).map((key) => (
        <label key={key} className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            name={key}
            defaultChecked={initial[key]}
            className="mt-0.5 size-4 shrink-0 accent-primary in-[.app-nette]:size-[1.125rem] in-[.app-nette]:accent-foreground"
          />
          <span>{t[key]}</span>
        </label>
      ))}
      {marketingOptIn !== undefined && (
        <label className="flex items-start gap-3 text-sm">
          <input type="hidden" name="withMarketing" value="1" />
          <input
            type="checkbox"
            name="marketingOptIn"
            defaultChecked={marketingOptIn}
            className="mt-0.5 size-4 shrink-0 accent-primary in-[.app-nette]:size-[1.125rem] in-[.app-nette]:accent-foreground"
          />
          <span>{t.news}</span>
        </label>
      )}
      <Button type="submit" block={false} disabled={pending} className="self-start">
        {t.save}
      </Button>
    </form>
  );
}

/** Récapitulatifs du soir et du dimanche (F-234) : activés ou non, heure d'envoi. */
export function RecapPreferencesForm({ initial }: { initial: RecapPreferences }) {
  const [state, formAction, pending] = useActionState(saveRecapPreferences, initialFormState);
  return (
    <form action={formAction} className="flex flex-col gap-3">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.success && <Alert tone="success">{state.success}</Alert>}
      {(
        [
          ["soir", t.recapSoir],
          ["semaine", t.recapSemaine],
        ] as const
      ).map(([key, label]) => (
        <label key={key} className="flex items-start gap-3 text-sm">
          <input
            type="checkbox"
            name={key}
            defaultChecked={initial[key]}
            className="mt-0.5 size-4 shrink-0 accent-primary in-[.app-nette]:size-[1.125rem] in-[.app-nette]:accent-foreground"
          />
          <span>{label}</span>
        </label>
      ))}
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="font-semibold">{t.recapHeure}</span>
        <Select name="heure" defaultValue={String(initial.heure)}>
          {RECAP_HOURS.map((hour) => (
            <option key={hour} value={hour}>
              {t.recapHour(hour)}
            </option>
          ))}
        </Select>
      </label>
      <Button type="submit" block={false} disabled={pending} className="self-start">
        {t.recapSave}
      </Button>
    </form>
  );
}
