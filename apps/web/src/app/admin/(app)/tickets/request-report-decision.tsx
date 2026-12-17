"use client";

import { useActionState } from "react";
import { Alert, Button, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { decideRequestReport } from "@/lib/admin/ticket-actions";
import { initialFormState } from "@/lib/auth/form";

const t = fr.admin.tickets.requestReport;

/** Signalement d'une demande (lot 117, ADR 0501) : le retenir ou non, note facultative. */
export function RequestReportDecision({ reportId }: { reportId: string }) {
  const [state, formAction, pending] = useActionState(decideRequestReport, initialFormState);
  if (state.success) return <Alert tone="success">{state.success}</Alert>;
  return (
    <form action={formAction} noValidate className="flex flex-col gap-3">
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <input type="hidden" name="reportId" value={reportId} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor="request-report-note" className="text-sm font-medium">
          {t.noteLabel}
        </label>
        <textarea
          id="request-report-note"
          name="note"
          rows={2}
          maxLength={500}
          defaultValue={state.values?.note}
          className={`${inputClasses} min-h-16 py-2`}
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="decision" value="confirm" block={false} disabled={pending}>
          {t.confirm}
        </Button>
        <Button
          type="submit"
          name="decision"
          value="refuse"
          variant="outline"
          block={false}
          disabled={pending}
        >
          {t.refuse}
        </Button>
      </div>
    </form>
  );
}
