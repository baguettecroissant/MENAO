import {
  agentConfirmable,
  agentDay,
  agentDayBreak,
  agentOpening,
  agentTextParts,
  parisToday,
  type AgentMessage,
  type AgentStep,
} from "@menao/core";
import { router, type Href } from "expo-router";
import { ArrowRight, BookmarkCheck, ChevronLeft, X } from "lucide-react-native";
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from "react-native";
import Animated, { FadeIn, FadeInDown, ReduceMotion } from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { capitalize, FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import type { Agent } from "@/lib/agent";
import { agentRoute } from "@/lib/agent-route";
import { signOut } from "@/lib/auth";
import { goBack } from "@/lib/navigation";
import { KeyboardShift } from "@/ui/keyboard";
import { theme } from "@/ui/theme";
import { ManonFace } from "./agent-bell";
import { AgentBrief, Chips } from "./agent-brief";
import { ActionCard } from "./agent-card";
import { AgentComposer } from "./agent-composer";
import { AgentMemory } from "./agent-memory";

const t = fr.proAgent;
/** Mois épuisé, session fermée : redemander ne change rien. */
const NO_RETRY: ReadonlySet<string> = new Set(["quota", "forbidden"]);
/** Session fermée depuis un autre appareil : on repart de la connexion. */
async function signInAgain() {
  await signOut().catch(() => undefined);
  router.replace("/connexion");
}
const { colors, font, radius, spacing } = theme;

const MAPS = Platform.OS === "ios" ? "apple" : "google";

/**
 * Un onglet se retrouve dessous ; un écran s'ouvre par-dessus, et Retour ramène à la discussion ;
 * un itinéraire part dans la carte du téléphone.
 */
const openScreen = (href: string) =>
  href.startsWith("https:")
    ? void Linking.openURL(href).catch(() => undefined)
    : /^\/pro(?:\/|$|\?)/.test(href)
      ? router.dismissTo(href as Href)
      : router.push(href as Href);

/** Ce que demande l'artisan : bulle bleu nuit, à droite. */
function Asked({ text }: { text: string }) {
  return (
    <View accessible aria-label={`${t.you} : ${text}`} style={[styles.bubble, styles.mine]}>
      <Text style={styles.mineText}>{text}</Text>
    </View>
  );
}

/** Ce que répond l'assistante, numéros de téléphone à toucher. */
function Said({ text }: { text: string }) {
  return (
    <Animated.View
      entering={FadeIn.duration(200).reduceMotion(ReduceMotion.System)}
      style={[styles.bubble, styles.theirs]}
    >
      <Text selectable style={styles.theirsText}>
        {agentTextParts(text).map(({ text: part, phone }, at) =>
          phone ? (
            <Text
              key={at}
              role="link"
              onPress={() => void Linking.openURL(`tel:${phone}`).catch(() => undefined)}
              style={styles.phone}
            >
              {part}
            </Text>
          ) : (
            part
          ),
        )}
      </Text>
    </Animated.View>
  );
}

function stepText(step: AgentStep | null): string {
  if (!step) return t.steps.start as string;
  const label = t.steps[step.outil];
  if (typeof label === "function") return label(step.sujet);
  return label ?? step.sujet ?? (t.steps.start as string);
}

/** Son portrait s'anime pendant qu'elle travaille, avec ce qu'elle est en train de faire. */
function Working({ step }: { step: AgentStep | null }) {
  const text = stepText(step);
  return (
    <View role="status" style={styles.working}>
      <ManonFace size={30} working />
      <Animated.View
        key={text}
        entering={FadeInDown.duration(200).reduceMotion(ReduceMotion.System)}
        style={styles.fill}
      >
        <Text numberOfLines={2} style={styles.step}>
          {text}
        </Text>
      </Animated.View>
    </View>
  );
}

type Ask = (text: string) => void;

function Reply({
  message,
  agent,
  last,
  onAsk,
}: {
  message: AgentMessage;
  agent: Agent;
  last: boolean;
  onAsk: Ask;
}) {
  const [busy, setBusy] = useState(false);
  const failed = message.status === "echec";
  const text = failed
    ? t.failures[agent.failure?.messageId === message.id ? agent.failure.kind : "error"]
    : message.content;
  const waiting = agentConfirmable(message, agent.textOf);
  const links = (message.result?.ouvrir ?? []).flatMap((link) => {
    const href = agentRoute(link, MAPS);
    return href ? [{ ...link, href }] : [];
  });
  return (
    <View style={styles.reply}>
      {message.actions.map((card) => (
        <ActionCard key={`${card.id}-${card.status}`} card={card} agent={agent} />
      ))}
      {waiting.length > 1 ? (
        <FicheButton
          label={t.card.all(waiting.length)}
          variant="dark"
          disabled={busy}
          onPress={async () => {
            setBusy(true);
            for (const card of waiting) await agent.run(card);
            setBusy(false);
          }}
        />
      ) : null}
      {text ? <Said text={text} /> : null}
      {links.length > 0 ? (
        <View style={styles.links}>
          {links.map(({ ecran, href, titre }) => (
            <Pressable
              key={href}
              role="link"
              aria-label={[t.open[ecran], titre].filter(Boolean).join(", ")}
              onPress={() => openScreen(href)}
              style={({ pressed }) => [styles.link, pressed && styles.pressed]}
            >
              <Text style={styles.linkText}>{t.open[ecran]}</Text>
              <ArrowRight size={16} color={colors.foreground} />
            </Pressable>
          ))}
        </View>
      ) : null}
      {last && !agent.working && !failed ? (
        <Chips items={message.result?.suggestions ?? []} onPick={onAsk} />
      ) : null}
    </View>
  );
}

/** Messages, avec le jour quand il change. */
function Messages({
  list,
  agent,
  lastId,
  onAsk,
}: {
  list: readonly AgentMessage[];
  agent: Agent;
  lastId: string | undefined;
  onAsk: Ask;
}) {
  const today = parisToday();
  return list.map((m, at) => {
    const day = agentDayBreak(list, at);
    return (
      <Fragment key={m.id}>
        {day ? (
          <Text style={styles.day}>
            {day === today ? t.today : capitalize(agentDay(day, today))}
          </Text>
        ) : null}
        {m.role === "artisan" ? (
          <Asked text={m.content} />
        ) : (
          <Reply message={m} agent={agent} last={m.id === lastId} onAsk={onAsk} />
        )}
      </Fragment>
    );
  });
}

function HeaderButton({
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
      style={({ pressed }) => [styles.headerButton, pressed && styles.headerPressed]}
    >
      {children}
    </Pressable>
  );
}

/**
 * Discussion avec l'assistante (F-427, ADR 0595), en plein écran, la même que sur le site : point du
 * jour à l'ouverture, réponses au fil de l'eau, gestes faits ou à confirmer. `chantierId` : le
 * chantier affiché quand on l'a appelée. `speak` : elle écoute dès l'ouverture.
 */
export function AgentScreen({
  agent,
  chantierId,
  speak,
  example,
}: {
  agent: Agent;
  chantierId: string | undefined;
  speak: boolean;
  example: boolean;
}) {
  const [memory, setMemory] = useState(false);
  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        {memory ? (
          <>
            <HeaderButton label={t.memory.back} onPress={() => setMemory(false)}>
              <ChevronLeft size={25} strokeWidth={2.2} color={colors.foreground} />
            </HeaderButton>
            <Text role="heading" numberOfLines={1} style={[styles.name, styles.fill]}>
              {t.memory.open}
            </Text>
          </>
        ) : (
          <>
            <View style={styles.bell}>
              <ManonFace size={42} />
            </View>
            <View style={styles.fill}>
              <Text role="heading" style={styles.name}>
                {t.name}
              </Text>
              <Text style={styles.role}>{t.role}</Text>
            </View>
            <HeaderButton label={t.memory.open} onPress={() => setMemory(true)}>
              <BookmarkCheck size={21} color={colors["muted-foreground"]} />
            </HeaderButton>
          </>
        )}
        <HeaderButton label={t.close} onPress={goBack}>
          <X size={22} color={colors["muted-foreground"]} />
        </HeaderButton>
      </View>
      {/* Posé juste sous l'en-tête : c'est de là que se mesure la place prise par le clavier. */}
      <KeyboardShift style={styles.page}>
        {memory ? (
          <AgentMemory agent={agent} onCleared={() => setMemory(false)} />
        ) : agent.thread ? (
          <Discussion agent={agent} chantierId={chantierId} speak={speak} example={example} />
        ) : null}
      </KeyboardShift>
    </SafeAreaView>
  );
}

