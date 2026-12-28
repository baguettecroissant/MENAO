import {
  CLIENT_VISIT_PREFIX,
  addDays,
  daysBetween,
  minutesToTime,
  parisLocalToDate,
  parisToday,
  parseQuickEntry,
  rangesOn,
  slotConflicts,
  slotWarnings,
  timeToMinutes,
  weekdayOf,
  type AgendaMove,
} from "@menao/core";
import { router, useLocalSearchParams } from "expo-router";
import { Check, Sparkles, TriangleAlert } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Pressable, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { DateTimeFields, TimeField } from "@/components/date-time-fields";
import { DictationButton } from "@/components/dictation-button";
import { FicheButton, FicheCard, FicheScreen } from "@/components/pro/fiche-kit";
import { LOOKS } from "@/components/pro/agenda/look";
import { withTeamPermission } from "@/components/team-gate";
import { requestAgendaDay } from "@/lib/agenda-jump";
import { fr } from "@/i18n/fr";
import { formatTime } from "@/lib/format";
import { syncPhoneCalendar } from "@/lib/phone-calendar";
import {
  createVisit,
  planClientVisit,
  loadAgendaChoices,
  loadAgendaRange,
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
const TIME = /^\d{2}:\d{2}$/;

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
  }>();
  const editing = params.mode === "edit";
  const today = parisToday();
  const [kind, setKind] = useState<Kind>(
    params.type === "chantier" || params.type === "creneau" ? params.type : "visite",
  );
  const [quick, setQuick] = useState("");
  const [date, setDate] = useState(params.date && params.date >= today ? params.date : today);
  const [until, setUntil] = useState(params.date && params.date >= today ? params.date : today);
  const [start, setStart] = useState(
    params.debut && TIME.test(params.debut) ? params.debut : "08:00",
  );
  const [end, setEnd] = useState(params.fin && TIME.test(params.fin) ? params.fin : "09:00");
  const [requestId, setRequestId] = useState("");
  const [chantierId, setChantierId] = useState(params.chantierId ?? "");
  const [label, setLabel] = useState(params.motif ?? "");
  const [place, setPlace] = useState(params.lieu ?? "");
  const [repeat, setRepeat] = useState(Boolean(params.repete));
  const [repeatUntil, setRepeatUntil] = useState(params.repete || addDays(date, 28));
  const [notify, setNotify] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [choices] = useFocusData(useCallback(() => loadAgendaChoices(), []));
  const [agenda] = useFocusData(
    useCallback(() => loadAgendaRange(date, addDays(date, 14)), [date]),
  );

  const minutes = Math.max(0, timeToMinutes(end) - timeToMinutes(start));
  const validTime = TIME.test(start) && TIME.test(end) && minutes >= 15;
  const hours = agenda?.hours ?? [];
  const workDays =
    kind === "chantier" && !editing && until >= date && daysBetween(date, until) <= 60
      ? Array.from({ length: daysBetween(date, until) + 1 }, (_, i) => addDays(date, i)).filter(
          (d) => hours.length === 0 || rangesOn(hours, weekdayOf(d)).length > 0 || d === date,
        )
      : [date];

  function applyQuick(text: string) {
    setQuick(text);
    const q = parseQuickEntry(text, new Date());
    if (q.kind && !editing) setKind(q.kind);
    if (q.date) {
      setDate(q.date);
      setUntil(q.endDate ?? q.date);
    }
    const s = q.start ?? start;
    if (q.start) setStart(q.start);
    if (q.durationMinutes)
      setEnd(minutesToTime(Math.min(timeToMinutes(s) + q.durationMinutes, 23 * 60 + 59)));
    else if (q.start && !q.durationMinutes)
      setEnd(minutesToTime(Math.min(timeToMinutes(q.start) + 60, 23 * 60 + 59)));
    const k = q.kind ?? kind;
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
    const list: string[] = [];
    for (const d of workDays.slice(0, 7)) {
      const at = parisLocalToDate(d, start);
      for (const w of slotWarnings({
        start: at,
        durationMinutes: minutes,
        hours,
        absences: agenda.absences,
        busy: others,
      })) {
        if (w !== "conflit") list.push(fr.proAppointment.warnings[w]);
        else {
          const what = slotConflicts(at, minutes, others)
            .map((b) => [b.title, formatTime(b.start)].filter(Boolean).join(" · "))
            .join(", ");
          list.push(fr.proAppointment.warnings.conflit(what));
        }
      }
    }
    return [...new Set(list)];
  })();

  async function submit() {
    setError(null);
    if (!validTime) return setError(te.errors.time);
    if (kind === "visite" && !editing && !requestId) return setError(te.errors.request);
    if (kind === "chantier" && !editing && !chantierId) return setError(te.errors.chantier);
    if (kind === "chantier" && !editing && until < date) return setError(te.errors.until);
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
        notify,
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
      failed = await planWorkDays({ chantierId, days: workDays, start, end, notify });
    } else {
      failed = await savePersonalSlot({
        id: editing ? params.id : undefined,
        date,
        start,
        end,
        label,
        place,
        repeatUntil: repeat ? repeatUntil : null,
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
    const look = LOOKS[k];
    const Icon = look.icon;
    const on = kind === k;
    return (
      <Pressable
        key={k}
        role="button"
        aria-pressed={on}
        onPress={() => setKind(k)}
        style={[styles.type, on ? { backgroundColor: look.bg, borderColor: look.bar } : null]}
      >
        <Icon size={20} color={on ? look.fg : colors.label} />
        <Text style={[styles.typeText, { color: on ? look.fg : colors.label }]}>{te.types[k]}</Text>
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
      title={editing ? te.titleEdit : te.titleNew}
      keyboard
      footer={<FicheButton label={te.save} onPress={() => void submit()} loading={pending} tall />}
    >
      {!editing ? (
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

      {!editing ? (
        <View style={styles.types}>
          {(["visite", "chantier", "creneau"] as const).map(typePill)}
        </View>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}

      <FicheCard padding={4} gap={3}>
        <DateTimeFields date={date} minDate={today} dateLabel={te.date} onDate={setDate} />
        <View style={styles.times}>
          <View style={styles.flex}>
            <TimeField label={te.start} time={start} onTime={setStart} compact />
          </View>
          <View style={styles.flex}>
            <TimeField label={te.end} time={end} onTime={setEnd} compact />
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
                  setEnd(minutesToTime(Math.min(timeToMinutes(start) + d, 23 * 60 + 59)))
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
          <Text style={styles.heading}>{te.chantier}</Text>
          {choices && choices.chantiers.length === 0 ? (
            <Text style={styles.muted}>{te.chantierNone}</Text>
          ) : (
            pick(choices?.chantiers ?? [], chantierId, setChantierId)
          )}
          <DateTimeFields date={until} minDate={date} dateLabel={te.until} onDate={setUntil} />
          <Text style={styles.muted}>{te.days(workDays.length)}</Text>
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
        </FicheCard>
      ) : null}

      <View style={styles.checks}>
        {warnings.length === 0 && validTime ? (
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
        {kind === "chantier" ? (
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
  durationOn: { backgroundColor: colors.foreground, borderColor: colors.foreground },
  durationText: { fontFamily: font.semibold, fontSize: 13, color: colors.foreground },
  durationTextOn: { color: colors.surface },
  heading: { fontFamily: font.bold, fontSize: 14, color: colors.foreground },
  muted: { fontFamily: font.regular, fontSize: 12.5, color: colors["muted-foreground"] },
  choices: { gap: 6 },
  choice: { padding: 12, borderRadius: 12, borderWidth: 1, borderColor: colors.border, gap: 2 },
  choiceOn: { backgroundColor: colors.foreground, borderColor: colors.foreground },
  choiceText: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  choiceTextOn: { color: colors.surface },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  switchText: { flex: 1, fontFamily: font.medium, fontSize: 14, color: colors.foreground },
  checks: { gap: 10, padding: 14, borderRadius: 14, backgroundColor: colors.surface },
  checkRow: { flexDirection: "row", alignItems: "flex-start", gap: 8 },
  checkText: { flex: 1, fontFamily: font.semibold, fontSize: 13.5 },
});

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("agenda", AgendaEditorScreen);
