import {
  PRO_ASSISTANT_MAX_QUESTIONS,
  PRO_ASSISTANT_QUESTION_MAX_LENGTH,
  splitGuideLinks,
} from "@menao/core";
import type { ClientDraft } from "@menao/core";
import { router, useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as WebBrowser from "expo-web-browser";
import { ArrowUp, ClipboardCheck, X } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LinearFill } from "@/components/client-space-kit";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { allowAi } from "@/lib/ai-consent";
import { guidePage } from "@/lib/env";
import { haptic } from "@/lib/haptics";
import { goBack } from "@/lib/navigation";
import { askClientAssistant, type AssistantTurn } from "@/lib/support";
import { KeyboardShift } from "@/ui/keyboard";
import { theme } from "@/ui/theme";

const t = fr.clientHelp.assistantChat;
const { colors, font, spacing } = theme;
const CASE = require("../assets/assistant/tape-case.webp");
const BLADE = require("../assets/assistant/tape-blade.webp");
/** Largeur du ruban qui va et vient pendant l'attente de la réponse. */
const BLADE_WIDTH = 84;

type Message = AssistantTurn & {
  suggestions?: string[];
  suggestHuman?: boolean;
  draft?: ClientDraft | null;
};

/**
 * Assistant des particuliers dans l'application (lot 67, ADR 0361) : il répond aux questions à
 * partir des contenus publiés de MENAO, comme sur le site (F-71), sans lire le compte. Une demande
 * préparée s'ouvre dans la recherche ; l'historique reste dans l'écran. Même fenêtre que le site
 * (F-444) : en-tête bleu nuit, mètre ruban à la marque, questions à poser d'un toucher.
 */
