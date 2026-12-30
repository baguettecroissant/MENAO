import {
  CHANTIER_QUESTION_MAX,
  CHANTIER_QUESTION_MIN,
  chantierSuggestions,
  frenchSpacing,
  type ChantierQuestion as Exchange,
  type ChantierStatus,
} from "@menao/core";
import { router } from "expo-router";
import { ArrowUp, CircleCheck } from "lucide-react-native";
import { useState } from "react";
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { FicheButton, FicheCard } from "@/components/pro/fiche-kit";
import { VoiceAvatar } from "@/components/pro/voice-avatar";
import { fr } from "@/i18n/fr";
import {
  askChantierQuestion,
  forwardChantierQuestion,
  useClientAssistant,
} from "@/lib/chantier-questions";
import { haptic } from "@/lib/haptics";
import { theme } from "@/ui/theme";

const t = fr.chantierQuestion;
/** Une même question, écrite avec ou sans espace insécable. */
const plain = (text: string) => text.replace(/\s/g, " ");
const { colors, font, radius, spacing } = theme;

/**
 * « Une question sur vos travaux ? » (F-488, ADR 0649), comme sur le site : l'assistante de
 * l'artisan répond avec ce que le client voit déjà ; sinon la question part à l'artisan, d'un
 * toucher. Absente tant que l'artisan ne l'a pas allumée.
 */
