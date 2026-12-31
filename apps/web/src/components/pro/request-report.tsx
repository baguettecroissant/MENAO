"use client";

import { unreachableStatus } from "@menao/core";
import type { RequestDetail } from "@menao/validation";
import { Flag } from "lucide-react";
import { useActionState, useCallback, useState } from "react";
import { Drawer } from "@/components/drawer";
import { Alert, Button, RadioGroup, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { reportRequest } from "@/lib/artisan/chantier-actions";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { useActionSuccess } from "@/lib/use-action-success";

const t = fr.pro.requestReport;

/**
 * « Signaler cette demande » (lot 117, ADR 0501), discret en bas de chaque demande : client
 * injoignable (3 essais depuis MENAO sur 48 heures), faux particulier, doublon ou demande pas
 * sérieuse. L'équipe MENAO décide sous 48 heures ; retenue, la demande ne compte pas.
 */
export function RequestReport({
  request,
}: {
  request: Pick<RequestDetail, "id" | "status" | "signalement" | "essais">;
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(
    reachAction(reportRequest.bind(null, request.id)),
    initialFormState,
  );
  const close = useCallback(() => setOpen(false), []);
  useActionSuccess(state, close);

  if (request.signalement) {
    const s = request.signalement;
    return (
      <p className="inline-flex min-h-10 items-center gap-1.5 text-sm text-muted-foreground">
        <Flag aria-hidden="true" className="size-4" />
        {t.status[s.statut]}
        {s.statut === "confirme" && s.auto ? ` (${t.auto})` : null}
      </p>
    );
  }

  const unreachable = unreachableStatus(request.essais);
  const unreachableHint =
    request.status !== "acceptee"
      ? t.afterAccept
      : unreachable.clientReplied
        ? t.clientReplied
        : unreachable.attemptsLeft > 0
          ? t.attemptsLeft(unreachable.attemptsLeft)
          : t.hoursLeft(unreachable.hoursLeft);
  const unreachableReady = request.status === "acceptee" && unreachable.ready;
  const options = (["injoignable", "faux_particulier", "doublon", "pas_serieuse"] as const)
    .filter((reason) => reason !== "injoignable" || unreachableReady)
    .map((reason) => ({ value: reason, label: t.reasons[reason] }));

  return (
    <div>
      {state.success ? (
        <Alert tone="success">{state.success}</Alert>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex min-h-10 items-center gap-1.5 text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
        >
          <Flag aria-hidden="true" className="size-4" />
          {t.open}
        </button>
      )}
      <Drawer open={open} onClose={close} title={t.title} backLabel={fr.pro.appointment.backToForm}>
        <form action={formAction} className="flex flex-col gap-4" noValidate>
          <p className="text-sm text-muted-foreground">{t.intro}</p>
          {state.error && <Alert tone="error">{state.error}</Alert>}
          <RadioGroup
            legend={t.reason}
            name="reason"
            options={options}
            defaultValue={state.values?.reason}
            errors={state.fieldErrors?.reason}
          />
          {!unreachableReady && (
            <p className="text-xs text-muted-foreground">
              {t.unreachable}
              {unreachableHint}
            </p>
          )}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="request-report-detail" className="text-sm font-medium">
              {t.detail} <span className="font-normal text-muted-foreground">{t.detailNote}</span>
            </label>
            <textarea
              id="request-report-detail"
              name="detail"
              defaultValue={state.values?.detail}
              rows={3}
              maxLength={1000}
              className={`${inputClasses} min-h-24 py-3`}
            />
          </div>
          <Button type="submit" size="lg" disabled={pending}>
            {t.submit}
          </Button>
        </form>
      </Drawer>
    </div>
  );
}
