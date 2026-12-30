import {
  AGENT_MEMORY_GENERAL,
  AGENT_MEMORY_MAX_LENGTH,
  AGENT_MORNING_HOURS,
  agentInstant,
  agentNoteGroups,
  agentTypography,
  frenchSpacing,
  teamCan,
  type AgentMemoryTopic,
  type AgentNote,
} from "@menao/core";
import { router } from "expo-router";
import { Pencil, Phone, Plus, X } from "lucide-react-native";
import { useEffect, useEffectEvent, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { capitalize, FicheButton } from "@/components/pro/fiche-kit";
import { FoldGroup, FoldRow } from "@/components/pro/fold";
import { SelectField, ToolField, ToolSwitch } from "@/components/pro/tools-kit";
import { fr } from "@/i18n/fr";
import type { Agent } from "@/lib/agent";
import { useAssistant } from "@/lib/assistant";
import { useExamplesActive } from "@/lib/examples";
import { haptic } from "@/lib/haptics";
import { useTeamPosition } from "@/lib/team";
import { theme } from "@/ui/theme";
import { AssistantFace } from "./agent-bell";
import { TrustSettings } from "./trust-settings";

const t = fr.proAgent.memory;
const { colors, font, spacing } = theme;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text role="heading" style={styles.title}>
        {title}
      </Text>
      {children}
    </View>
  );
}

function IconButton({
  label,
  onPress,
  children,
}: {
  label: string;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      role="button"
      aria-label={label}
      onPress={onPress}
      style={({ pressed }) => [styles.icon, pressed && styles.pressed]}
    >
      {children}
    </Pressable>
  );
}

function Row({
  text,
  detail,
  first,
  onEdit,
  onRemove,
}: {
  text: string;
  detail?: string;
  first: boolean;
  onEdit?: () => void;
  onRemove: () => void;
}) {
  return (
    <View style={[styles.row, !first && styles.border]}>
      <View style={styles.rowText}>
        <Text style={styles.text}>{agentTypography(text)}</Text>
        {detail ? <Text style={styles.muted}>{capitalize(detail)}</Text> : null}
      </View>
      {onEdit ? (
        <IconButton label={t.edit(text)} onPress={onEdit}>
          <Pencil size={16} color={colors["muted-foreground"]} />
        </IconButton>
      ) : null}
      <IconButton label={t.remove(text)} onPress={onRemove}>
        <X size={17} color={colors["muted-foreground"]} />
      </IconButton>
    </View>
  );
}

function SwitchRow({
  title,
  text,
  value,
  onChange,
}: {
  title: string;
  text: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.switchRow}>
      <View style={styles.fill}>
        <Text style={styles.strong}>{title}</Text>
        <Text style={styles.muted}>{text}</Text>
      </View>
      <ToolSwitch label={title} value={value} onChange={onChange} tone="primary" />
    </View>
  );
}

/** Écrire une chose à savoir, ou en corriger une. Un refus s'affiche, le texte reste. */
function NoteForm({ agent, note, onDone }: { agent: Agent; note?: AgentNote; onDone: () => void }) {
  const { il } = useAssistant();
  const [text, setText] = useState(note?.texte ?? "");
  const [topic, setTopic] = useState<AgentMemoryTopic>(note?.sujet ?? "habitude");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async () => {
    setBusy(true);
    const refused = await agent.saveNote(note?.id ?? null, text, topic);
    setBusy(false);
    if (refused === null) onDone();
    else setError(refused);
  };
  return (
    <View style={styles.form}>
      <ToolField
        label={t.addLabel(il)}
        value={text}
        onChangeText={setText}
        placeholder={t.addPlaceholder}
        maxLength={AGENT_MEMORY_MAX_LENGTH}
        multiline
        numberOfLines={3}
        autoFocus
        error={error ?? undefined}
      />
      {note ? null : (
        <SelectField
          label={t.topic}
          value={topic}
          options={AGENT_MEMORY_GENERAL.map((value) => ({ value, label: t.topics[value] }))}
          onChange={setTopic}
        />
      )}
      <View style={styles.choice}>
        <FicheButton
          grow
          label={t.save}
          loading={busy}
          disabled={!text.trim()}
          onPress={() => void save()}
        />
        <FicheButton grow label={t.cancel} variant="secondary" onPress={onDone} />
      </View>
    </View>
  );
}

