import {
  agentInstant,
  type AgentHabit,
  frenchSpacing,
  HABIT_EXAMPLES,
  type HabitDraft,
  HABIT_TEXT_MAX,
  habitLastSaid,
  type HabitModel,
  habitModelsFor,
  type HabitPage,
  habitRhythmSaid,
  HABITS_MAX,
} from "@menao/core";
import { ChevronRight, Repeat } from "lucide-react-native";
import { useRef, useState } from "react";
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { DictationButton } from "@/components/dictation-button";
import { FicheButton } from "@/components/pro/fiche-kit";
import { ToolSwitch } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { removeHabit, saveHabit, setHabit, understandHabit, useHabits } from "@/lib/calls";
import { haptic } from "@/lib/haptics";
import { useNow } from "@/lib/preparations";
import { Skeleton, Tappable } from "@/ui";
import { theme } from "@/ui/theme";
import { Quiet } from "./board-card";
import { MessageField, Muted } from "./board-parts";
import { Section, settings as kit } from "./settings-kit";

const t = fr.proAgent.habits;
const { colors, font, spacing } = theme;

/** « Ses habitudes · 3 en route », dans ses réglages ; rien tant que la base ne les connaît pas. */
export function HabitsCard({ onOpen }: { onOpen: () => void }) {
  const { page } = useHabits();
  if (!page) return null;
  const running = t.running(page.habitudes.filter((h) => h.actif).length);
  return (
    <Tappable
      role="button"
      aria-label={`${t.title}, ${running}`}
      scaleTo={0.985}
      onPress={() => {
        haptic.tap();
        onOpen();
      }}
      style={[kit.list, styles.card]}
    >
      <View style={styles.cardIcon}>
        <Repeat size={20} color={colors.foreground} />
      </View>
      <View style={styles.fill}>
        <Text style={styles.cardTitle}>{t.title}</Text>
        <Text style={styles.small}>{running}</Text>
      </View>
      <ChevronRight size={20} color={colors["subtle-foreground"]} />
    </Tappable>
  );
}

/** Arrivée dans « En route » depuis l'ouverture : elle se remarque, deux secondes. */
function Fresh() {
  const seen = useSharedValue(1);
  const fading = useAnimatedStyle(() => ({ opacity: seen.get() }));
  return (
    <Animated.View
      pointerEvents="none"
      onLayout={() =>
        seen.set(
          withDelay(1000, withTiming(0, { duration: 1000, reduceMotion: ReduceMotion.Never })),
        )
      }
      style={[StyleSheet.absoluteFill, styles.fresh, fading]}
    />
  );
}