export default function Assistant() {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const list = useRef<ScrollViewInstance>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [pending, setPending] = useState(false);
  const [stopped, setStopped] = useState(false);
  const asked = messages.filter((m) => m.role === "user");
  const limitReached = stopped || asked.length >= PRO_ASSISTANT_MAX_QUESTIONS;
  const askedTexts = new Set(asked.map((m) => m.text));
  const last = messages[messages.length - 1];

  async function send(value: string) {
    const clean = value.trim();
    if (!clean || pending || limitReached || !(await allowAi())) return;
    haptic.select();
    const history = messages.map(({ role, text: content }) => ({ role, text: content }));
    setMessages((current) => [...current, { role: "user", text: clean }]);
    setText("");
    setPending(true);
    const reply = await askClientAssistant(clean, history);
    setPending(false);
    if (reply.status === "ok") {
      return setMessages((current) => [
        ...current,
        {
          role: "assistant",
          text: reply.answer,
          suggestions: reply.suggestions,
          suggestHuman: reply.suggestHuman,
          draft: reply.draft,
        },
      ]);
    }
    if (reply.status === "limit") setStopped(true);
    setMessages((current) => [
      ...current,
      {
        role: "assistant",
        text: reply.status === "limit" ? t.limit : t.unavailable,
        suggestHuman: true,
      },
    ]);
  }

  const chips = (items: readonly string[]) => (
    <View style={styles.chips}>
      {items.map((item) => (
        <Pressable
          key={item}
          role="button"
          onPress={() => void send(item)}
          style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
        >
          <Text style={styles.chipText}>{item}</Text>
        </Pressable>
      ))}
    </View>
  );
  const write = (
    <Pressable role="link" hitSlop={10} onPress={() => router.push("/contact")}>
      <Text style={styles.link}>{t.write}</Text>
    </Pressable>
  );

  return (
    <View style={styles.screen}>
      {focused ? <StatusBar style="light" /> : null}
      <View style={[styles.header, { paddingTop: insets.top + spacing(1.5) }]}>
        <LinearFill
          diagonal
          stops={[
            [0, "#0b1438"],
            [0.5, "#1a2b85"],
            [1, colors.primary],
          ]}
        />
        <Image source={CASE} fadeDuration={0} aria-hidden style={styles.headerCase} />
        <View style={styles.headerTexts}>
          <Text role="heading" style={styles.title}>
            {t.title}
          </Text>
          <Text style={styles.subtitle}>{t.subtitle}</Text>
        </View>
        <Pressable
          role="button"
          aria-label={t.close}
          onPress={goBack}
          hitSlop={6}
          style={({ pressed }) => [styles.close, pressed && styles.closePressed]}
        >
          <X size={22} color="#ffffff" />
        </Pressable>
      </View>
      <KeyboardShift active>
        <ScrollView
          ref={list}
          style={styles.list}
          contentContainerStyle={styles.thread}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={() => {
            if (messages.length > 0) list.current?.scrollToEnd({ animated: true });
          }}
        >
          <TeamBubble text={t.greeting} />
          {messages.length === 0 ? chips(t.quick) : null}
          {messages.map((message, index) => (
            <View key={index} style={styles.turn}>
              {message.role === "user" ? (
                <View style={[styles.bubble, styles.bubbleMine]}>
                  <Text style={[styles.body, styles.bodyMine]}>{message.text}</Text>
                </View>
              ) : (
                <TeamBubble text={message.text} />
              )}
              {message.draft ? (
                <View style={styles.draft}>
                  <View style={styles.draftHead}>
                    <ClipboardCheck size={16} color={colors["primary-strong"]} />
                    <Text style={styles.draftTitle}>{t.draft.title}</Text>
                  </View>
                  <Text style={styles.body}>{message.draft.description}</Text>
                  <FicheButton
                    label={t.draft.use}
                    onPress={() =>
                      router.push({
                        pathname: "/recherche",
                        params: {
                          texte: message.draft?.description ?? "",
                          ...(message.draft?.trade ? { metier: message.draft.trade } : {}),
                        },
                      })
                    }
                  />
                  <Text style={styles.note}>{t.draft.hint}</Text>
                </View>
              ) : null}
              {message.suggestHuman ? write : null}
            </View>
          ))}
          {pending ? <Waiting /> : null}
          {!pending && !limitReached && last?.role === "assistant" && last.suggestions?.length ? (
            <View style={styles.answers}>
              <Text style={styles.note}>{t.suggestionsLabel}</Text>
              {chips(last.suggestions.filter((s) => !askedTexts.has(s)))}
            </View>
          ) : null}
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing(3) }]}>
          {limitReached ? null : (
            <View style={styles.bar}>
              <TextInput
                aria-label={t.inputLabel}
                value={text}
                onChangeText={setText}
                placeholder={t.placeholder}
                placeholderTextColor={colors["subtle-foreground"]}
                maxLength={PRO_ASSISTANT_QUESTION_MAX_LENGTH}
                returnKeyType="send"
                onSubmitEditing={() => void send(text)}
                style={styles.input}
              />
              <Pressable
                role="button"
                aria-label={t.send}
                disabled={!text.trim() || pending}
                // Dès le toucher : clavier ouvert, le premier appui se perdait (F-268, P2-16 ter).
                onPressIn={() => void send(text)}
                style={({ pressed }) => [
                  styles.send,
                  (!text.trim() || pending) && styles.sendOff,
                  pressed && styles.pressed,
                ]}
              >
                <ArrowUp size={20} strokeWidth={2.2} color={colors["primary-foreground"]} />
              </Pressable>
            </View>
          )}
          {write}
        </View>
      </KeyboardShift>
    </View>
  );
}

/** Message de l'assistant, son mètre ruban à gauche ; un guide MENAO cité devient un lien (P2-2). */
function TeamBubble({ text }: { text: string }) {
  return (
    <View style={styles.team}>
      <Image source={CASE} fadeDuration={0} aria-hidden style={styles.case} />
      <View style={[styles.bubble, styles.bubbleTeam]}>
        <Text style={styles.body}>
          {splitGuideLinks(text).map((part, index) =>
            "guideSlug" in part ? (
              <Text
                key={index}
                role="link"
                style={styles.guide}
                onPress={() => WebBrowser.openBrowserAsync(guidePage(part.guideSlug))}
              >
                {part.text}
              </Text>
            ) : (
              part.text
            ),
          )}
        </Text>
      </View>
    </View>
  );
}

