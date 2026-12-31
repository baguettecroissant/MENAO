import {
  CLIENT_VISIT_PREFIX,
  WORK_DAYS_MAX,
  addDays,
  checkDays,
  dayHours,
  minutesToTime,
  parisToday,
  parseQuickEntry,
  timeToMinutes,
  workDaysPlan,
  type AgendaMove,
} from "@menao/core";
import { AGENDA_COLORS } from "@menao/ui-tokens";
import { router, useLocalSearchParams } from "expo-router";
import { Check, HardHat, Lock, Sparkles, TriangleAlert, UserRound } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { DateTimeFields, TimeField } from "@/components/date-time-fields";
import { DictationButton } from "@/components/dictation-button";
import { FicheButton, FicheCard, FicheScreen } from "@/components/pro/fiche-kit";
import { withTeamPermission } from "@/components/team-gate";
import { requestAgendaDay } from "@/lib/agenda-jump";
import { fr } from "@/i18n/fr";
import { capitalize, dayName } from "@/components/pro/agenda/item-card";
import { formatTime } from "@/lib/format";
import { syncPhoneCalendar } from "@/lib/phone-calendar";
import {
  createVisit,
  planClientVisit,
  loadAgendaChoices,
  loadAgendaRange,
  loadAgendaTravel,
  moveAgendaItem,
  planWorkDays,
  savePersonalSlot,
} from "@/lib/pro-agenda";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, TextField, toast } from "@/ui";
import { theme } from "@/ui/theme";

const { colors, font } = theme;
const te = fr.proAgenda.board.editor;
const DURATIONS = [30, 60, 90, 120, 240, 480] as const;
type Kind = "visite" | "chantier" | "creneau";
/** Icône et couleur de chaque type, les couleurs de l'agenda. */
const TYPES = {
  visite: { icon: UserRound, color: AGENDA_COLORS.client },
  chantier: { icon: HardHat, color: AGENDA_COLORS.chantier },
  creneau: { icon: Lock, color: AGENDA_COLORS.perso },
} as const;
const TIME = /^\d{2}:\d{2}$/;
/** Jours déjà pris nommés un par un ; les suivants sont comptés. */
const NAMED_DAYS = 3;

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
/** La demande ou le chantier dont le libellé contient un mot du texte saisi. */
const guess = (choices: readonly { id: string; label: string }[], title: string) => {
  const words = fold(title)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4);
  return choices.find((c) => words.some((w) => fold(c.label).includes(w)))?.id ?? null;
};

/**
 * « Nouveau » et « Modifier » de l'agenda (F-202, maquette lot 89, planche 8) : saisie en langage
 * naturel (tapée ou dictée), type, jour, heures, durée ; visite rattachée à une demande, chantier
 * sur plusieurs jours, créneau perso avec lieu et répétition. Avertissements pendant la saisie.
 */
