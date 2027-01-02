"use client";

import { REFUSAL_REASONS, type RefusalReason } from "@menao/core";
import { Info, Users } from "lucide-react";
import Link from "next/link";
import { useActionState, useCallback, useState } from "react";
import { Drawer } from "@/components/drawer";
import { useAdvice, useAdviceButton } from "@/components/pro/agent/request-advice";
import { AppointmentForm } from "@/components/pro/appointment-form";
import { ProposeSlotsForm } from "@/components/pro/propose-slots-form";
import { Alert, Button, FieldError, RadioGroup, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AppointmentAgenda } from "@/lib/artisan/agenda";
import { formatJobEuros, type JobRange } from "@/lib/artisan/job-range";
import { fixAppointment, proposeSlots } from "@/lib/artisan/chantier-actions";
import { refuseRequest } from "@/lib/artisan/request-actions";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { formatDayMonthShort, formatTime } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { useActionSuccess } from "@/lib/use-action-success";

const t = fr.pro.onboarding.requests;
const a = fr.pro.appointment;

/** Motifs de taille en tête (F-334), sans pénalité. */
const SIZE_REASONS: readonly RefusalReason[] = REFUSAL_REASONS.filter(
  (r) => r === "trop_petit" || r === "trop_gros",
);
const REASONS: readonly RefusalReason[] = [
  ...SIZE_REASONS,
  ...REFUSAL_REASONS.filter((r) => !SIZE_REASONS.includes(r)),
];

const BIG = "min-h-[3.25rem]";
const QUIET =
  "inline-flex min-h-touch items-center justify-center rounded-pill px-2 font-semibold whitespace-nowrap transition-colors focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

/**
 * Barre d'actions de l'opportunité (F-17) : « Proposer 3 créneaux » (accepter en un toucher,
 * ADR 0222), « Fixer un rendez-vous » ou « Refuser la demande ».
 */