/** Une habitude confiée : son rythme, ce qu'elle a donné, et de quoi l'arrêter ou la changer. */
function Row({
  habit,
  fresh,
  now,
  open,
  onOpen,
  onToggle,
  onChange,
  onRemove,
}: {
  habit: AgentHabit;
  fresh: boolean;
  now: Date;
  open: boolean;
  onOpen: () => void;
  onToggle: (on: boolean) => void;
  onChange: () => void;
  onRemove: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const last = habitLastSaid(habit, now);
  const rhythm = habitRhythmSaid(habit.rythme, habit.heure);
  return (
    <View>
      {fresh ? <Fresh /> : null}
      <View style={styles.row}>
        <Pressable
          role="button"
          aria-expanded={open}
          aria-label={[t.edit(habit.titre), rhythm, last].filter(Boolean).join(". ")}
          onPress={onOpen}
          style={({ pressed }) => [styles.fill, pressed && styles.pressed]}
        >
          <Text style={kit.strong}>{frenchSpacing(habit.titre)}</Text>
          <Text style={styles.small}>{frenchSpacing(rhythm)}</Text>
          {last ? <Text style={[styles.small, styles.last]}>{frenchSpacing(last)}</Text> : null}
        </Pressable>
        <ToolSwitch label={habit.titre} value={habit.actif} onChange={onToggle} tone="primary" />
      </View>
      {open ? (
        <View style={styles.more}>
          <Text style={styles.text}>{frenchSpacing(`« ${habit.consigne} »`)}</Text>
          {habit.actif && habit.prochaine ? (
            <Muted>{t.nextTime(agentInstant(habit.prochaine))}</Muted>
          ) : null}
          {asking ? <Text style={kit.strong}>{frenchSpacing(t.removeSure)}</Text> : null}
          <View style={styles.buttons}>
            {asking ? (
              <>
                <FicheButton label={t.remove} variant="danger" onPress={onRemove} />
                <Quiet label={t.keep} onPress={() => setAsking(false)} />
              </>
            ) : (
              <>
                <FicheButton label={t.change} variant="secondary" onPress={onChange} />
                <Quiet label={t.remove} danger onPress={() => setAsking(true)} />
              </>
            )}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** Prête à lancer : un toucher, et elle passe dans « En route ». */
function Model({ model, onStart }: { model: HabitModel; onStart: () => Promise<void> }) {
  const [on, setOn] = useState(false);
  return (
    <View style={styles.row}>
      <View style={styles.fill}>
        <Text style={kit.strong}>{frenchSpacing(model.titre)}</Text>
        <Text style={styles.small}>{frenchSpacing(model.quand)}</Text>
      </View>
      <ToolSwitch
        label={model.titre}
        value={on}
        tone="primary"
        onChange={async () => {
          if (on) return;
          setOn(true);
          await onStart();
          setOn(false);
        }}
      />
    </View>
  );
}

/** « Dites-le comme à une collègue », puis « J'ai compris » : rien ne s'enregistre sans son accord. */
function Form({
  habit,
  onDone,
}: {
  /** À changer ; absente : une nouvelle. */
  habit?: AgentHabit;
  /** `saved` : enregistrée. */
  onDone: (saved: boolean) => void;
}) {
  const [text, setText] = useState(
    habit ? `${habitRhythmSaid(habit.rythme, habit.heure)}, ${habit.consigne}` : "",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<HabitDraft | null>(null);
  const understand = async (said: string) => {
    if (busy || !said.trim()) return;
    Keyboard.dismiss();
    setText(said);
    setBusy(true);
    setError(null);
    const got = await understandHabit(said.trim()).catch(() => null);
    setBusy(false);
    if (got === "non") return;
    if (!got) setError(t.unclear);
    else if ("question" in got) setError(got.question);
    else {
      haptic.success();
      setDraft(got);
    }
  };
  const save = async () => {
    if (!draft || busy) return;
    setBusy(true);
    const refused = await saveHabit(habit?.id ?? null, draft).catch(() => fr.proAgent.board.failed);
    setBusy(false);
    if (refused) {
      haptic.error();
      return setError(refused);
    }
    haptic.success();
    onDone(true);
  };
  const alert = error ? (
    <Text role="alert" style={styles.error}>
      {frenchSpacing(error)}
    </Text>
  ) : null;
  if (draft) {
    return (
      <View style={styles.form}>
        <Text role="heading" style={styles.formTitle}>
          {t.understood}
        </Text>
        <View style={styles.sheet}>
          {(
            [
              [t.when, habitRhythmSaid(draft.rythme, draft.heure)],
              [t.what, draft.consigne],
              [t.then, t.thenText],
            ] as const
          ).map(([name, value]) => (
            <View key={name} accessible style={styles.sheetLine}>
              <Text style={styles.sheetName}>{name}</Text>
              <Text style={styles.sheetValue}>{frenchSpacing(value)}</Text>
            </View>
          ))}
        </View>
        {alert}
        <View style={styles.buttons}>
          <FicheButton grow label={t.yes} loading={busy} onPress={() => void save()} />
          <FicheButton
            label={t.fix}
            variant="secondary"
            disabled={busy}
            onPress={() => {
              setDraft(null);
              setError(null);
            }}
          />
        </View>
      </View>
    );
  }
  return (
    <View style={styles.form}>
      <Text role="heading" style={styles.formTitle}>
        {t.say}
      </Text>
      <MessageField
        label={t.label}
        placeholder={t.placeholder}
        value={text}
        max={HABIT_TEXT_MAX}
        onChange={setText}
        corner={
          <DictationButton
            inField
            texts={fr.proAgent.dictation}
            onError={setError}
            onText={(said) => void understand(said)}
          />
        }
      />
      {alert}
      {text.trim() || busy ? (
        <View style={styles.buttons}>
          <FicheButton grow label={t.next} loading={busy} onPress={() => void understand(text)} />
          <Quiet label={t.cancel} disabled={busy} onPress={() => onDone(false)} />
        </View>
      ) : (
        <View style={styles.examples}>
          {HABIT_EXAMPLES.map((phrase) => (
            <Pressable
              key={phrase}
              role="button"
              onPress={() => void understand(phrase)}
              style={({ pressed }) => [styles.example, pressed && styles.examplePressed]}
            >
              <Text style={styles.exampleText}>{frenchSpacing(phrase)}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

/**
 * « Ses habitudes » (F-510, ADR 0669), comme sur le site : ce qu'elle fait à heure fixe, ce qu'elle a
 * trouvé la dernière fois, et celles prêtes à lancer. Une nouvelle se dit en une phrase.
 */
export function Habits() {
  const now = useNow();
  const insets = useSafeAreaInsets();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const { page: read, failed, refresh } = useHabits();
  // Le changement se voit tout de suite ; un refus remet la liste de la base.
  const [pending, setPending] = useState<HabitPage | null>(null);
  const page = pending ?? read;
  const [form, setForm] = useState<"nouvelle" | AgentHabit | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [known, setKnown] = useState<ReadonlySet<string> | null>(null);
  if (read && !known) setKnown(new Set(read.habitudes.map((h) => h.id)));
  const change = async (work: Promise<string | null>, next?: HabitPage) => {
    if (next) setPending(next);
    const refused = await work.catch(() => fr.proAgent.board.failed);
    setError(refused);
    await refresh();
    setPending(null);
  };
  if (!page) {
    return (
      <View style={styles.page}>
        {failed || page === null ? (
          <>
            <Muted>{fr.proAgent.board.failed}</Muted>
            <FicheButton label={fr.proAgent.retry} onPress={() => void refresh()} />
          </>
        ) : (
          <View role="progressbar" aria-label={t.loading} style={styles.waiting}>
            <Skeleton height={50} />
            <Skeleton width="40%" height={18} />
            <Skeleton height={150} />
          </View>
        )}
      </View>
    );
  }
  const { habitudes } = page;
  const models = habitModelsFor(page);
  const full = habitudes.length >= HABITS_MAX;
  const done = async (saved: boolean) => {
    if (saved) await refresh();
    setForm(null);
    setOpen(null);
  };
  const problem = error ?? (full ? t.full(HABITS_MAX) : null);
  return (
    <ScrollView
      ref={scroll}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + spacing(8) }]}
    >
      {form === "nouvelle" ? (
        <Form onDone={(saved) => void done(saved)} />
      ) : (
        <FicheButton
          tall
          icon={Repeat}
          label={t.new}
          disabled={full}
          onPress={() => {
            setForm("nouvelle");
            setError(null);
            scroll.current?.scrollTo({ y: 0, animated: true });
          }}
        />
      )}
      {problem ? (
        <Text role="alert" style={[styles.error, styles.problem]}>
          {frenchSpacing(problem)}
        </Text>
      ) : null}
      <Section title={t.on}>
        {habitudes.length === 0 ? (
          <Muted>{t.none}</Muted>
        ) : (
          <View style={kit.list}>
            {habitudes.map((habit, at) => (
              <View key={habit.id} style={at > 0 && kit.border}>
                {typeof form === "object" && form?.id === habit.id ? (
                  <Form habit={habit} onDone={(saved) => void done(saved)} />
                ) : (
                  <Row
                    habit={habit}
                    fresh={!!known && !known.has(habit.id)}
                    now={now}
                    open={open === habit.id}
                    onOpen={() => {
                      haptic.tap();
                      setOpen((id) => (id === habit.id ? null : habit.id));
                    }}
                    onToggle={(actif) =>
                      void change(setHabit(habit.id, actif), {
                        ...page,
                        habitudes: habitudes.map((h) => (h.id === habit.id ? { ...h, actif } : h)),
                      })
                    }
                    onChange={() => setForm(habit)}
                    onRemove={() =>
                      void change(removeHabit(habit.id), {
                        ...page,
                        habitudes: habitudes.filter((h) => h.id !== habit.id),
                      })
                    }
                  />
                )}
              </View>
            ))}
          </View>
        )}
      </Section>
      {models.length > 0 && !full ? (
        <Section title={t.ready}>
          <View style={kit.list}>
            {models.map((model, at) => (
              <View key={model.modele} style={at > 0 && kit.border}>
                <Model model={model} onStart={() => change(saveHabit(null, model, model.modele))} />
              </View>
            ))}
          </View>
        </Section>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
  card: { flexDirection: "row", alignItems: "center", gap: 14, padding: spacing(4) },
  cardIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  cardTitle: { fontFamily: font.bold, fontSize: 16, lineHeight: 22, color: colors.foreground },
  small: { fontFamily: font.regular, fontSize: 13, lineHeight: 19, color: colors.label },
  last: { marginTop: 4, fontFamily: font.semibold, color: colors.success },
  fresh: { backgroundColor: colors["primary-soft"] },
  page: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    gap: spacing(6),
    paddingHorizontal: spacing(4),
    paddingTop: spacing(5),
  },
  waiting: { gap: spacing(4) },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingHorizontal: spacing(4),
    paddingVertical: 14,
  },
  more: { gap: spacing(2), paddingHorizontal: spacing(4), paddingBottom: 14 },
  text: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.foreground },
  buttons: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  form: {
    ...theme.sheet,
    gap: spacing(3),
    padding: spacing(4),
    borderWidth: 1,
    borderColor: "rgba(72, 105, 246, 0.35)",
    backgroundColor: colors.surface,
  },
  formTitle: { fontFamily: font.bold, fontSize: 16, lineHeight: 22, color: colors.foreground },
  sheet: { gap: 6 },
  sheetLine: { flexDirection: "row", gap: 14 },
  sheetName: {
    width: 62,
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
  },
  sheetValue: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 21,
    color: colors.foreground,
  },
  error: { fontFamily: font.medium, fontSize: 15, lineHeight: 21, color: colors.danger },
  problem: { marginTop: -spacing(3) },
  examples: { gap: 6 },
  example: {
    minHeight: theme.touchTarget,
    justifyContent: "center",
    paddingHorizontal: 14,
    paddingVertical: spacing(2),
    borderRadius: 14,
    backgroundColor: colors["primary-softer"],
  },
  examplePressed: { backgroundColor: colors["primary-soft"] },
  exampleText: {
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 20,
    color: colors["primary-strong"],
  },
});