function AgendaEditorScreen() {
  const params = useLocalSearchParams<{
    mode?: string;
    type?: string;
    id?: string;
    chantierId?: string;
    date?: string;
    debut?: string;
    fin?: string;
    motif?: string;
    lieu?: string;
    repete?: string;
    prive?: string;
  }>();
  const editing = params.mode === "edit";
  // « Choisir les dates » d'un chantier : il est déjà connu, seuls les jours restent à choisir.
  const planning = !editing && params.type === "chantier" && Boolean(params.chantierId);
  const today = parisToday();
  // Série ouverte sur l'une de ses semaines, même passée : son jour reste celui-là (F-491).
  const series = editing && params.repete && params.date ? params.date : null;
  const opened = series ?? (params.date && params.date >= today ? params.date : today);
  const [kind, setKind] = useState<Kind>(
    params.type === "chantier" || params.type === "creneau" ? params.type : "visite",
  );
  const [quick, setQuick] = useState("");
  const [date, setDate] = useState(opened);
  const [until, setUntil] = useState(opened);
  const [start, setStart] = useState(
    params.debut && TIME.test(params.debut) ? params.debut : "08:00",
  );
  const [end, setEnd] = useState(params.fin && TIME.test(params.fin) ? params.fin : "09:00");
  // Tant que l'heure n'est pas choisie, le type propose la sienne : une heure, ou la journée.
  const [timed, setTimed] = useState(editing);
  const [requestId, setRequestId] = useState("");
  const [chantierId, setChantierId] = useState(params.chantierId ?? "");
  const [label, setLabel] = useState(params.motif ?? "");
  const [place, setPlace] = useState(params.lieu ?? "");
  const [repeat, setRepeat] = useState(Boolean(params.repete));
  const [repeatUntil, setRepeatUntil] = useState(params.repete || addDays(date, 28));
  // Patron avec une équipe (F-493) : gardé pour lui d'emblée, c'est à lui de le montrer.
  const [mine, setMine] = useState(editing ? params.prive === "oui" : true);
  const [travel] = useFocusData(useCallback(() => loadAgendaTravel(), []));
  const canHide = Boolean(travel?.team && travel.team.selfId === travel.team.patron.userId);
  const [notify, setNotify] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [choices] = useFocusData(useCallback(() => loadAgendaChoices(), []));
  const offMenao = Boolean(choices?.chantiers.find((c) => c.id === chantierId)?.offMenao);
  // Tous les jours choisis se lisent, un an au plus (limite de la base) ; deux semaines au moins.
  const spread = kind === "chantier" && !editing && until > date;
  const lastDay = spread ? (until > addDays(date, 365) ? addDays(date, 365) : until) : date;
  const readTo = lastDay > addDays(date, 14) ? lastDay : addDays(date, 14);
  const [agenda] = useFocusData(useCallback(() => loadAgendaRange(date, readTo), [date, readTo]));

  const minutes = Math.max(0, timeToMinutes(end) - timeToMinutes(start));
  const validTime = TIME.test(start) && TIME.test(end) && minutes >= 15;
  const hours = agenda?.hours ?? [];
  const known = Boolean(agenda && agenda.first <= date && agenda.last >= lastDay);
  // Du premier jour au dernier, jours travaillés, sans les fériés ni les congés (F-491).
  const plan = spread
    ? workDaysPlan({ from: date, to: lastDay, hours, absences: agenda?.absences ?? [] })
    : { days: [date], holidays: [], absent: [] };
  const workDays = plan.days;

  function pickKind(next: Kind) {
    setKind(next);
    if (timed || next === kind) return;
    const day = dayHours(hours, date);
    const from = next === "chantier" ? day.start : (params.debut ?? "08:00");
    setStart(from);
    setEnd(next === "chantier" ? day.end : (params.fin ?? minutesToTime(timeToMinutes(from) + 60)));
  }

  function chooseStart(time: string) {
    setTimed(true);
    setStart(time);
  }

  function chooseEnd(time: string) {
    setTimed(true);
    setEnd(time);
  }

  function pickDate(day: string) {
    setDate(day);
    if (until < day) setUntil(day);
  }

  function applyQuick(text: string) {
    setQuick(text);
    const q = parseQuickEntry(text, new Date());
    if (q.kind && !editing) pickKind(q.kind);
    if (q.date) {
      setDate(q.date);
      setUntil(q.endDate ?? q.date);
    } else if (q.endDate) setUntil(q.endDate);
    const s = q.start ?? start;
    if (q.start) setStart(q.start);
    if (q.durationMinutes)
      setEnd(minutesToTime(Math.min(timeToMinutes(s) + q.durationMinutes, 23 * 60 + 59)));
    const k = q.kind ?? kind;
    if (q.start && !q.durationMinutes) {
      // « Terrasse Leroy du 8 au 10 déc 8h » : la journée de travaux, à partir de 8 h.
      const from = timeToMinutes(q.start);
      const day = k === "chantier" ? timeToMinutes(dayHours(hours, q.date ?? date).end) - from : 0;
      setEnd(minutesToTime(Math.min(from + (day >= 60 ? day : 60), 23 * 60 + 59)));
    }
    if (k === "creneau") setLabel(q.title);
    if (k === "visite" && choices) setRequestId((id) => guess(choices.requests, q.title) ?? id);
    if (k === "chantier" && choices) setChantierId((id) => guess(choices.chantiers, q.title) ?? id);
  }

  const others = (agenda?.items ?? []).filter((i) => {
    if (!editing) return true;
    return !(
      i.id === params.id ||
      i.id === `chantier-${params.id}` ||
      i.seriesId === params.id ||
      i.id === `visite-${params.chantierId}`
    );
  });
  const warnings = (() => {
    if (!validTime || !agenda) return [];
    const found = checkDays({
      days: workDays,
      start,
      durationMinutes: minutes,
      hours,
      absences: agenda.absences,
      busy: others,
      workDay: kind === "chantier",
    });
    const texts = fr.proAppointment.warnings;
    const what = (busy: typeof others) =>
      busy.map((b) => [b.title, formatTime(b.start)].filter(Boolean).join(" · ")).join(", ");
    const more = found.conflicts.length - NAMED_DAYS;
    return [
      ...(found.absence ? [texts.absence] : []),
      ...(found.outside ? [texts.hors_horaires] : []),
      ...found.conflicts
        .slice(0, NAMED_DAYS)
        .map((c) =>
          workDays.length === 1
            ? texts.conflit(what(c.busy))
            : te.busyDay(capitalize(dayName(c.date)), what(c.busy)),
        ),
      ...(more > 0 ? [te.moreBusyDays(more)] : []),
    ];
  })();

  async function submit() {
    setError(null);
    if (!validTime) return setError(te.errors.time);
    if (kind === "visite" && !editing && !requestId) return setError(te.errors.request);
    if (kind === "chantier" && !editing && !chantierId) return setError(te.errors.chantier);
    if (kind === "chantier" && !editing && until < date) return setError(te.errors.until);
    if (workDays.length > WORK_DAYS_MAX) return setError(te.tooManyDays);
    setPending(true);
    let failed: string | null;
    if (editing && kind === "visite" && params.chantierId) {
      const move: AgendaMove = {
        kind: "visite",
        chantierId: params.chantierId,
        date,
        time: start,
        durationMinutes: minutes,
      };
      failed = await moveAgendaItem(move, false);
    } else if (editing && kind === "chantier" && params.id && params.chantierId) {
      failed = await moveAgendaItem(
        { kind: "chantier", id: params.id, chantierId: params.chantierId, date, start, end },
        notify && !offMenao,
      );
    } else if (kind === "visite") {
      failed = requestId.startsWith(CLIENT_VISIT_PREFIX)
        ? await planClientVisit({
            chantierId: requestId.slice(CLIENT_VISIT_PREFIX.length),
            date,
            time: start,
            durationMinutes: minutes,
          })
        : await createVisit({ requestId, date, time: start, durationMinutes: minutes });
    } else if (kind === "chantier") {
      failed = await planWorkDays({
        chantierId,
        days: workDays,
        start,
        end,
        notify: notify && !offMenao,
      });
    } else {
      failed = await savePersonalSlot({
        id: editing ? params.id : undefined,
        ...(series ? { occurrence: series } : {}),
        date,
        start,
        end,
        label,
        place,
        repeatUntil: repeat ? repeatUntil : null,
        prive: canHide ? mine : undefined,
      });
    }
    setPending(false);
    if (failed) return setError(failed);
    void syncPhoneCalendar({ force: true });
    toast.success(te.saved);
    requestAgendaDay(date);
    router.back();
  }

  const typePill = (k: Kind) => {
    const { icon: Icon, color } = TYPES[k];
    const on = kind === k;
    return (
      <Pressable
        key={k}
        role="button"
        aria-pressed={on}
        onPress={() => pickKind(k)}
        style={[styles.type, on ? { backgroundColor: color.bg, borderColor: color.dot } : null]}
      >
        <Icon size={20} color={on ? color.fg : colors.label} />
        <Text style={[styles.typeText, { color: on ? color.fg : colors.label }]}>
          {te.types[k]}
        </Text>
      </Pressable>
    );
  };

  const pick = (
    list: readonly { id: string; label: string; place: string | null }[],
    value: string,
    onPick: (id: string) => void,
  ) => (
    <View style={styles.choices}>
      {list.map((c) => {
        const on = c.id === value;
        return (
          <Pressable
            key={c.id}
            role="radio"
            aria-checked={on}
            onPress={() => onPick(c.id)}
            style={[styles.choice, on && styles.choiceOn]}
          >
            <Text numberOfLines={1} style={[styles.choiceText, on && styles.choiceTextOn]}>
              {c.label}
            </Text>
            {c.place ? (
              <Text numberOfLines={1} style={[styles.muted, on && styles.choiceTextOn]}>
                {c.place}
              </Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );

  return (
    <FicheScreen
      title={editing ? te.titleEdit : planning ? te.titlePlan : te.titleNew}
      keyboard
      footer={<FicheButton label={te.save} onPress={() => void submit()} loading={pending} tall />}
    >
      {planning ? (
        <FicheCard padding={4} gap={1}>
          <Text style={styles.planTitle}>
            {choices?.chantiers.find((c) => c.id === chantierId)?.label ?? " "}
          </Text>
          <Text style={styles.muted}>
            {choices?.chantiers.find((c) => c.id === chantierId)?.place ?? " "}
          </Text>
        </FicheCard>
      ) : null}
      {!editing && !planning ? (
        <View style={styles.quickWrap}>
          <View style={styles.quick}>
            <Sparkles size={18} color={colors.primary} />
            <TextInput
              value={quick}
              onChangeText={applyQuick}
              placeholder={te.quickPlaceholder}
              placeholderTextColor={colors["subtle-foreground"]}
              aria-label={te.quickHint}
              autoFocus
              style={styles.quickInput}
            />
          </View>
          <View style={styles.quickRow}>
            <Text style={styles.muted}>{te.quickHint}</Text>
            <DictationButton onText={(text) => applyQuick(text)} onError={setError} />
          </View>
        </View>
      ) : null}

      {!editing && !planning ? (
        <View style={styles.types}>
          {(["visite", "chantier", "creneau"] as const).map(typePill)}
        </View>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      <FicheCard padding={4} gap={3}>
        <DateTimeFields
          date={date}
          minDate={opened < today ? opened : today}
          dateLabel={te.date}
          onDate={pickDate}
        />
        <View style={styles.times}>
          <View style={styles.flex}>
            <TimeField label={te.start} time={start} onTime={chooseStart} compact />
          </View>
          <View style={styles.flex}>
            <TimeField label={te.end} time={end} onTime={chooseEnd} compact />
          </View>
        </View>
        <View style={styles.durations}>
          {DURATIONS.map((d) => {
            const on = minutes === d;
            return (
              <Pressable
                key={d}
                role="button"
                aria-pressed={on}
                onPress={() =>
                  chooseEnd(minutesToTime(Math.min(timeToMinutes(start) + d, 23 * 60 + 59)))
                }
                style={[styles.duration, on && styles.durationOn]}
              >
                <Text style={[styles.durationText, on && styles.durationTextOn]}>
                  {te.durations[d]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </FicheCard>

      {kind === "visite" && !editing ? (
        <FicheCard padding={4} gap={2}>
          <Text style={styles.heading}>{te.request}</Text>
          {choices && choices.requests.length === 0 ? (
            <Text style={styles.muted}>{te.requestNone}</Text>
          ) : (
            pick(choices?.requests ?? [], requestId, setRequestId)
          )}
        </FicheCard>
      ) : null}

      {kind === "chantier" && !editing ? (
        <FicheCard padding={4} gap={2}>
          {planning ? null : (
            <>
              <Text style={styles.heading}>{te.chantier}</Text>
              {choices && choices.chantiers.length === 0 ? (
                <Text style={styles.muted}>{te.chantierNone}</Text>
              ) : (
                pick(choices?.chantiers ?? [], chantierId, setChantierId)
              )}
            </>
          )}
          <DateTimeFields date={until} minDate={date} dateLabel={te.until} onDate={setUntil} />
          <Text style={styles.muted}>
            {[
              te.days(workDays.length),
              ...(plan.holidays.length + plan.absent.length > 0
                ? [te.leftOut(plan.holidays.length, plan.absent.length)]
                : []),
            ].join(" · ")}
          </Text>
        </FicheCard>
      ) : null}

      {kind === "creneau" ? (
        <FicheCard padding={4} gap={3}>
          <TextField
            label={te.label}
            value={label}
            onChangeText={setLabel}
            placeholder={te.labelPlaceholder}
            maxLength={80}
          />
          <TextField
            label={te.place}
            value={place}
            onChangeText={setPlace}
            placeholder={te.placePlaceholder}
            maxLength={120}
          />
          {canHide ? (
            <View style={styles.switchRow}>
              <Switch
                accessibilityLabel={te.mine}
                value={mine}
                onValueChange={setMine}
                trackColor={{ true: colors.success, false: colors["border-strong"] }}
              />
              <Text style={styles.switchText}>{te.mine}</Text>
            </View>
          ) : null}
          <View style={styles.switchRow}>
            <Switch
              accessibilityLabel={te.repeat}
              value={repeat}
              onValueChange={setRepeat}
              trackColor={{ true: colors.success, false: colors["border-strong"] }}
            />
            <Text style={styles.switchText}>{te.repeat}</Text>
          </View>
          {repeat ? (
            <DateTimeFields
              date={repeatUntil}
              minDate={date}
              dateLabel={te.repeatUntil}
              onDate={setRepeatUntil}
            />
          ) : null}
          {series && repeat ? <Text style={styles.muted}>{te.wholeSeries}</Text> : null}
        </FicheCard>
      ) : null}

      <View style={styles.checks}>
        {warnings.length === 0 && validTime && !known ? null : warnings.length === 0 &&
          validTime ? (
          <View style={styles.checkRow}>
            <Check size={16} color={colors.success} strokeWidth={2.6} />
            <Text style={[styles.checkText, { color: colors.success }]}>{te.free}</Text>
          </View>
        ) : (
          warnings.map((w) => (
            <View key={w} style={styles.checkRow}>
              <TriangleAlert size={16} color={colors.warning} />
              <Text style={[styles.checkText, { color: colors.warning }]}>{w}</Text>
            </View>
          ))
        )}
        {kind === "chantier" && offMenao ? (
          <Text style={styles.offMenao}>{te.clientOffMenao}</Text>
        ) : null}
        {kind === "chantier" && !offMenao ? (
          <View style={styles.switchRow}>
            <Switch
              accessibilityLabel={te.notifyChantier}
              value={notify}
              onValueChange={setNotify}
              trackColor={{ true: colors.success, false: colors["border-strong"] }}
            />
            <Text style={styles.switchText}>{te.notifyChantier}</Text>
          </View>
        ) : null}
      </View>
    </FicheScreen>
  );
}

const styles = StyleSheet.create({
  planTitle: { fontFamily: font.semibold, fontSize: 17, lineHeight: 23, color: colors.foreground },
  quickWrap: { gap: 6 },
  quick: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 52,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 2,
    borderColor: colors.primary,
  },
  quickInput: { flex: 1, fontFamily: font.regular, fontSize: 16, color: colors.foreground },
  quickRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  types: { flexDirection: "row", gap: 8 },
  type: {
    flex: 1,
    alignItems: "center",
    gap: 6,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "transparent",
    backgroundColor: colors.surface,
  },
  typeText: { fontFamily: font.semibold, fontSize: 12.5 },
  times: { flexDirection: "row", gap: 10 },
  flex: { flex: 1 },
  durations: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  duration: {
    height: 34,
    paddingHorizontal: 12,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: "center",
  },
  durationOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  durationText: { fontFamily: font.semibold, fontSize: 13, color: colors.foreground },
  durationTextOn: { color: colors.surface },
  heading: { fontFamily: font.bold, fontSize: 14, color: colors.foreground },
  muted: { fontFamily: font.regular, fontSize: 12.5, color: colors["muted-foreground"] },
  choices: { gap: 6 },
  choice: { padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, gap: 2 },
  choiceOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  choiceText: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  choiceTextOn: { color: colors.surface },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  switchText: { flex: 1, fontFamily: font.medium, fontSize: 14, color: colors.foreground },
  offMenao: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  checks: { gap: 10, padding: 14, borderRadius: 14, backgroundColor: colors.surface },
  checkRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  checkText: { flex: 1, fontFamily: font.semibold, fontSize: 13.5 },
});

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("agenda", AgendaEditorScreen);