export function OpportunityActions({
  requestId,
  clientFirstName,
  minDate,
  canRefuse,
  partnersAfterRefusal = false,
  agenda,
  proposedSlots = null,
  jobRange = null,
  layout = "stack",
}: {
  requestId: string;
  clientFirstName: string | null;
  minDate: string;
  canRefuse: boolean;
  /** Partenaires à recommander à sa place après le refus (ADR 0174). */
  partnersAfterRefusal?: boolean;
  /** F-44 : créneaux libres proposés et avertissements. */
  agenda?: AppointmentAgenda;
  /** Créneaux déjà proposés, en attente du choix du client (ADR 0222). */
  proposedSlots?: readonly string[] | null;
  /** Taille de chantiers de l'artisan, rappelée au refus « trop petit » ou « trop gros » (F-334). */
  jobRange?: JobRange | null;
  /**
   * `bar` (fiche d'une demande, F-454) : un seul bouton plein ; les deux autres en mots sous lui
   * sur téléphone, l'un sous l'autre dans la carte de droite sur ordinateur.
   */
  layout?: "stack" | "bar";
}) {
  const [panel, setPanel] = useState<"creneaux" | "rendez-vous" | "refus" | null>(null);
  const suggestions = agenda?.suggestions ?? [];
  const canPropose = suggestions.length >= 2;
  // Créneaux préparés par l'assistante (F-483) : le bouton plein les envoie.
  const advice = useAdvice();
  const adviceButton = useAdviceButton();
  const setPicking = advice?.setPicking;
  const close = useCallback(() => {
    setPanel(null);
    setPicking?.(false);
  }, [setPicking]);
  const [refused, refuse, refusing] = useActionState(
    reachAction(refuseRequest.bind(null, requestId)),
    initialFormState,
  );
  useActionSuccess(refused, close);
  const [reason, setReason] = useState("");

  return (
    <>
      {proposedSlots && proposedSlots.length > 0 && (
        <div className="rounded-input bg-primary-soft px-4 py-3 text-sm">
          <p className="font-medium text-primary-strong">{a.proposedTitle}</p>
          <p>
            {proposedSlots
              .map((iso) => a.suggestion(formatDayMonthShort(iso), formatTime(iso)))
              .join(" · ")}
          </p>
          <p className="text-xs text-muted-foreground">{a.proposedWaiting(clientFirstName)}</p>
        </div>
      )}
      {layout === "bar" ? (
        <div className="flex flex-col gap-1.5 lg:gap-2.5">
          {adviceButton && (
            <Button
              type="button"
              size="lg"
              disabled={!adviceButton.send}
              onClick={adviceButton.send}
              className={BIG}
            >
              {adviceButton.label}
            </Button>
          )}
          {!adviceButton && canPropose && (
            <Button type="button" size="lg" onClick={() => setPanel("creneaux")} className={BIG}>
              {proposedSlots ? a.proposeOther : a.propose(Math.min(3, suggestions.length))}
            </Button>
          )}
          {!adviceButton && !canPropose && (
            <Button type="button" size="lg" onClick={() => setPanel("rendez-vous")} className={BIG}>
              {t.fixAppointment}
            </Button>
          )}
          {(adviceButton || canPropose || canRefuse) && (
            <div className="flex items-center justify-center gap-6 lg:flex-col lg:gap-2.5">
              {(adviceButton || canPropose) && (
                <button
                  type="button"
                  onClick={() => setPanel("rendez-vous")}
                  className={`${QUIET} text-ink lg:min-h-[3.25rem] lg:w-full lg:border lg:border-border-strong lg:bg-surface lg:text-foreground lg:hover:bg-background`}
                >
                  {t.fixAppointment}
                </button>
              )}
              {canRefuse && (
                <button
                  type="button"
                  onClick={() => setPanel("refus")}
                  className={`${QUIET} text-muted-foreground hover:text-danger lg:w-full`}
                >
                  {t.refuseShort}
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <>
          {canPropose && (
            <Button
              type="button"
              size="lg"
              variant={proposedSlots ? "secondary" : "primary"}
              onClick={() => setPanel("creneaux")}
            >
              {proposedSlots ? a.proposeOther : a.propose(Math.min(3, suggestions.length))}
            </Button>
          )}
          <Button
            type="button"
            size={canPropose ? "md" : "lg"}
            variant={canPropose ? "secondary" : "primary"}
            onClick={() => setPanel("rendez-vous")}
          >
            {t.fixAppointment}
          </Button>
          {canRefuse && (
            <Button type="button" variant="danger-text" size="sm" onClick={() => setPanel("refus")}>
              {t.refuse}
            </Button>
          )}
        </>
      )}

      {canPropose && (
        <Drawer
          open={panel === "creneaux" || !!advice?.picking}
          onClose={close}
          title={a.proposeTitle(clientFirstName)}
          backLabel={a.backToForm}
        >
          <ProposeSlotsForm
            suggestions={suggestions}
            action={proposeSlots.bind(null, requestId)}
            onDone={close}
          />
        </Drawer>
      )}

      <Drawer
        open={panel === "rendez-vous"}
        onClose={close}
        title={a.fixTitle(clientFirstName)}
        backLabel={a.backToForm}
      >
        <AppointmentForm
          action={fixAppointment.bind(null, requestId)}
          submitLabel={a.fixSubmit}
          minDate={minDate}
          hint={a.fixHint}
          agenda={agenda}
        />
      </Drawer>

      {canRefuse && (
        <Drawer open={panel === "refus"} onClose={close} title={t.refuse} backLabel={a.backToForm}>
          <form action={refuse} className="flex flex-col gap-4" noValidate>
            {refused.error && <Alert tone="error">{refused.error}</Alert>}
            {partnersAfterRefusal && (
              <p className="flex gap-2.5 rounded-input bg-primary-softer px-3.5 py-3 text-sm text-label">
                <Users aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-primary-strong" />
                {fr.pro.partners.afterRefusal}
              </p>
            )}
            <p className="text-[0.84375rem] text-muted-foreground">{t.refusalNoPenalty}</p>
            <RadioGroup
              legend={t.refusalLegend}
              name="reason"
              value={reason}
              onChange={setReason}
              errors={refused.fieldErrors?.reason}
              options={REASONS.map((r) => ({ value: r, label: t.reasons[r] }))}
              renderSelected={(value) =>
                value === "autre" ? (
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="refusal-detail" className="text-sm font-medium">
                      {t.refusalDetail}
                    </label>
                    <textarea
                      id="refusal-detail"
                      name="detail"
                      defaultValue={refused.values?.detail}
                      rows={3}
                      maxLength={500}
                      aria-invalid={refused.fieldErrors?.detail ? true : undefined}
                      className={`${inputClasses} min-h-24 bg-surface py-3`}
                    />
                    {refused.fieldErrors?.detail && (
                      <FieldError>{refused.fieldErrors.detail[0]}</FieldError>
                    )}
                  </div>
                ) : null
              }
            />
            {jobRange && (reason === "trop_petit" || reason === "trop_gros") && (
              <p className="flex gap-2 rounded-input bg-warning-soft px-3 py-2.5 text-[0.84375rem] leading-[1.4]">
                <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
                <span>
                  {reason === "trop_petit"
                    ? t.rangeStartsAt(formatJobEuros(jobRange.minCents))
                    : jobRange.maxCents === null
                      ? t.rangeUnlimited
                      : t.rangeEndsAt(formatJobEuros(jobRange.maxCents))}{" "}
                  <Link
                    href={"/pro/entreprise/metiers" as AnyRoute}
                    className="font-bold text-primary-strong underline-offset-2 hover:underline"
                  >
                    {t.rangeEdit}
                  </Link>
                </span>
              </p>
            )}
            <Button type="submit" variant="danger" size="lg" disabled={refusing}>
              {t.confirmRefuse}
            </Button>
          </form>
        </Drawer>
      )}
    </>
  );
}
