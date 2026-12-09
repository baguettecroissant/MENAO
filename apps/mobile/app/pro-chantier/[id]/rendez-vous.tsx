import { appointmentInputError, parisToday } from "@menao/core";
import { appointmentSchema, messages } from "@menao/validation";
import { router, useLocalSearchParams } from "expo-router";
import { useCallback, useState } from "react";
import { z } from "zod";
import { DateTimeFields } from "@/components/date-time-fields";
import { ActionScreen, ActionSubmit } from "@/components/pro/action-kit";
import { FicheCard } from "@/components/pro/fiche-kit";
import { SlotSuggestions, SlotWarnings } from "@/components/pro/slot-helpers";
import { requestAgendaDay } from "@/lib/agenda-jump";
import { fr } from "@/i18n/fr";
import { parisDateTime } from "@/lib/format";
import { loadAppointmentAgenda } from "@/lib/pro-agenda";
import { rescheduleAppointment } from "@/lib/pro-chantiers";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice } from "@/ui";
import { withTeamPermission } from "@/components/team-gate";

const t = fr.proAppointment;
/** Date et heure de Paris du rendez-vous actuel, pour pré-remplir les champs. */
function parisValues(iso: string | undefined): { date: string | null; time: string } {
  return iso ? parisDateTime(iso) : { date: null, time: "09:00" };
}

/**
 * F-18 « Modifier le rendez-vous », comme sur le site : nouvelle date et heure d'arrivée, avec les
 * créneaux libres et les avertissements de l'agenda (F-44), hors de ce rendez-vous. Écran d'action
 * « Nette » (lot 10).
 */
function RescheduleScreen() {
  const { id, starts } = useLocalSearchParams<{ id: string; starts?: string }>();
  const initial = parisValues(starts);
  const [date, setDate] = useState<string | null>(initial.date);
  const [time, setTime] = useState<string | null>(initial.time);
  const [error, setError] = useState<string | undefined>(undefined);
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [agenda] = useFocusData(
    useCallback(() => loadAppointmentAgenda({ excludeChantierId: id }), [id]),
  );

  async function submit() {
    const parsed = appointmentSchema.safeParse({ date: date ?? "", time: time ?? "" });
    if (!parsed.success) {
      const fields = z.flattenError(parsed.error).fieldErrors;
      setError(fields.date?.[0] ?? fields.time?.[0]);
      return;
    }
    const issue = appointmentInputError(parsed.data.date, parsed.data.time, new Date());
    if (issue) {
      setError(issue === "invalide" ? messages.appointmentDate : t.errors[issue]);
      return;
    }
    setError(undefined);
    setFailure(null);
    setPending(true);
    const failed = await rescheduleAppointment(id, parsed.data.date, parsed.data.time);
    setPending(false);
    if (failed) return setFailure(failed);
    requestAgendaDay(parsed.data.date);
    router.back();
  }

  return (
    <ActionScreen
      bar={t.bar}
      title={t.rescheduleTitle}
      footer={<ActionSubmit label={t.rescheduleSubmit} onPress={submit} loading={pending} />}
    >
      {agenda && agenda.suggestions.length > 0 ? (
        <FicheCard padding={4}>
          <SlotSuggestions
            suggestions={agenda.suggestions}
            date={date}
            time={time}
            onPick={(day, hour) => {
              setDate(day);
              setTime(hour);
              setError(undefined);
            }}
          />
        </FicheCard>
      ) : null}
      <FicheCard padding={4}>
        <DateTimeFields
          date={date}
          time={time}
          minDate={parisToday()}
          onDate={(value) => {
            setDate(value);
            setError(undefined);
          }}
          onTime={(value) => {
            setTime(value);
            setError(undefined);
          }}
          error={error}
        />
        {agenda ? <SlotWarnings date={date} time={time} agenda={agenda} /> : null}
      </FicheCard>
      {failure ? <Notice tone="error">{failure}</Notice> : null}
    </ActionScreen>
  );
}

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("chantierDecisions", RescheduleScreen);
