"use client";

import { Users } from "lucide-react";
import { useActionState, useCallback, useState } from "react";
import { Drawer } from "@/components/drawer";
import { Alert, Button, SelectField, buttonClasses, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { reportExpertise } from "@/lib/artisan/chantier-actions";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { useActionSuccess } from "@/lib/use-action-success";
import { FoldRow } from "./fold";

const t = fr.pro.expertise;

/**
 * « Il faut un autre métier ? » (maquettes F-17, F-18) : signalement à l'équipe MENAO.
 * `row` : une ligne parmi les autres, dans les fiches (F-454, ADR 0616).
 */
export function ExpertiseButton({
  requestId,
  trades,
  variant = "banner",
}: {
  requestId: string;
  trades: readonly { code: string; label: string }[];
  variant?: "banner" | "row";
}) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(
    reachAction(reportExpertise.bind(null, requestId)),
    initialFormState,
  );
  const close = useCallback(() => setOpen(false), []);
  useActionSuccess(state, close);

  const trigger = state.success ? (
    <Alert tone="success">{state.success}</Alert>
  ) : variant === "row" ? (
    <FoldRow
      icon={Users}
      title={fr.pro.sheet.expertiseTitle}
      detail={fr.pro.sheet.expertiseShort}
      onClick={() => setOpen(true)}
    />
  ) : (
    <button
      type="button"
      onClick={() => setOpen(true)}
      className={`${buttonClasses({ variant: "outline", size: "sm" })} min-h-10`}
    >
      {t.open}
    </button>
  );

  return (
    <div className={variant === "row" ? "" : "border-b border-border bg-surface"}>
      {variant === "row" ? (
        trigger
      ) : (
        <div className="mx-auto max-w-3xl px-4 py-3 sm:px-6">{trigger}</div>
      )}
      <Drawer open={open} onClose={close} title={t.title} backLabel={fr.pro.appointment.backToForm}>
        <form action={formAction} className="flex flex-col gap-4" noValidate>
          <p className="text-sm text-muted-foreground">{t.intro}</p>
          {state.error && <Alert tone="error">{state.error}</Alert>}
          <SelectField
            label={t.trade}
            name="trade"
            defaultValue={state.values?.trade ?? ""}
            required
            errors={state.fieldErrors?.trade}
          >
            <option value="" disabled>
              {t.choose}
            </option>
            {trades.map((trade) => (
              <option key={trade.code} value={trade.code}>
                {trade.label}
              </option>
            ))}
          </SelectField>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="expertise-message" className="text-sm font-medium">
              {t.message} <span className="font-normal text-muted-foreground">{t.messageNote}</span>
            </label>
            <textarea
              id="expertise-message"
              name="message"
              defaultValue={state.values?.message}
              rows={3}
              maxLength={2000}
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