function Discussion({
  agent,
  chantierId,
  speak,
  example,
}: {
  agent: Agent;
  chantierId: string | undefined;
  speak: boolean;
  example: boolean;
}) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Le bas de la discussion reste sous les yeux, sauf si l'on est remonté lire plus haut.
  const follow = useRef(true);
  const toEnd = () => {
    if (follow.current) scrollRef.current?.scrollToEnd({ animated: false });
  };
  const messages = agent.thread?.messages ?? [];
  const last = messages.at(-1);
  // Messages déjà là à l'ouverture : le point du jour vient après eux, avant la suite.
  const [opened] = useState(() => agentOpening(agent));
  const before = opened.brief ? messages.filter((m) => opened.known.has(m.id)) : [];
  const after = opened.brief ? messages.filter((m) => !opened.known.has(m.id)) : messages;

  const ask = (text: string) => {
    follow.current = true;
    void agent.ask(text, chantierId);
  };

  // VoiceOver : la réponse est lue dès qu'elle est là.
  const answer = !agent.working && last && !opened.known.has(last.id) ? last.content : null;
  useEffect(() => {
    if (answer) AccessibilityInfo.announceForAccessibility(answer);
  }, [answer]);

  const { failure } = agent;
  return (
    <>
      <ScrollView
        ref={scrollRef}
        aria-label={t.conversation}
        contentContainerStyle={styles.thread}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        scrollEventThrottle={64}
        onScroll={({ nativeEvent: e }) => {
          follow.current =
            e.contentOffset.y + e.layoutMeasurement.height >= e.contentSize.height - 120;
        }}
        onContentSizeChange={toEnd}
        // Clavier ouvert, message d'erreur : la hauteur n'est à jour qu'à l'image suivante.
        onLayout={() => requestAnimationFrame(toEnd)}
      >
        <Messages list={before} lastId={undefined} agent={agent} onAsk={ask} />
        {opened.brief ? (
          <View style={before.length > 0 ? styles.briefAfter : null}>
            <AgentBrief onAsk={after.length > 0 ? null : ask} />
          </View>
        ) : null}
        <Messages list={after} lastId={last?.id} agent={agent} onAsk={ask} />
        {agent.working ? <Working step={agent.step} /> : null}
        {agent.waiting ? <Asked text={agent.waiting} /> : null}
        {failure && failure.messageId === null ? (
          <>
            <Asked text={failure.question} />
            <Said text={t.failures[failure.kind] ?? ""} />
          </>
        ) : null}
        {failure?.kind === "forbidden" && !agent.working ? (
          <View style={styles.retry}>
            <FicheButton label={t.signIn} onPress={() => void signInAgain()} />
          </View>
        ) : null}
        {failure && !agent.working && !NO_RETRY.has(failure.kind) ? (
          <View style={styles.retry}>
            <FicheButton
              label={t.retry}
              variant="secondary"
              onPress={() => ask(failure.question)}
            />
          </View>
        ) : null}
      </ScrollView>
      {example ? (
        <Text style={[styles.note, { paddingBottom: insets.bottom + spacing(3) }]}>
          {t.example}
        </Text>
      ) : (
        <AgentComposer agent={agent} onAsk={ask} speak={speak} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.surface },
  fill: { flex: 1, minWidth: 0 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 60,
    paddingHorizontal: spacing(1.5),
    paddingBottom: spacing(1.5),
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  bell: { paddingLeft: spacing(2), paddingRight: spacing(2.5) },
  name: { fontFamily: font.bold, fontSize: 17, lineHeight: 22, color: colors.foreground },
  role: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  headerButton: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    borderRadius: theme.touchTarget / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  headerPressed: { backgroundColor: colors["primary-soft"] },
  page: { backgroundColor: colors.background },
  thread: {
    flexGrow: 1,
    justifyContent: "flex-end",
    gap: spacing(3),
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(5),
  },
  briefAfter: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: spacing(2),
    paddingTop: spacing(5),
  },
  bubble: { maxWidth: "90%", borderRadius: 18, paddingHorizontal: spacing(4), paddingVertical: 11 },
  mine: { alignSelf: "flex-end", borderBottomRightRadius: 6, backgroundColor: colors.foreground },
  mineText: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors["primary-foreground"],
  },
  theirs: {
    alignSelf: "flex-start",
    borderBottomLeftRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  theirsText: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.foreground },
  phone: { fontFamily: font.semibold, color: colors["primary-strong"] },
  working: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    paddingVertical: spacing(1),
  },
  step: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
  },
  reply: { gap: spacing(2.5) },
  links: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    minHeight: theme.touchTarget,
    paddingHorizontal: spacing(4),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  linkText: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  pressed: { opacity: 0.7 },
  day: {
    alignSelf: "center",
    paddingTop: spacing(1),
    fontFamily: font.semibold,
    fontSize: 12,
    color: colors["muted-foreground"],
  },
  retry: { alignSelf: "flex-start", minWidth: 130 },
  note: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(5),
    paddingTop: spacing(3),
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
});
