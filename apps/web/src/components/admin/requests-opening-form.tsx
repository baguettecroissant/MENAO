"use client";

import { useActionState } from "react";
import { Alert, Button, Field } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { saveRequestsOpening } from "@/lib/admin/requests-opening-actions";
import { initialFormState } from "@/lib/auth/form";

const t = fr.admin.requestsOpening;

/** Ouverture des demandes (lot 117, ADR 0501) : date et code SMS, réglés par un admin. */
export function RequestsOpeningForm({ day, sms }: { day: string | null; sms: boolean }) {
  const [state, action, pending] = useActionState(saveRequestsOpening, initialFormState);
  const smsOn = state.values ? state.values.sms === "on" : sms;
  return (
    <form action={action} noValidate className="flex flex-col gap-3 border-t border-border pt-4">
      <p className="font-medium">{t.title}</p>
      <p className="text-sm text-muted-foreground">{t.lead}</p>
      <div className="w-48">
        <Field
          label={t.date}
          name="day"
          type="date"
          defaultValue={state.values?.day ?? day ?? ""}
          errors={state.fieldErrors?.day}
        />
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="sms"
          defaultChecked={smsOn}
          className="mt-0.5 size-4 accent-primary"
        />
        <span className="flex flex-col">
          <span className="font-medium">{t.sms}</span>
          <span className="text-muted-foreground">{t.smsHint}</span>
        </span>
      </label>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" block={false} disabled={pending}>
          {t.save}
        </Button>
        {state.error && <Alert tone="error">{state.error}</Alert>}
        {state.success && <Alert tone="success">{state.success}</Alert>}
      </div>
    </form>
  );
}
