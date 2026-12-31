"use client";

import { ARTISAN_CANCEL_REASONS, START_CHECK_MINUTES } from "@menao/core";
import { Calendar, Camera, Clock, Lock } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { useActionState, useCallback, useState, type MouseEvent } from "react";
import { SlotWarnings } from "@/components/agenda/slot-warnings";
import { Drawer } from "@/components/drawer";
import { AppointmentForm } from "@/components/pro/appointment-form";
import { PhotoUpload } from "@/components/pro/chantier-journal-forms";
import { Alert, Button, FieldError, RadioGroup, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AppointmentAgenda } from "@/lib/artisan/agenda";
import {
  cancelChantier,
  cancelVisit,
  confirmChantierStart,
  declareChantierFinished,
  editChantierStart,
  rescheduleAppointment,
  saveAppointmentNotes,
  signalReservesLifted,
} from "@/lib/artisan/chantier-actions";
import { ficheKey } from "@/lib/artisan/fiche-queries";
import { initialFormState } from "@/lib/auth/form";
import { reachAction } from "@/lib/reach-server";
import { useActionSuccess } from "@/lib/use-action-success";

const t = fr.pro.appointment;
const tf = fr.pro.followUp;
// Champs date et heure : icône à gauche comme sur la maquette, sélecteur ouvert au clic.
const pickerInput = "bg-surface pl-10 [&::-webkit-calendar-picker-indicator]:hidden";

function openPicker(event: MouseEvent<HTMLInputElement>) {
  try {
    event.currentTarget.showPicker();
  } catch {
    // Sélecteur indisponible (navigateur ancien) : saisie au clavier.
  }
}

/** « Modifier » le rendez-vous : nouvelle date et heure d'arrivée. */
export function RescheduleButton({
  chantierId,
  minDate,
  date,
  time,
  agenda,
}: {
  chantierId: string;
  minDate: string;
  date: string;
  time: string;
  agenda?: AppointmentAgenda;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex min-h-10 items-center rounded-md font-semibold text-primary-strong hover:underline focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
      >
        {t.reschedule}
      </button>
      <Drawer open={open} onClose={close} title={t.rescheduleTitle} backLabel={t.backToForm}>
        <AppointmentForm
          action={rescheduleAppointment.bind(null, chantierId)}
          submitLabel={t.rescheduleSubmit}
          minDate={minDate}
          defaultDate={date}
          defaultTime={time}
          onSuccess={close}
          agenda={agenda}
        />
      </Drawer>
    </>
  );
}

/** « Mes notes » (F-18), dans leur ligne : l'artisan écrit tout de suite, seul à les voir. */
export function NotesForm({ chantierId, notes }: { chantierId: string; notes: string | null }) {
  const [state, formAction, pending] = useActionState(
    reachAction(saveAppointmentNotes.bind(null, chantierId)),
    initialFormState,
  );
  return (
    <form action={formAction} className="flex flex-col gap-3" noValidate>
      <label htmlFor="notes" className="sr-only">
        {t.notes}
      </label>
      <textarea
        id="notes"
        name="notes"
        rows={3}
        maxLength={5000}
        defaultValue={state.values?.notes ?? notes ?? ""}
        placeholder={t.notesHint}
        aria-invalid={state.fieldErrors?.notes ? true : undefined}
        className={`${inputClasses} field-sizing-content min-h-24 py-3`}
      />
      {state.fieldErrors?.notes && <FieldError>{state.fieldErrors.notes[0]}</FieldError>}
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {state.success && <Alert tone="success">{state.success}</Alert>}
      <Button
        type="submit"
        variant="outline"
        block={false}
        disabled={pending}
        className="sm:self-start"
      >
        {t.saveNotes}
      </Button>
    </form>
  );
}

/**
 * « Annuler la visite » (F-270, ADR 0466) : visite encore à venir alors que le devis est déjà
 * envoyé ; confirmation dans un tiroir, le client est prévenu.
 */
export function CancelVisitButton({ chantierId }: { chantierId: string }) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const [state, formAction, pending] = useActionState(
    reachAction(cancelVisit.bind(null, chantierId)),
    initialFormState,
  );
  useActionSuccess(state, close);
  return (
    <>
      <Button type="button" variant="danger-text" size="sm" onClick={() => setOpen(true)}>
        {t.cancelVisit}
      </Button>
      <Drawer open={open} onClose={close} title={t.cancelVisitTitle} backLabel={t.cancelVisitKeep}>
        <form action={formAction} className="flex flex-col gap-4" noValidate>
          <p className="text-[0.9375rem] leading-relaxed text-label">{t.cancelVisitText}</p>
          {state.error && <Alert tone="error">{state.error}</Alert>}
          <Button type="submit" variant="danger" size="lg" disabled={pending}>
            {t.cancelVisitConfirm}
          </Button>
        </form>
      </Drawer>
    </>
  );
}