/** Effacer pour de bon : un premier toucher demande, le second fait. */
function Erase({
  label,
  sure,
  yes,
  onErase,
}: {
  label: string;
  sure: string;
  yes: string;
  onErase: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Pressable role="button" onPress={() => setAsking(true)} style={styles.erase}>
        <Text style={styles.eraseText}>{label}</Text>
      </Pressable>
    );
  }
  return (
    <View style={styles.asking}>
      <Text style={styles.strong}>{sure}</Text>
      <View style={styles.choice}>
        <FicheButton
          grow
          label={yes}
          variant="danger"
          onPress={() => {
            setAsking(false);
            onErase();
          }}
        />
        <FicheButton grow label={t.clearNo} variant="secondary" onPress={() => setAsking(false)} />
      </View>
    </View>
  );
}

/**
 * Réglages de l'assistant, ouverts par son portrait, comme sur le site (F-472, ADR 0635) : quand il
 * écrit de lui-même, ce qu'il sait et ses rappels. Sa voix et les appels gardent leur écran, à un
 * toucher. Tout ce qu'il retient se voit, se corrige et s'efface.
 */
export function AgentSettings({ agent, onCleared }: { agent: Agent; onCleared: () => void }) {
  const insets = useSafeAreaInsets();
  const { name, il, Votre, voice } = useAssistant();
  const position = useTeamPosition();
  const examples = useExamplesActive();
  const [form, setForm] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { rappels = [], memoire = [], messages = [], reglages } = agent.thread ?? {};
  const set = async (change: Partial<NonNullable<typeof reglages>>) => {
    if (reglages) setError(await agent.setPreferences({ ...reglages, ...change }));
  };
  const close = () => setForm(null);
  // Ce qui a été retenu ailleurs, ou appris depuis la dernière réponse, s'y voit aussi.
  const reread = useEffectEvent(() => agent.refresh());
  useEffect(() => reread(), []);
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + spacing(6) }]}
    >
      <View style={styles.who}>
        <AssistantFace size={64} />
        <View style={styles.fill}>
          <Text style={styles.name}>{name}</Text>
          <Text style={styles.muted}>{`${Votre} · ${voice.tone}`}</Text>
        </View>
      </View>
      {examples || (position && teamCan(position, "secretary")) ? (
        <FoldGroup>
          <FoldRow
            icon={Phone}
            title={t.voice}
            detail={t.voiceDetail}
            onPress={() => router.push("/pro-secretaire-reglages")}
          />
        </FoldGroup>
      ) : null}

      {error ? (
        <Text role="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      <TrustSettings agent={agent} />
      {reglages?.clients !== undefined && !examples ? (
        <Section title={t.clients}>
          <View style={styles.list}>
            <SwitchRow
              title={t.answer}
              text={frenchSpacing(t.answerText(il))}
              value={reglages.clients}
              onChange={(clients) => void set({ clients })}
            />
          </View>
        </Section>
      ) : null}
      {reglages ? (
        <Section title={t.moments(il)}>
          <View style={styles.list}>
            <SwitchRow
              title={t.morning}
              text={t.morningText(reglages.heure)}
              value={reglages.matin}
              onChange={(matin) => void set({ matin })}
            />
            {reglages.matin ? (
              <View role="radiogroup" aria-label={t.hour} style={styles.hours}>
                {AGENT_MORNING_HOURS.map((hour) => {
                  const on = reglages.heure === hour;
                  return (
                    <Pressable
                      key={hour}
                      role="radio"
                      aria-checked={on}
                      onPress={() => {
                        haptic.select();
                        void set({ heure: hour });
                      }}
                      style={[styles.hour, on && styles.hourOn]}
                    >
                      <Text style={[styles.hourText, on && styles.hourTextOn]}>{`${hour} h`}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            <View style={styles.border}>
              <SwitchRow
                title={t.evening}
                text={t.eveningText}
                value={reglages.soir}
                onChange={(soir) => void set({ soir })}
              />
            </View>
          </View>
        </Section>
      ) : null}

      <Section title={t.notes(name)}>
        {reglages ? (
          <View style={styles.list}>
            <SwitchRow
              title={voice.gender === "m" ? t.learnHe : t.learn}
              text={t.learnText}
              value={reglages.apprendre}
              onChange={(apprendre) => void set({ apprendre })}
            />
          </View>
        ) : null}
        {memoire.length === 0 && form === null ? (
          <Text style={styles.muted}>{t.noNotes}</Text>
        ) : null}
        {agentNoteGroups(memoire).map(({ sujet, nom, notes }) => (
          <View key={`${sujet}:${nom}`} style={styles.group}>
            <Text style={styles.topic}>{nom ?? t.topics[sujet]}</Text>
            <View style={styles.list}>
              {notes.map((note, at) =>
                form === note.id ? (
                  <View key={note.id} style={at > 0 && styles.border}>
                    <NoteForm agent={agent} note={note} onDone={close} />
                  </View>
                ) : (
                  <Row
                    key={note.id}
                    first={at === 0}
                    text={note.texte}
                    detail={note.origine === "appris" ? t.learned : undefined}
                    onEdit={reglages ? () => setForm(note.id) : undefined}
                    onRemove={() => void agent.forget("note", note.id)}
                  />
                ),
              )}
            </View>
          </View>
        ))}
        {reglages && form === "nouvelle" ? (
          <View style={styles.list}>
            <NoteForm agent={agent} onDone={close} />
          </View>
        ) : null}
        {reglages && form !== "nouvelle" ? (
          <FicheButton
            label={t.add}
            icon={Plus}
            variant="secondary"
            onPress={() => setForm("nouvelle")}
          />
        ) : null}
        {reglages && memoire.length > 0 ? (
          <Erase
            label={t.forgetAll}
            sure={t.forgetSure(name)}
            yes={t.forgetYes}
            onErase={() => void agent.forgetAll().then(setError)}
          />
        ) : null}
      </Section>

      <Section title={t.reminders}>
        {rappels.length === 0 ? (
          <Text style={styles.muted}>{t.noReminders}</Text>
        ) : (
          <View style={styles.list}>
            {rappels.map((r, at) => (
              <Row
                key={r.id}
                first={at === 0}
                text={r.texte}
                detail={[agentInstant(r.le), r.chantier].filter(Boolean).join(" · ")}
                onRemove={() => void agent.forget("reminder", r.id)}
              />
            ))}
          </View>
        )}
      </Section>

      {messages.length > 0 && !agent.working ? (
        <View style={styles.clear}>
          <Erase
            label={t.clear}
            sure={t.clearSure}
            yes={t.clearYes}
            onErase={() => void agent.clear().then(onCleared)}
          />
          <Text style={styles.muted}>{t.clearHint(name)}</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    flexGrow: 1,
    gap: spacing(6),
    paddingHorizontal: spacing(4),
    paddingTop: spacing(5),
  },
  fill: { flex: 1, minWidth: 0 },
  who: { flexDirection: "row", alignItems: "center", gap: spacing(3.5) },
  name: { fontFamily: font.display, fontSize: 22, lineHeight: 28, color: colors.foreground },
  section: { gap: spacing(2.5) },
  title: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  group: { gap: spacing(1.5) },
  topic: {
    paddingHorizontal: 4,
    fontFamily: font.semibold,
    fontSize: 14,
    color: colors["muted-foreground"],
  },
  muted: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  error: { fontFamily: font.medium, fontSize: 14, color: colors.danger },
  list: {
    ...theme.sheet,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  row: { flexDirection: "row", alignItems: "center", paddingLeft: 14, paddingRight: 4 },
  border: { borderTopWidth: 1, borderTopColor: colors.border },
  rowText: { flex: 1, gap: 2, paddingVertical: spacing(3) },
  text: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.foreground },
  strong: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  icon: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    borderRadius: theme.touchTarget / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { backgroundColor: colors["primary-soft"] },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingHorizontal: 14,
    paddingVertical: spacing(3),
  },
  hours: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: 14,
    paddingBottom: spacing(3.5),
  },
  hour: {
    flex: 1,
    minHeight: theme.touchTarget,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  hourOn: { borderColor: colors.primary, backgroundColor: colors["primary-soft"] },
  hourText: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  hourTextOn: { color: colors["primary-strong"] },
  form: { gap: spacing(3), padding: 14 },
  choice: { flexDirection: "row", gap: spacing(2) },
  asking: { gap: spacing(2) },
  erase: { alignSelf: "flex-start", minHeight: theme.touchTarget, justifyContent: "center" },
  eraseText: { fontFamily: font.semibold, fontSize: 15, color: colors.danger },
  clear: {
    marginTop: "auto",
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing(3),
  },
});
