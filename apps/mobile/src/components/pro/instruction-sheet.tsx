import { addDays, INSTRUCTION_MAX, parisToday } from "@menao/core";
import { useCallback, useRef, useState, type ReactNode } from "react";
import {
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from "react-native";
import { BottomSheet, SHEET_OPENED_MS } from "@/components/bottom-sheet";
import { FicheButton } from "@/components/pro/fiche-kit";
import { DateField, SelectField, ToolField } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import { giveInstruction } from "@/lib/team-day";
import { isEvening, type InstructionPerson } from "@/lib/team-view";
import { Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proLive.team.form;
const { colors, font, radius, spacing } = theme;
/** La base refuse au-delà. */
const DAYS_AHEAD = 90;

type FormProps = {
  people: readonly InstructionPerson[];
  /** Personne choisie d'avance. */
  person?: string;
  /** Jour regardé dans la carte d'équipe ; sinon aujourd'hui, ou demain dès 17 h. */
  dueOn?: string;
  /** Fiche d'un chantier : la consigne porte sur lui. */
  siteId?: string;
  onSaved: () => Promise<unknown>;
};

/** Donner une consigne (F-487), comme sur le site : à qui, quoi, quel jour, quel chantier. */
export function InstructionSheet({
  visible,
  onClose,
  ...form
}: FormProps & { visible: boolean; onClose: () => void }) {
  // Une consigne commencée ne se perd pas en touchant à côté.
  const dirty = useRef(false);
  const onDirty = useCallback((value: boolean) => {
    dirty.current = value;
  }, []);
  const close = () => {
    dirty.current = false;
    onClose();
  };
  return (
    <BottomSheet
      visible={visible}
      onClose={close}
      onBackdrop={() => {
        if (!dirty.current) close();
      }}
      title={t.title}
      closeLabel={t.close}
      large
    >
      <InstructionForm {...form} onDirty={onDirty} onDone={close} />
    </BottomSheet>
  );
}

function Choices({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      <View role="radiogroup" aria-label={label} style={styles.chips}>
        {children}
      </View>
    </View>
  );
}

function Choice({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      role="radio"
      aria-checked={on}
      onPress={() => {
        if (!on) haptic.select();
        onPress();
      }}
      style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && styles.pressed]}
    >
      <Text style={[styles.chipText, on && styles.chipTextOn]}>{label}</Text>
    </Pressable>
  );
}

function InstructionForm({
  people,
  person,
  dueOn,
  siteId,
  onSaved,
  onDirty,
  onDone,
}: FormProps & { onDirty: (dirty: boolean) => void; onDone: () => void }) {
  const today = parisToday();
  const tomorrow = addDays(today, 1);
  const [to, setTo] = useState(person ?? (people.length === 1 ? people[0]?.userId : undefined));
  const [text, setText] = useState("");
  const [day, setDay] = useState(dueOn ?? (isEvening(new Date()) ? tomorrow : today));
  const [other, setOther] = useState(false);
  const [chantier, setChantier] = useState(siteId ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const scroller = useRef<ScrollViewInstance>(null);
  const fieldTop = useRef(0);
  const sites = siteId ? [] : (people.find((p) => p.userId === to)?.sites ?? []);

  const refuse = (message: string) => {
    haptic.error();
    setError(message);
  };
  const pickDay = (next: string, asked = false) => {
    setDay(next);
    setOther(asked);
  };
  async function save() {
    if (!to) return refuse(t.errors.who);
    if (!text.trim()) return refuse(t.errors.text);
    if (!day) return refuse(t.errors.day);
    Keyboard.dismiss();
    setBusy(true);
    setError(null);
    const refused = await giveInstruction({
      userId: to,
      text,
      dueOn: day,
      chantierId: chantier || null,
    }).catch(() => "");
    setBusy(false);
    if (refused !== null) return refuse(refused || t.errors.failed);
    haptic.success();
    void onSaved();
    onDone();
  }

  return (
    <View style={styles.body}>
      <ScrollView
        ref={scroller}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Choices label={t.who}>
          {people.map((p) => (
            <Choice
              key={p.userId}
              label={p.name}
              on={to === p.userId}
              onPress={() => {
                setTo(p.userId);
                if (!siteId) setChantier("");
              }}
            />
          ))}
        </Choices>
        <View
          onLayout={(event) => {
            fieldTop.current = event.nativeEvent.layout.y;
          }}
        >
          <ToolField
            label={t.what}
            placeholder={t.placeholder}
            multiline
            maxLength={INSTRUCTION_MAX}
            value={text}
            onChangeText={(value) => {
              setText(value);
              onDirty(value.trim() !== "");
            }}
            // Clavier ouvert, la feuille rétrécit : le champ remonte sous le titre.
            onFocus={() => {
              setTimeout(
                () => scroller.current?.scrollTo({ y: fieldTop.current, animated: true }),
                SHEET_OPENED_MS,
              );
            }}
          />
        </View>
        <Choices label={t.when}>
          <Choice label={t.today} on={!other && day === today} onPress={() => pickDay(today)} />
          <Choice
            label={t.tomorrow}
            on={!other && day === tomorrow}
            onPress={() => pickDay(tomorrow)}
          />
          <Choice
            label={t.otherDay}
            on={other}
            onPress={() => {
              if (!other) pickDay(addDays(today, 2), true);
            }}
          />
        </Choices>
        {other ? (
          <DateField
            label={t.otherDay}
            labelHidden
            date={day}
            minDate={today}
            maxDate={addDays(today, DAYS_AHEAD)}
            onDate={(next) => pickDay(next, true)}
          />
        ) : null}
        {sites.length > 0 ? (
          <SelectField
            label={t.site}
            value={chantier}
            options={[
              { value: "", label: t.noSite },
              ...sites.map((s) => ({ value: s.id, label: s.title })),
            ]}
            onChange={setChantier}
          />
        ) : null}
      </ScrollView>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <FicheButton
        label={busy ? t.sending : t.send}
        tall
        loading={busy}
        onPress={() => void save()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flexShrink: 1, gap: spacing(3) },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: spacing(5), paddingTop: spacing(1), paddingBottom: spacing(2) },
  group: { gap: spacing(2) },
  label: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  chip: {
    minHeight: theme.touchTarget,
    justifyContent: "center",
    paddingHorizontal: spacing(4),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  chipOn: { borderColor: colors.primary, backgroundColor: colors.primary },
  chipText: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  chipTextOn: { color: colors["primary-foreground"] },
  pressed: { opacity: 0.7 },
});