/** « Annuler le chantier » (maquette, lien rouge) : confirmation dans un tiroir. */
export function CancelChantierButton({ chantierId }: { chantierId: string }) {
  const [open, setOpen] = useState(false);
  const [cause, setCause] = useState("");
  const close = useCallback(() => setOpen(false), []);
  const [state, formAction, pending] = useActionState(
    reachAction(cancelChantier.bind(null, chantierId)),
    initialFormState,
  );
  useActionSuccess(state, close);
  return (
    <>
      <Button type="button" variant="danger-text" size="sm" onClick={() => setOpen(true)}>
        {t.cancel}
      </Button>
      <Drawer open={open} onClose={close} title={t.cancelTitle} backLabel={t.backToForm}>
        <form action={formAction} className="flex flex-col gap-4" noValidate>
          <p className="rounded-input bg-danger-soft px-4 py-3 text-sm leading-relaxed font-semibold text-danger">
            {t.cancelIntro}
          </p>
          {state.error && <Alert tone="error">{state.error}</Alert>}
          {/* Motif (ADR 0145) : lu par l'équipe MENAO seulement, jamais par le client. */}
          <RadioGroup
            legend={t.cancelCauseLegend}
            name="cause"
            value={cause}
            onChange={setCause}
            errors={state.fieldErrors?.cause}
            options={ARTISAN_CANCEL_REASONS.map((r) => ({ value: r, label: t.cancelCauses[r] }))}
          />
          <p className="-mt-1 flex items-start gap-2 text-sm text-muted-foreground">
            <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {t.cancelCauseHint}
          </p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="cancel-reason" className="text-sm font-medium">
              {t.cancelReason}{" "}
              <span className="font-normal text-muted-foreground">{t.cancelReasonNote}</span>
            </label>
            <textarea
              id="cancel-reason"
              name="reason"
              defaultValue={state.values?.reason}
              rows={3}
              maxLength={500}
              className={`${inputClasses} min-h-24 py-3`}
            />
            {state.fieldErrors?.reason && <FieldError>{state.fieldErrors.reason[0]}</FieldError>}
          </div>
          <Button type="submit" variant="danger" size="lg" disabled={pending}>
            {t.cancelConfirm}
          </Button>
        </form>
      </Drawer>
    </>
  );
}

/**
 * F-22 « Confirmer la date de démarrage », dans le bloc bleu en tête de la fiche (F-454) : date et
 * heure côte à côte. L'action mène ensuite à la confirmation (?demarrage=confirme).
 */
export function ChantierStartPanel({
  chantierId,
  minDate,
  date,
  time,
  hint,
  agenda,
}: {
  chantierId: string;
  minDate: string;
  date?: string;
  time: string;
  hint?: string;
  /** F-44 : avertissements (absence, hors horaires, autre élément au même moment). */
  agenda?: AppointmentAgenda;
}) {
  const [state, formAction, pending] = useActionState(
    reachAction(confirmChantierStart.bind(null, chantierId)),
    initialFormState,
  );
  const [startDate, setStartDate] = useState(date ?? "");
  const [startTime, setStartTime] = useState(time);
  const dateError = state.fieldErrors?.date?.[0];
  const timeError = state.fieldErrors?.time?.[0];
  return (
    <form action={formAction} className="flex max-w-3xl flex-col gap-3" noValidate>
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {hint && <p className="text-sm text-label">{hint}</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <div className="relative">
          <label htmlFor="start-date" className="sr-only">
            {tf.startDate}
          </label>
          <Calendar
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            id="start-date"
            name="date"
            type="date"
            required
            min={minDate}
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            aria-invalid={dateError ? true : undefined}
            aria-describedby={dateError ? "start-date-error" : undefined}
            onClick={openPicker}
            className={`${inputClasses} ${pickerInput}`}
          />
        </div>
        <div className="relative">
          <label htmlFor="start-time" className="sr-only">
            {tf.startTime}
          </label>
          <Clock
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            id="start-time"
            name="time"
            type="time"
            required
            step={300}
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
            aria-invalid={timeError ? true : undefined}
            aria-describedby={timeError ? "start-time-error" : undefined}
            onClick={openPicker}
            className={`${inputClasses} ${pickerInput}`}
          />
        </div>
        <Button type="submit" disabled={pending} className="max-sm:col-span-2">
          {tf.confirm}
        </Button>
      </div>
      {dateError && <FieldError id="start-date-error">{dateError}</FieldError>}
      {timeError && <FieldError id="start-time-error">{timeError}</FieldError>}
      {agenda && (
        <SlotWarnings
          date={startDate}
          time={startTime}
          agenda={agenda}
          durationMinutes={START_CHECK_MINUTES}
        />
      )}
    </form>
  );
}

/** « Modifier » la date de démarrage, tant que les travaux n'ont pas commencé (client prévenu). */
export function EditChantierStartButton({
  chantierId,
  minDate,
  date,
  time,
  agenda,
}: {
  chantierId: string;
  minDate: string;
  date: string;
  time: string;
  agenda?: AppointmentAgenda;
}) {
  const [open, setOpen] = useState(false);
  const queryClient = useQueryClient();
  // Nouvelle date enregistrée : la fiche est relue aussitôt, sans recharger la page (F-268, P2-32).
  const saved = useCallback(() => {
    setOpen(false);
    void queryClient.invalidateQueries({ queryKey: ficheKey("chantier", chantierId) });
  }, [queryClient, chantierId]);
  const close = useCallback(() => setOpen(false), []);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="min-h-10 self-center rounded-md px-2 font-semibold text-primary-strong hover:underline focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
      >
        {tf.editTitle}
      </button>
      <Drawer open={open} onClose={close} title={tf.editTitle} backLabel={t.backToForm}>
        <AppointmentForm
          action={editChantierStart.bind(null, chantierId)}
          submitLabel={tf.editSubmit}
          minDate={minDate}
          defaultDate={date}
          defaultTime={time}
          dateLabel={tf.startDate}
          timeLabel={tf.startTime}
          onSuccess={saved}
          agenda={agenda}
          warningMinutes={START_CHECK_MINUTES}
        />
      </Drawer>
    </>
  );
}