/** « L'assistant écrit… » : le ruban du mètre va et vient ; immobile si les animations sont réduites. */
function Waiting() {
  const reduced = useReducedMotion();
  const out = useSharedValue(reduced ? 0.6 : 0);
  useEffect(() => {
    if (reduced) return;
    out.value = withRepeat(
      withTiming(1, { duration: 950, easing: Easing.bezier(0.6, 0, 0.3, 1) }),
      -1,
      true,
    );
    return () => cancelAnimation(out);
  }, [out, reduced]);
  const blade = useAnimatedStyle(() => ({
    transform: [{ translateX: (out.value - 1) * BLADE_WIDTH * 0.74 }],
  }));
  return (
    <View role="status" aria-label={t.thinking} style={styles.waiting}>
      <View style={styles.bladeSlot}>
        <Animated.Image source={BLADE} fadeDuration={0} style={[styles.blade, blade]} />
      </View>
      <Image source={CASE} fadeDuration={0} style={styles.waitingCase} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.surface },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingHorizontal: spacing(4),
    paddingBottom: spacing(3),
    backgroundColor: "#1a2b85",
  },
  headerCase: { width: 40, height: 40, marginHorizontal: 2 },
  headerTexts: { flex: 1 },
  title: { fontFamily: font.display, fontSize: 17, lineHeight: 23, color: "#ffffff" },
  subtitle: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 17,
    color: "rgba(255,255,255,0.75)",
  },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  closePressed: { backgroundColor: "rgba(255,255,255,0.15)" },
  list: { flex: 1 },
  thread: { padding: spacing(4), gap: spacing(3) },
  turn: { gap: spacing(2.5) },
  team: { flexDirection: "row", alignItems: "flex-end", gap: spacing(2), maxWidth: "94%" },
  case: { width: 28, height: 28 },
  bubble: { paddingVertical: spacing(2.5), paddingHorizontal: spacing(4), borderRadius: 18 },
  bubbleMine: {
    alignSelf: "flex-end",
    maxWidth: "85%",
    backgroundColor: colors.primary,
    borderBottomRightRadius: 6,
  },
  bubbleTeam: {
    flexShrink: 1,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: 6,
  },
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.foreground },
  bodyMine: { color: colors["primary-foreground"] },
  guide: { fontFamily: font.semibold, color: colors["primary-strong"] },
  draft: {
    gap: spacing(3),
    padding: spacing(4),
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(72,105,246,0.25)",
    backgroundColor: colors["primary-soft"],
  },
  draftHead: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  draftTitle: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  note: {
    fontFamily: font.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  answers: { gap: spacing(2) },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  chip: {
    minHeight: 40,
    paddingHorizontal: spacing(3.5),
    paddingVertical: spacing(1.5),
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(72,105,246,0.25)",
    backgroundColor: colors["primary-soft"],
    justifyContent: "center",
  },
  chipText: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["primary-strong"],
  },
  pressed: { opacity: 0.8 },
  link: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  waiting: { flexDirection: "row", alignItems: "center", height: 28 },
  waitingCase: { position: "absolute", left: 0, width: 28, height: 28 },
  bladeSlot: { marginLeft: 20, width: BLADE_WIDTH, height: 16, overflow: "hidden" },
  blade: { width: BLADE_WIDTH, height: 16 },
  footer: {
    gap: spacing(3),
    paddingHorizontal: spacing(4),
    paddingTop: spacing(3),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  bar: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  input: {
    flex: 1,
    height: 48,
    paddingHorizontal: spacing(4),
    // Android : sans marge verticale précisée, il remplace aussi celles des côtés par les siennes.
    paddingVertical: 0,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#fbfbfb",
    fontFamily: font.regular,
    fontSize: 16,
    color: colors.foreground,
  },
  send: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  sendOff: { opacity: 0.5 },
});
