import {
  AGENT_QUESTION_MAX_LENGTH,
  agentOutgoing,
  agentQuestionWith,
  type AgentOutgoing,
} from "@menao/core";
import { router } from "expo-router";
import { ArrowUp, AudioLines, Mic, Plus, X } from "lucide-react-native";
import { useEffect, useEffectEvent, useState } from "react";
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LevelBars } from "@/components/dictation-button";
import { fr } from "@/i18n/fr";
import { allowAi } from "@/lib/ai-consent";
import type { Agent } from "@/lib/agent";
import { attachTo, type AgentFileSource } from "@/lib/agent-files";
import { useAssistant } from "@/lib/assistant";
import { useExamplesActive } from "@/lib/examples";
import { haptic } from "@/lib/haptics";
import { discardDeposit } from "@/lib/photos";
import { useDictation } from "@/lib/use-dictation";
import { FramedInput } from "@/ui/framed-input";
import { theme } from "@/ui/theme";
import { FileMenu, PendingFiles } from "./agent-files";

const t = fr.proAgent;
const { colors, font, radius, spacing } = theme;
const ERRORS = { ...t.dictation, session: t.failures.forbidden ?? "" };

/**
 * Demande écrite ou dictée : le micro tant que rien n'est écrit, l'envoi ensuite. Une dictée part
 * aussitôt, comme on parle à quelqu'un, avec les photos et documents ajoutés par le « + » (F-466). `speak` : appui long sur son portrait, elle écoute déjà.
 */