export function ChantierQuestion({
  chantierId,
  status,
  artisan,
}: {
  chantierId: string;
  status: ChantierStatus;
  artisan: string;
}) {
  const [data] = useClientAssistant(chantierId);
  const [opened] = useState(() => new Date().toISOString());
  /** Échanges de cette visite, avant que la base ne les rende. */
  const [mine, setMine] = useState<Exchange[]>([]);
  const [sentIds, setSentIds] = useState<string[]>([]);
  const [text, setText] = useState("");
  const [asked, setAsked] = useState<string | null>(null);
  const [sending, setSending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!data) return null;
  const { who, company } = data;
  const known = new Set(mine.map((q) => q.id));
  const questions = [...data.questions.filter((q) => !known.has(q.id)), ...mine];

  const ask = async (question: string) => {
    if (asked !== null || question.length < CHANTIER_QUESTION_MIN) return;
    haptic.select();
    Keyboard.dismiss();
    setAsked(question);
    setError(null);
    setText("");
    const result = await askChantierQuestion(chantierId, question);
    setAsked(null);
    if ("exchange" in result) return setMine((before) => [...before, result.exchange]);
    // Rien ne se perd : la question revient dans le champ.
    haptic.error();
    setText(question);
    setError(result.refused === "limite" ? t.limit(artisan) : t.failed);
  };
  const forward = async (id: string) => {
    setSending(id);
    setError(null);
    const sent = await forwardChantierQuestion(id);
    setSending(null);
    if (!sent) return setError(t.failed);
    haptic.success();
    setSentIds((before) => [...before, id]);
  };
  // La carte reste courte : cette visite, et le dernier échange d'avant.
  const shown = [
    ...questions.filter((q) => q.at < opened).slice(-1),
    ...questions.filter((q) => q.at >= opened),
  ];
  const already = new Set(shown.map((q) => plain(q.question)));
  const ideas = chantierSuggestions(status)
    .map((key) => t.suggestions[key])
    .filter((idea) => !already.has(plain(idea)) && idea !== asked);
  const ready = asked === null && text.trim().length >= CHANTIER_QUESTION_MIN;

  return (
    <FicheCard padding={5} gap={3.5}>
      <View style={styles.head}>
        <VoiceAvatar voice={who.voice} size={52} />
        <View style={styles.fill}>
          <Text role="heading" style={styles.title}>
            {frenchSpacing(t.title)}
          </Text>
          <Text style={styles.intro}>{t.intro(who.name, who.assistant, company)}</Text>
        </View>
      </View>
      {shown.length > 0 || asked !== null ? (
        <View aria-live="polite" style={styles.list}>
          {shown.map((q) => (
            <View key={q.id} style={styles.exchange}>
              <Asked text={q.question} />
              <View style={styles.answer}>
                <Text style={styles.text}>{frenchSpacing(q.answer ?? t.unknown(artisan))}</Text>
                {q.answer !== null ? null : q.forwarded || sentIds.includes(q.id) ? (
                  <Pressable
                    role="link"
                    hitSlop={8}
                    onPress={() => router.push(`/conversation/${chantierId}`)}
                    style={styles.sent}
                  >
                    <CircleCheck size={18} color={colors.success} />
                    <Text style={styles.sentText}>{t.forwarded(artisan)}</Text>
                    <Text style={styles.link}>{t.conversation}</Text>
                  </Pressable>
                ) : (
                  <FicheButton
                    label={t.forward(artisan)}
                    loading={sending === q.id}
                    disabled={sending !== null}
                    onPress={() => void forward(q.id)}
                  />
                )}
              </View>
            </View>
          ))}
          {asked !== null ? (
            <View style={styles.exchange}>
              <Asked text={asked} />
              <View style={styles.answer}>
                <Text style={[styles.text, styles.waiting]}>{t.working}</Text>
              </View>
            </View>
          ) : null}
        </View>
      ) : null}
      {error ? (
        <Text role="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {ideas.length > 0 ? (
        <View style={styles.ideas}>
          {ideas.map((idea) => (
            <Pressable
              key={idea}
              role="button"
              disabled={asked !== null}
              onPress={() => void ask(idea)}
              style={({ pressed }) => [styles.idea, pressed && styles.ideaPressed]}
            >
              <Text style={styles.ideaText}>{frenchSpacing(idea)}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      <View style={styles.field}>
        <TextInput
          value={text}
          onChangeText={setText}
          maxLength={CHANTIER_QUESTION_MAX}
          aria-label={t.label}
          placeholder={t.placeholder}
          placeholderTextColor={colors["subtle-foreground"]}
          returnKeyType="send"
          submitBehavior="submit"
          onSubmitEditing={() => void ask(text.trim())}
          style={styles.input}
        />
        <Pressable
          role="button"
          aria-label={t.send}
          aria-disabled={!ready}
          disabled={!ready}
          onPress={() => void ask(text.trim())}
          style={[styles.send, !ready && styles.sendOff]}
        >
          <ArrowUp
            size={20}
            color={ready ? colors["primary-foreground"] : colors["muted-foreground"]}
          />
        </Pressable>
      </View>
      <Text style={styles.automatic}>{t.automatic}</Text>
    </FicheCard>
  );
}

function Asked({ text }: { text: string }) {
  return (
    <View style={styles.asked}>
      <Text style={styles.text}>{frenchSpacing(text)}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0, gap: 2 },
  head: { flexDirection: "row", alignItems: "center", gap: 14 },
  title: {
    fontFamily: font.display,
    fontSize: 18,
    lineHeight: 23,
    letterSpacing: -0.36,
    color: colors.foreground,
  },
  intro: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  list: { gap: spacing(4) },
  exchange: { gap: spacing(2) },
  asked: {
    alignSelf: "flex-end",
    maxWidth: "86%",
    paddingHorizontal: spacing(4),
    paddingVertical: 10,
    borderRadius: 18,
    borderBottomRightRadius: 6,
    backgroundColor: colors["primary-soft"],
  },
  answer: {
    alignSelf: "flex-start",
    alignItems: "flex-start",
    maxWidth: "92%",
    gap: 10,
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3),
    borderRadius: 18,
    borderBottomLeftRadius: 6,
    backgroundColor: colors.background,
  },
  text: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.foreground },
  waiting: { color: colors["muted-foreground"] },
  sent: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  sentText: { fontFamily: font.semibold, fontSize: 14, color: colors.success },
  link: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  error: { fontFamily: font.medium, fontSize: 14, lineHeight: 20, color: colors.danger },
  ideas: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  idea: {
    minHeight: theme.touchTarget,
    justifyContent: "center",
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(2),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  ideaPressed: { backgroundColor: colors["primary-softer"] },
  ideaText: { fontFamily: font.semibold, fontSize: 14, lineHeight: 19, color: colors.foreground },
  field: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    paddingLeft: 18,
    paddingRight: 5,
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: theme.touchTarget,
    paddingVertical: 0,
    fontFamily: font.regular,
    fontSize: 16,
    color: colors.foreground,
  },
  send: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 22,
    backgroundColor: colors.primary,
  },
  sendOff: { backgroundColor: colors.border },
  automatic: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
});