/**
 * F-22 « Déclarer le chantier terminé » (maquette « Ce chantier est-il terminé ? ») : rappel
 * d'ajouter les photos finales, puis le client est invité à réceptionner les travaux.
 */
export function DeclareFinishedButton({
  chantierId,
  clientName,
}: {
  chantierId: string;
  clientName: string;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const [state, formAction, pending] = useActionState(
    reachAction(declareChantierFinished.bind(null, chantierId)),
    initialFormState,
  );
  useActionSuccess(state, close);
  return (
    <>
      <Button type="button" size="lg" onClick={() => setOpen(true)}>
        {tf.finish}
      </Button>
      <Drawer open={open} onClose={close} title={tf.finishTitle} backLabel={tf.finishClose}>
        <form action={formAction} className="flex flex-col gap-4" noValidate>
          <p className="text-[0.9375rem] leading-relaxed text-label">
            {tf.finishIntro(clientName)}
          </p>
          <div className="flex gap-3 rounded-input bg-warning-soft px-4 py-3 text-sm">
            <Camera aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-warning" />
            <p>
              <span className="font-bold text-warning">{tf.finishImportant}</span>{" "}
              <span className="text-label">{tf.finishReminder}</span>
            </p>
          </div>
          <PhotoUpload chantierId={chantierId} label={tf.addPhotos} variant="link" />
          <ol className="flex flex-col divide-y divide-border border-y border-border">
            {tf.finishNext(clientName).map((step, index) => (
              <li key={step} className="flex gap-3 py-2.5 text-sm text-label">
                <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-ink text-xs font-bold text-white">
                  {index + 1}
                </span>
                {step}
              </li>
            ))}
          </ol>
          {state.error && <Alert tone="error">{state.error}</Alert>}
          <Button type="submit" size="lg" disabled={pending}>
            {tf.finish}
          </Button>
        </form>
      </Drawer>
    </>
  );
}

/**
 * F-26 « Signaler la levée des réserves » : le client est invité à vérifier les reprises et à
 * confirmer la levée.
 */
export function SignalLiftButton({
  chantierId,
  clientName,
}: {
  chantierId: string;
  clientName: string;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  const [state, formAction, pending] = useActionState(
    reachAction(signalReservesLifted.bind(null, chantierId)),
    initialFormState,
  );
  useActionSuccess(state, close);
  const error = state.fieldErrors?.message?.[0];
  return (
    <>
      {state.success && <Alert tone="success">{state.success}</Alert>}
      <Button type="button" size="lg" onClick={() => setOpen(true)}>
        {tf.signalLift}
      </Button>
      <Drawer open={open} onClose={close} title={tf.liftTitle} backLabel={tf.finishClose}>
        <form action={formAction} className="flex flex-col gap-4" noValidate>
          <p className="text-[0.9375rem] leading-relaxed text-label">{tf.liftText(clientName)}</p>
          {state.error && <Alert tone="error">{state.error}</Alert>}
          <div className="flex flex-col gap-1.5">
            <label htmlFor="lift-message" className="text-sm font-medium">
              {tf.liftMessage}{" "}
              <span className="font-normal text-muted-foreground">{tf.liftMessageNote}</span>
            </label>
            <textarea
              id="lift-message"
              name="message"
              rows={3}
              maxLength={1000}
              defaultValue={state.values?.message}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "lift-message-error" : undefined}
              className={`${inputClasses} min-h-24 py-3`}
            />
            {error && <FieldError id="lift-message-error">{error}</FieldError>}
          </div>
          <Button type="submit" size="lg" disabled={pending}>
            {tf.liftSubmit}
          </Button>
        </form>
      </Drawer>
    </>
  );
}
