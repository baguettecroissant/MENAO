import {
  agentCardLink,
  agentConfirmable,
  agentDay,
  agentDayBreak,
  agentFilesSentence,
  agentOpening,
  agentQuestionsLeft,
  agentTextParts,
  agentTime,
  agentWaitingFiles,
  frenchSpacing,
  minutesToTime,
  parisDateTime,
  parisToday,
  type AgentFile,
  type AgentMessage,
  type AgentOutgoing,
  type AgentStep,
  spaceButton,
} from "@menao/core";
import { router } from "expo-router";
import { ChevronLeft, ListChecks, Phone, Repeat, Settings, X } from "lucide-react-native";
import { Fragment, useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Keyboard,
  Linking,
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
import { takeAssistantQuestion } from "@/lib/agent-question";
import type { Agent } from "@/lib/agent";
import { agentRoute } from "@/lib/agent-route";
import { useAssistant } from "@/lib/assistant";
import { voiceIncluded } from "@/lib/assistant-voice";
import { signOut } from "@/lib/auth";
import { openBoard } from "@/lib/board-route";
import { hangUp, useCallDesk } from "@/lib/call-desk";
import { goBack } from "@/lib/navigation";
import { useBoard } from "@/lib/preparations";
import { KeyboardShift } from "@/ui/keyboard";
import { theme } from "@/ui/theme";
import { AssistantFace } from "./agent-bell";
import { AgentBrief, Chips } from "./agent-brief";
import { ActionCard } from "./agent-card";
import { AgentComposer } from "./agent-composer";
import { SentFiles } from "./agent-files";
import { AgentLinkButton, MAPS } from "./agent-link";
import { MissionSteps, Sources } from "./agent-mission";
import { AgentSettings } from "./agent-settings";
import { Habits } from "./habits";
import { ShortcutsHelp } from "./shortcuts-help";
import { TalkDock } from "./talk-dock";
import { VisitStory } from "./visit-story";

const t = fr.proAgent;
/** Mois épuisé, session fermée : redemander ne change rien. */
const NO_RETRY: ReadonlySet<string> = new Set([
  "quota",
  "forbidden",
  // La demande est revenue dans la saisie, avec ses pièces.
  "fichier",
  "fichier_lourd",
]);
/** Session fermée depuis un autre appareil : on repart de la connexion. */
async function signInAgain() {
  await signOut().catch(() => undefined);
  router.replace("/connexion");
}
const { colors, font, spacing } = theme;

/** Ce que demande l'artisan : bulle bleu nuit, à droite. */
function Asked({ text, files = [] }: { text: string; files?: readonly AgentFile[] | undefined }) {
  return (
    <>
      {files.length > 0 ? <SentFiles files={files} /> : null}
      {files.length > 0 && text === agentFilesSentence(files) ? null : (
        <View accessible aria-label={`${t.you} : ${text}`} style={[styles.bubble, styles.mine]}>
          <Text style={styles.mineText}>{text}</Text>
        </View>
      )}
    </>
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
      <AssistantFace size={30} working />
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
  // Un écran déjà ouvert depuis une carte ne se propose pas deux fois.
  const onCards = message.actions.map((card) => {
    const link = agentCardLink(card);
    return link && agentRoute(link, MAPS);
  });
  const links = (message.result?.ouvrir ?? []).flatMap((link) => {
    const href = agentRoute(link, MAPS);
    return href && !onCards.includes(href) ? [{ ...link, href }] : [];
  });
  return (
    <View style={styles.reply}>
      <MissionSteps steps={message.mission ?? []} />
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
      <Sources list={message.result?.sources ?? []} />
      {links.length > 0 ? (
        <View style={styles.links}>
          {links.map(({ ecran, href, titre }) => (
            <AgentLinkButton
              key={href}
              href={href}
              label={t.open[ecran] ?? spaceButton(ecran) ?? ""}
              title={titre}
            />
          ))}
        </View>
      ) : null}
      {last && !agent.working && !failed ? (
        <Chips items={message.result?.suggestions ?? []} onPick={onAsk} />
      ) : null}
    </View>
  );
}

/** D'où vient ce qu'elle dit sans qu'on lui ait rien demandé : un appel, ou une habitude (F-510). */
function Origin({ message, before }: { message: AgentMessage; before: AgentMessage | undefined }) {
  const call = message.appel && message.appel !== before?.appel;
  if (!message.habitude && !call) return null;
  const Icon = message.habitude ? Repeat : Phone;
  const time = minutesToTime(parisDateTime(new Date(message.created_at)).minutes);
  return (
    <View style={styles.origin}>
      <Icon size={16} color={colors["muted-foreground"]} />
      <Text style={styles.originText}>
        {frenchSpacing(
          message.habitude ? t.habits.from(message.habitude) : t.call.spoken(agentTime(time)),
        )}
      </Text>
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
        <Origin message={m} before={list[at - 1]} />
        {m.role === "artisan" ? (
          <Asked text={m.content} files={m.fichiers} />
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

/** À la place de la discussion ; habitudes et raccourcis s'ouvrent depuis ses réglages et y reviennent. */
export type AgentAside = "visite" | "reglages" | "habitudes" | "raccourcis" | null;

/**
 * Discussion avec l'assistante (F-427, ADR 0595), en plein écran, la même que sur le site : point du
 * jour à l'ouverture, réponses au fil de l'eau, gestes faits ou à confirmer. `chantierId` : le
 * chantier affiché quand on l'a appelée. `speak` : elle écoute dès l'ouverture. Pendant un appel
 * (F-510), il n'y a qu'à parler, écrire ou raccrocher.
 */
export function AgentScreen({
  agent,
  chantierId,
  speak,
  talk,
  start,
  example,
}: {
  agent: Agent;
  chantierId: string | undefined;
  speak: boolean;
  /** Ouvert pour se parler (F-485) ; une autre valeur : il le redemande (F-510). */
  talk: string | undefined;
  /** Ouvert pour raconter une visite, sur ses réglages ou sur ses habitudes. */
  start: AgentAside;
  example: boolean;
}) {
  const who = useAssistant();
  const { call } = useCallDesk();
  const [aside, setAside] = useState<AgentAside>(call ? null : start);
  // Discussion déjà ouverte : un lien vers ses réglages ou ses habitudes les ouvre aussi.
  const [asked, setAsked] = useState(start);
  if (asked !== start) {
    setAsked(start);
    if (start) setAside(start);
  }
  // Discussion déjà ouverte : il veut lui parler, la discussion revient.
  const [heard, setHeard] = useState({ speak, talk });
  if (heard.speak !== speak || heard.talk !== talk) {
    setHeard({ speak, talk });
    if (speak || talk) setAside(null);
  }
  if (call && aside) setAside(null);
  const fromSettings = aside === "habitudes" || aside === "raccourcis";
  const board = useBoard();
  // Écran quitté d'un geste : elle raccroche.
  const left = useEffectEvent(() => void hangUp(false, agent.reload));
  useEffect(() => () => left(), []);
  const close = () => {
    void hangUp(false, agent.reload);
    goBack();
  };
  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View style={styles.header}>
        {aside ? (
          <>
            <HeaderButton
              label={fromSettings ? t.habits.back : t.memory.back}
              onPress={() => setAside(fromSettings ? "reglages" : null)}
            >
              <ChevronLeft size={25} strokeWidth={2.2} color={colors.foreground} />
            </HeaderButton>
            <Text role="heading" numberOfLines={1} style={[styles.name, styles.fill]}>
              {aside === "visite"
                ? t.visit.action
                : aside === "habitudes"
                  ? t.habits.title
                  : aside === "raccourcis"
                    ? t.shortcuts.short
                    : t.memory.open(who.name)}
            </Text>
          </>
        ) : (
          <>
            {/* Son portrait et son prénom ouvrent ses réglages, comme la roue. */}
            <Pressable
              role="button"
              aria-label={call ? who.name : `${who.name}, ${t.memory.open(who.name)}`}
              disabled={!!call}
              onPress={() => setAside("reglages")}
              style={({ pressed }) => [styles.who, pressed && styles.headerPressed]}
            >
              <View style={styles.bell}>
                <AssistantFace size={42} />
              </View>
              <View style={styles.fill}>
                <Text style={styles.name}>{who.name}</Text>
                <Text style={styles.role}>{who.Votre}</Text>
              </View>
            </Pressable>
            {board && !call ? (
              <HeaderButton
                label={t.board.journal(who.name)}
                onPress={() => openBoard("journal", { chantier: chantierId, replace: true })}
              >
                <ListChecks size={21} color={colors["muted-foreground"]} />
              </HeaderButton>
            ) : null}
            {call ? null : (
              <HeaderButton label={t.memory.open(who.name)} onPress={() => setAside("reglages")}>
                <Settings size={21} color={colors["muted-foreground"]} />
              </HeaderButton>
            )}
          </>
        )}
        <HeaderButton label={call ? t.call.hangUp : t.close} onPress={close}>
          <X size={22} color={colors["muted-foreground"]} />
        </HeaderButton>
      </View>
      {/* Posé juste sous l'en-tête : c'est de là que se mesure la place prise par le clavier. */}
      <KeyboardShift style={styles.page}>
        {aside === "habitudes" ? (
          <Habits onNone={() => setAside("reglages")} />
        ) : aside === "raccourcis" ? (
          <ShortcutsHelp />
        ) : aside === "reglages" ? (
          <AgentSettings
            agent={agent}
            onCleared={() => setAside(null)}
            onHabits={() => setAside("habitudes")}
            onShortcuts={() => setAside("raccourcis")}
          />
        ) : aside === "visite" && agent.thread ? (
          <VisitStory
            source={agent.source}
            onGive={(request) => {
              setAside(null);
              void agent.ask(request);
            }}
          />
        ) : agent.thread ? (
          <Discussion
            key={talk}
            agent={agent}
            chantierId={chantierId}
            speak={speak}
            talk={!!talk}
            example={example}
            onClose={close}
          />
        ) : null}
      </KeyboardShift>
    </SafeAreaView>
  );
}

function Discussion({
  agent,
  chantierId,
  speak,
  talk,
  example,
  onClose,
}: {
  agent: Agent;
  chantierId: string | undefined;
  speak: boolean;
  talk: boolean;
  example: boolean;
  onClose: () => void;
}) {
  const { call } = useCallDesk();
  const [talking, setTalking] = useState(talk || !!call);
  // L'appel commence ou se termine : la discussion reste, la saisie revient.
  const [calling, setCalling] = useState(!!call);
  if (calling !== !!call) {
    setCalling(!!call);
    setTalking(!!call);
  }
  const { name } = useAssistant();
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewInstance>(null);
  // Le bas de la discussion reste sous les yeux, sauf si l'on est remonté lire plus haut.
  const follow = useRef(true);
  const toEnd = () => {
    if (follow.current) scrollRef.current?.scrollToEnd({ animated: false });
  };
  const left = agentQuestionsLeft(agent.thread);
  const messages = agent.thread?.messages ?? [];
  const last = messages.at(-1);
  // Messages déjà là à l'ouverture : le point du jour vient après eux, avant la suite.
  const [opened] = useState(() => agentOpening(agent));
  const before = opened.brief ? messages.filter((m) => opened.known.has(m.id)) : [];
  const after = opened.brief ? messages.filter((m) => !opened.known.has(m.id)) : messages;

  const ask = (text: string, files?: readonly AgentOutgoing[]) => {
    follow.current = true;
    void agent.ask(text, chantierId, files);
  };

  // Question venue d'un autre écran (F-486) : posée une fois, à l'ouverture.
  const askNow = useRef(ask);
  useEffect(() => {
    if (!example) void voiceIncluded();
  }, [example]);
  useEffect(() => {
    const question = example ? null : takeAssistantQuestion();
    if (question) askNow.current(question);
  }, [example]);

  // VoiceOver : la réponse est lue dès qu'elle est là.
  const answer = !agent.working && last && !opened.known.has(last.id) ? last.content : null;
  useEffect(() => {
    // Conversation parlée : sa voix suffit.
    if (answer && !talking) AccessibilityInfo.announceForAccessibility(answer);
  }, [answer, talking]);

  const { failure } = agent;
  return (
    <>
      <ScrollView
        ref={scrollRef}
        aria-label={t.conversation(name)}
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
        {agent.saying ? (
          <Said text={agent.saying} />
        ) : agent.working ? (
          <Working step={agent.step} />
        ) : null}
        {agent.waiting ? (
          <Asked text={agent.waiting} files={agentWaitingFiles(agent.waitingFiles)} />
        ) : null}
        {failure && failure.messageId === null ? (
          <>
            <Asked text={failure.question} files={agentWaitingFiles(failure.files)} />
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
              onPress={() => ask(failure.question, failure.files)}
            />
          </View>
        ) : null}
      </ScrollView>
      {example ? (
        <Text style={[styles.note, { paddingBottom: insets.bottom + spacing(3) }]}>
          {t.example}
        </Text>
      ) : talking ? (
        <TalkDock
          key={call?.id}
          agent={agent}
          call={call}
          ask={(text) => {
            follow.current = true;
            return agent.ask(text, chantierId, undefined, true, call?.id);
          }}
          stepText={stepText}
          onWrite={() => {
            if (call) void hangUp(true, agent.reload);
            else setTalking(false);
          }}
          onEnd={onClose}
          // Il ne répond plus : le reste s'écrit, la discussion reste ouverte.
          onBye={(quiet) => (quiet ? void hangUp(true, agent.reload) : onClose())}
        />
      ) : (
        <>
          {left ? (
            <Text accessibilityLiveRegion="polite" style={styles.left}>
              {t.questionsLeft(left.remaining)}
            </Text>
          ) : null}
          <AgentComposer
            agent={agent}
            onAsk={ask}
            speak={speak}
            onTalk={() => {
              Keyboard.dismiss();
              setTalking(true);
            }}
          />
        </>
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
  who: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", borderRadius: 30 },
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
  mine: { alignSelf: "flex-end", borderBottomRightRadius: 6, backgroundColor: colors.ink },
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
  pressed: { opacity: 0.7 },
  day: {
    alignSelf: "center",
    paddingTop: spacing(1),
    fontFamily: font.semibold,
    fontSize: 12,
    color: colors["muted-foreground"],
  },
  origin: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    marginBottom: -spacing(1),
    paddingTop: spacing(1),
  },
  originText: {
    flexShrink: 1,
    fontFamily: font.semibold,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  retry: { alignSelf: "flex-start", minWidth: 130 },
  left: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(5),
    paddingVertical: spacing(2),
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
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
