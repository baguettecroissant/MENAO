"use client";

import { useActionState } from "react";
import { Alert, Button, Card, CardTitle, Field } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { saveHelpSettings } from "@/lib/admin/help-actions";
import { initialFormState } from "@/lib/auth/form";

const t = fr.admin.calls.settings;

/** Aide à l'inscription (F-338, ADR 0521) : lien de la visio, jours avant « bloqué ». */
export function HelpSettingsForm({
  meetUrl,
  stalledDays,
}: {
  meetUrl: string | null;
  stalledDays: number;
}) {
  const [state, action, pending] = useActionState(saveHelpSettings, initialFormState);
  return (
    <Card id="aide" className="flex scroll-mt-24 flex-col gap-4">
      <CardTitle title={t.title} description={t.lead} />
      <form action={action} noValidate className="flex flex-col gap-4">
        <div className="flex max-w-lg flex-col gap-1.5">
          <Field
            label={t.meet}
            name="meet_url"
            type="url"
            placeholder="https://meet.google.com/abc-defg-hij"
            defaultValue={state.values?.meet_url ?? meetUrl ?? ""}
            errors={state.fieldErrors?.meet_url}
          />
          <p className="text-sm text-muted-foreground">{t.meetHint}</p>
        </div>
        <div className="max-w-lg">
          <Field
            label={t.stalled}
            name="stalled_days"
            type="number"
            min={1}
            max={30}
            defaultValue={state.values?.stalled_days ?? String(stalledDays)}
            errors={state.fieldErrors?.stalled_days}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" size="sm" block={false} disabled={pending}>
            {t.save}
          </Button>
          {state.error && <Alert tone="error">{state.error}</Alert>}
          {state.success && <Alert tone="success">{state.success}</Alert>}
        </div>
      </form>
    </Card>
  );
}