export function AgentComposer({
  agent,
  onAsk,
  speak,
  onTalk,
}: {
  agent: Agent;
  onAsk: (text: string, files: readonly AgentOutgoing[]) => void;
  speak: boolean;
  /** Se parler comme au téléphone (F-485). */
  onTalk: () => void;
}) {
  const { name } = useAssistant();
  const insets = useSafeAreaInsets();
  const { draft: text, setDraft: setText, resuming, attached, setAttached } = agent;
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const joins = agent.thread?.joindre === true;
  const sending = attached.some((a) => a.status === "envoi");
  const ready = attached.some((a) => a.status === "prete");
  const trouble = error ?? attached.find((a) => a.error)?.error;
  const go = (words: string) => {
    onAsk(agentQuestionWith(words, attached), agentOutgoing(attached));
    setText("");
    setAttached(() => []);
    setMenu(false);
    setError(null);
  };
  // « Envoyer » reste en place tant que le doigt y est : remplacé dessous par le micro, il gardait la
  // main et le toucher suivant, n'importe où sur l'écran, ne faisait rien (F-458).
  const examples = useExamplesActive();
  const [held, setHeld] = useState(false);
  const { state, seconds, level, quiet, start, stop, discard } = useDictation({
    onText: (said) => (resuming || sending ? setText(said) : go(said)),
    onError: (kind) => setError(kind ? ERRORS[kind] : null),
  });
  const listenNow = () => {
    haptic.tap();
    void start();
  };
  const onSpeak = useEffectEvent(() => {
    // Une seule fois : revenir des rappels à la discussion ne rouvre pas le micro.
    router.setParams({ dicter: "" });
    listenNow();
  });
  useEffect(() => {
    if (!speak) return;
    // Après l'arrivée de l'écran : le micro ne démarre pas pendant l'animation.
    const timer = setTimeout(onSpeak, 350);
    return () => clearTimeout(timer);
  }, [speak]);
  const send = async () => {
    if (blocked) return;
    haptic.tap();
    // Refus : la phrase reste dans la saisie.
    if (examples || (await allowAi())) go(text);
  };
  const pick = async (source: AgentFileSource) => {
    setMenu(false);
    setError(await attachTo(agent, source));
  };
  const writing = text.trim().length > 0;
  const blocked = resuming || sending || !(writing || ready);
  return (
    <View style={[styles.composer, { paddingBottom: insets.bottom + spacing(2) }]}>
      {trouble ? (
        <Text role="alert" style={styles.error}>
          {trouble}
        </Text>
      ) : null}
      <PendingFiles
        list={attached}
        onRemove={(id) => {
          setError(null);
          for (const f of attached.find((a) => a.id === id)?.files ?? []) {
            void discardDeposit(f.path).catch(() => undefined);
          }
          setAttached((list) => list.filter((a) => a.id !== id));
        }}
      />
      {menu && state === "idle" ? <FileMenu onPick={(source) => void pick(source)} /> : null}
      <View style={styles.row}>
        {state === "idle" ? (
          <>
            {joins ? (
              <Pressable
                role="button"
                aria-label={menu ? t.files.close : t.files.add}
                aria-expanded={menu}
                onPress={() => {
                  haptic.tap();
                  Keyboard.dismiss();
                  setMenu((now) => !now);
                }}
                style={({ pressed }) => [styles.round, styles.add, pressed && styles.dim]}
              >
                {menu ? (
                  <X size={22} color={colors.foreground} />
                ) : (
                  <Plus size={23} color={colors.foreground} />
                )}
              </Pressable>
            ) : null}
            <FramedInput
              aria-label={t.label(name)}
              value={text}
              onChangeText={(next) => {
                // Une espace seule (clavier d'iOS) cacherait l'invite.
                setText(next.trimStart());
                setError(null);
              }}
              onFocus={() => setMenu(false)}
              placeholder={attached.length > 0 ? t.files.placeholder : t.placeholder}
              placeholderTextColor={colors["subtle-foreground"]}
              maxLength={AGENT_QUESTION_MAX_LENGTH}
              multiline
              // La touche du clavier envoie : une demande tient en une phrase.
              submitBehavior="submit"
              returnKeyType="send"
              onSubmitEditing={send}
              frame={styles.frame}
              style={styles.input}
            />
            {!writing && !held ? (
              <Pressable
                key="micro"
                role="button"
                aria-label={t.dictation.start}
                onPress={listenNow}
                style={({ pressed }) => [styles.round, styles.add, pressed && styles.dim]}
              >
                <Mic size={21} color={colors.foreground} />
              </Pressable>
            ) : null}
            {!writing && !held && attached.length === 0 ? (
              <Pressable
                key="parler"
                role="button"
                aria-label={t.talk.start(name)}
                onPress={() => {
                  haptic.tap();
                  onTalk();
                }}
                style={({ pressed }) => [styles.round, pressed && styles.dim]}
              >
                <AudioLines size={21} color={colors["primary-foreground"]} />
              </Pressable>
            ) : null}
            {writing || held || attached.length > 0 ? (
              <Pressable
                key="envoi"
                role="button"
                aria-label={t.send}
                disabled={blocked && !held}
                // Dès le toucher : clavier ouvert, un appui « relâché » pouvait se perdre (P2-16 bis).
                onPressIn={() => {
                  setHeld(true);
                  send();
                }}
                onPressOut={() => setHeld(false)}
                style={({ pressed }) => [styles.round, (pressed || blocked) && styles.dim]}
              >
                <ArrowUp size={21} strokeWidth={2.4} color={colors["primary-foreground"]} />
              </Pressable>
            ) : null}
          </>
        ) : (
          <>
            <Pressable
              role="button"
              aria-label={t.dictation.cancel}
              disabled={state !== "listening"}
              onPress={discard}
              style={({ pressed }) => [
                styles.round,
                styles.cancel,
                (pressed || state !== "listening") && styles.dim,
              ]}
            >
              <X size={20} color={colors.foreground} />
            </Pressable>
            <View aria-live="polite" style={styles.listening}>
              {state === "listening" ? <LevelBars level={level} /> : null}
              <Text style={[styles.status, quiet && state === "listening" && styles.quiet]}>
                {state !== "listening"
                  ? t.dictation.transcribing
                  : quiet
                    ? t.dictation.quiet
                    : t.dictation.listening(seconds)}
              </Text>
            </View>
            <Pressable
              role="button"
              aria-label={t.dictation.stop}
              aria-busy={state === "transcribing"}
              disabled={state !== "listening"}
              onPress={() => {
                haptic.tap();
                void stop();
              }}
              style={({ pressed }) => [styles.round, pressed && styles.dim]}
            >
              {state === "transcribing" ? (
                <ActivityIndicator color={colors["primary-foreground"]} />
              ) : (
                <ArrowUp size={21} strokeWidth={2.4} color={colors["primary-foreground"]} />
              )}
            </Pressable>
          </>
        )}
      </View>
    </View>
  );
}

const SIZE = 48;

const styles = StyleSheet.create({
  composer: {
    gap: spacing(2),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(3),
    paddingTop: spacing(3),
  },
  error: {
    paddingHorizontal: spacing(1),
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.danger,
  },
  row: { flexDirection: "row", alignItems: "flex-end", gap: spacing(2) },
  frame: {
    flex: 1,
    borderRadius: SIZE / 2,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  input: {
    minHeight: SIZE - 2,
    maxHeight: 144,
    paddingHorizontal: spacing(4),
    paddingTop: 12,
    paddingBottom: 12,
    fontFamily: font.regular,
    // 16 points au moins : pas de zoom de l'iPhone sur le champ.
    fontSize: 16,
    color: colors.foreground,
  },
  round: {
    width: SIZE,
    height: SIZE,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  cancel: { borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  add: { backgroundColor: colors.background },
  dim: { opacity: 0.6 },
  listening: {
    flex: 1,
    height: SIZE,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(2.5),
    borderRadius: SIZE / 2,
    backgroundColor: colors["primary-soft"],
  },
  status: { fontFamily: font.semibold, fontSize: 15, color: colors["primary-strong"] },
  quiet: { color: colors.warning },
});
