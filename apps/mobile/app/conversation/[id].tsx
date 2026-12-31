import {
  followThread,
  isExampleId,
  loadThreadUntil,
  parseMessageTarget,
  prependPage,
  type MessageThread,
} from "@menao/core";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { ArrowDown, ChevronLeft, Ellipsis, Phone } from "lucide-react-native";
import { Fragment, useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type ScrollViewInstance,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar } from "@/components/avatar";
import { BlockSheet, LockedNotice } from "@/components/messages/block";
import { Composer } from "@/components/messages/composer";
import { MessageBubble } from "@/components/messages/message-bubble";
import { QuoteInThread } from "@/components/messages/quote-in-thread";
import { PushDeniedNotice } from "@/components/push-prompt";
import { DetailSkeleton } from "@/components/skeletons";
import { AgentBell } from "@/components/pro/agent/agent-bell";
import { TopBar } from "@/components/top-bar";
import { fr } from "@/i18n/fr";
import {
  conversationScreenKey,
  loadConversation,
  loadOlderMessages,
  markConversationRead,
  sendMessage,
  subscribeToConversation,
  type ConversationMessage,
} from "@/lib/messages";
import { goBack } from "@/lib/navigation";
import { setVisibleConversation } from "@/lib/push";
import { useSession } from "@/lib/session";
import { useAgentAvailable } from "@/lib/agent";
import { useUnread } from "@/lib/unread";
import { useFocusData } from "@/lib/use-focus-data";
import { readScreenPreview } from "@/lib/screen-cache";
import { uploadId } from "@/lib/uploads";
import { Notice, Screen, Tappable, toast } from "@/ui";
import { KeyboardShift } from "@/ui/keyboard";
import { useInk } from "@/ui/ink";
import { theme } from "@/ui/theme";
import { useScreenEdges } from "@/ui/top-edge";
import { ExampleLock } from "@/components/examples";
import { BlueWash } from "@/components/client-space-kit";

const t = fr.messages;
const { colors, font, radius, spacing } = theme;

/**
 * Conversation d'un chantier entre le client et son artisan (F-40), comme sur le site : messages du
 * plus ancien au plus récent, mis à jour en temps réel tant que l'écran est affiché, marqués lus
 * à l'affichage. Lecture seule si le chantier est annulé ou le devis refusé. Refonte « Nette »
 * (lot 4) : en-tête blanc (retour, avatar, nom, « Chantier › », « Appeler » si le numéro est
 * connu), fil sur fond crème, barre d'écriture en bas. Les messages déjà vus restent dans le fil, et
 * la recherche l'ouvre au message trouvé (`message`, F-491).
 */
export default function ConversationScreen() {
  const { id, message } = useLocalSearchParams<{ id: string; message?: string }>();
  const { refresh } = useUnread();
  const edges = useScreenEdges();
  const artisan = useSession().space === "artisan";
  const agentHere = useAgentAvailable();
  const load = useCallback(() => loadConversation(id, artisan), [id, artisan]);
  const [conversation, reload] = useFocusData(load, undefined, conversationScreenKey(id));
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [sending, setSending] = useState<{ id: string; body: string; photo?: string }[]>([]);
  // Tout ce qui a été vu : la conversation relue s'y ajoute, les pages anciennes (F-330) aussi.
  const [page, setPage] = useState(conversation);
  const [thread, setThread] = useState<MessageThread<ConversationMessage> | null>(() =>
    conversation ? toThread(conversation) : null,
  );
  if (conversation !== page) {
    setPage(conversation);
    if (conversation) {
      const next = toThread(conversation);
      setThread((seen) => (seen ? followThread(seen, next) : next));
    }
  }
  const [olderState, setOlderState] = useState<"idle" | "loading" | "failed">("idle");
  // Message trouvé par la recherche : le fil s'y rend et le montre un instant.
  const [seeking, setSeeking] = useState(false);
  const [aim, setAim] = useState<string | null>(null);
  const positions = useRef(new Map<string, number>());
  // Bloquer la personne, ou la débloquer (F-344).
  const [blocking, setBlocking] = useState(false);
  const messages = thread?.messages ?? [];
  const canLoadOlder = thread?.hasOlder ?? false;
  const baseQuote = conversation?.quote ?? null;
  // Place du devis dans le fil, pages anciennes comprises (exemples : messages sans date).
  const quoteAt = messages.some((m) => m.at) ? baseQuote?.at : null;
  const quote =
    baseQuote && quoteAt
      ? { ...baseQuote, position: messages.filter((m) => (m.at ?? "") <= quoteAt).length }
      : baseQuote;
  // Défilement (F-330) : en bas à l'ouverture et à l'envoi ; sinon une pastille signale le nouveau.
  const nearBottom = useRef(true);
  const followEnd = useRef(true);
  const seenLast = useRef<string | null>(null);
  const [newBelow, setNewBelow] = useState(false);
  const ink = useInk();
  // Le client ouvre le devis pour le lire et le signer ; l'artisan retrouve la fiche du chantier.
  const quoteClient = conversation?.chantierPath.startsWith("/chantier/") ?? false;
  const quoteHref =
    conversation && quote
      ? quoteClient
        ? (`/devis/${quote.id}` as const)
        : conversation.chantierPath
      : null;
  const lastId = messages.at(-1)?.id ?? null;
  const lastMine = messages.at(-1)?.mine ?? false;
  const lastReadMine = [...messages].reverse().find((m) => m.mine && m.read)?.id ?? null;

  // Temps réel : seulement tant que la conversation est affichée (F-40).
  useFocusEffect(
    useCallback(
      () =>
        subscribeToConversation(id, () => {
          void reload();
        }),
      [id, reload],
    ),
  );

  // Conversation à l'écran : ses nouveaux messages n'y sonnent pas (ADR 0201).
  useFocusEffect(
    useCallback(() => {
      setVisibleConversation(id);
      return () => setVisibleConversation(null);
    }, [id]),
  );

  // Messages affichés : ceux de l'artisan sont lus, les pastilles sont relues.
  useEffect(() => {
    if (lastId) markConversationRead(id).then(refresh);
  }, [id, lastId, refresh]);

  // Nouveau dernier message : le fil suit s'il était en bas, sinon la pastille s'affiche.
  useEffect(() => {
    if (!lastId || lastId === seenLast.current) return;
    const first = seenLast.current === null;
    seenLast.current = lastId;
    if (first || nearBottom.current || lastMine) followEnd.current = true;
    else setNewBelow(true);
  }, [lastId, lastMine]);

  const showEnd = () => {
    if (followEnd.current) scrollRef.current?.scrollToEnd({ animated: false });
  };
  const showOlder = async () => {
    const first = messages.find((m) => m.at);
    if (!first?.at || olderState === "loading") return;
    setOlderState("loading");
    const older = await loadOlderMessages(id, first.at);
    if (!older) {
      setOlderState("failed");
      return;
    }
    followEnd.current = false;
    setThread((seen) => seen && prependPage(seen, older));
    setOlderState("idle");
  };

  const showAimed = (key: string) => {
    const y = positions.current.get(key);
    if (y !== undefined) {
      scrollRef.current?.scrollTo({ y: Math.max(0, y - AIM_OFFSET), animated: false });
    }
  };
  /** Va au message trouvé : pages lues jusqu'à sa date, puis fil arrêté sur lui. */
  const seek = useEffectEvent(async (value: string) => {
    router.setParams({ message: undefined });
    const target = parseMessageTarget(value);
    if (!target || !thread) return;
    followEnd.current = false;
    nearBottom.current = false;
    setSeeking(true);
    const { older, found, failed } = await loadThreadUntil(thread, target, (before) =>
      loadOlderMessages(id, before),
    );
    setSeeking(false);
    if (older) setThread((seen) => seen && prependPage(seen, older));
    if (found) setAim(target.id);
    else toast.error(failed ? t.olderFailed : t.seekMissing);
  });
  const ready = thread !== null;
  const sought = useRef<string | null>(null);
  useEffect(() => {
    if (!ready || !message || sought.current === message) return;
    sought.current = message;
    void seek(message);
  }, [ready, message]);
  const aimAt = useEffectEvent(showAimed);
  useEffect(() => {
    if (!aim) return;
    // Déjà dans le fil, ou posé juste après avec les pages anciennes (`onLayout`).
    aimAt(aim);
    const again = setTimeout(() => aimAt(aim), 400);
    const off = setTimeout(() => setAim(null), 3000);
    return () => {
      clearTimeout(again);
      clearTimeout(off);
    };
  }, [aim]);

  if (conversation === undefined) {
    return <DetailSkeleton preview={readScreenPreview(conversationScreenKey(id))} />;
  }
  if (conversation === null) {
    return (
      <Screen onRefresh={reload} header={<TopBar />}>
        <Notice tone="error">{t.notFound}</Notice>
      </Screen>
    );
  }

  const phone = conversation.phone;
  const { block, lock } = conversation;
  return (
    <SafeAreaView style={styles.safe} edges={edges}>
      <BlueWash />
      <View style={styles.header}>
        <View style={styles.person}>
          <Pressable
            role="button"
            aria-label={fr.nav.back}
            onPress={goBack}
            hitSlop={8}
            style={({ pressed }) => [styles.back, pressed && styles.backPressed]}
          >
            <ChevronLeft size={26} strokeWidth={2.2} color={colors.foreground} />
          </Pressable>
          {/* Avec le portrait de l'assistante, la place va au nom et au chantier. */}
          {agentHere ? null : (
            <Avatar url={conversation.avatarUrl} name={conversation.otherName} size={42} initials />
          )}
          <View style={styles.personText}>
            <Text role="heading" style={styles.name} numberOfLines={1}>
              {conversation.otherName}
            </Text>
            <Pressable
              role="link"
              aria-label={`${conversation.title}, ${t.seeChantier}`}
              hitSlop={8}
              onPress={() => router.push(conversation.chantierPath)}
            >
              <Text style={styles.chantier} numberOfLines={1}>
                {`${conversation.title} ›`}
              </Text>
            </Pressable>
          </View>
          {phone ? (
            <ExampleLock locked={isExampleId(id)}>
              <Tappable
                role="button"
                aria-label={t.call(conversation.otherName)}
                onPress={() => Linking.openURL(`tel:${phone}`)}
                style={styles.call}
              >
                <Phone size={20} color={colors.foreground} />
              </Tappable>
            </ExampleLock>
          ) : null}
          {block.canBlock ? (
            <Tappable
              role="button"
              aria-label={t.block.menu}
              onPress={() => setBlocking(true)}
              style={styles.call}
            >
              <Ellipsis size={20} color={colors.foreground} />
            </Tappable>
          ) : null}
          <AgentBell />
        </View>
        <PushDeniedNotice />
      </View>
      <KeyboardShift style={styles.thread}>
        <ScrollView
          ref={scrollRef}
          aria-label={t.conversation(conversation.otherName)}
          contentContainerStyle={styles.messages}
          keyboardShouldPersistTaps="handled"
          // Page précédente ajoutée en haut : le message lu reste à sa place.
          maintainVisibleContentPosition={{ minIndexForVisible: 0 }}
          scrollEventThrottle={64}
          onScroll={({ nativeEvent: e }) => {
            nearBottom.current =
              e.contentOffset.y + e.layoutMeasurement.height >= e.contentSize.height - 120;
            if (nearBottom.current) setNewBelow(false);
          }}
          onContentSizeChange={showEnd}
          // Clavier ouvert : le message auquel on répond reste visible juste au-dessus du champ (la
          // hauteur n'est à jour qu'à l'image suivante). Remonté dans le fil, on y reste.
          onLayout={() => requestAnimationFrame(showEnd)}
          onMomentumScrollEnd={() => {
            followEnd.current = nearBottom.current;
          }}
          onScrollEndDrag={() => {
            followEnd.current = nearBottom.current;
          }}
        >
          {canLoadOlder && !isExampleId(id) ? (
            <View style={styles.olderBox}>
              <Tappable
                role="button"
                onPress={() => void showOlder()}
                disabled={olderState === "loading"}
                style={styles.older}
              >
                <Text style={styles.olderText}>
                  {olderState === "loading" ? t.olderLoading : t.older}
                </Text>
              </Tappable>
              {olderState === "failed" ? (
                <Text style={styles.olderFailed}>{t.olderFailed}</Text>
              ) : null}
            </View>
          ) : null}
          {messages.length === 0 && !quote ? (
            <Text style={styles.empty}>{t.noMessages(conversation.otherName)}</Text>
          ) : (
            messages.map((m, i) => (
              <Fragment key={m.id}>
                {/* Devis à sa place dans le fil, comme sur le site (F-263). */}
                {quote && quote.position === i ? (
                  <QuoteInThread quote={quote} href={quoteHref} client={quoteClient} />
                ) : null}
                {i === 0 || messages[i - 1]?.day !== m.day ? (
                  <Text style={styles.day}>{m.day}</Text>
                ) : null}
                <View
                  style={[styles.message, m.id === aim && styles.aimed]}
                  onLayout={(e) => {
                    positions.current.set(m.id, e.nativeEvent.layout.y);
                    if (m.id === aim) showAimed(m.id);
                  }}
                >
                  <MessageBubble
                    message={m}
                    showRead={m.id === lastReadMine}
                    chantierId={id}
                    forClient={!artisan && !isExampleId(id)}
                    locked={lock !== null}
                    otherName={conversation.otherName}
                    onBlock={block.canBlock && !block.byMe ? () => setBlocking(true) : undefined}
                    onChange={() => void reload()}
                    onSend={(body) => {
                      followEnd.current = true;
                      // Pas de champ à remplir ici : l'échec se dit, la carte reste à toucher.
                      void sendMessage(id, body).then((failed) => {
                        if (failed) toast.error(failed);
                        return reload();
                      });
                    }}
                  />
                </View>
              </Fragment>
            ))
          )}
          {quote && quote.position >= messages.length ? (
            <QuoteInThread quote={quote} href={quoteHref} client={quoteClient} />
          ) : null}
          {/* Envoi instantané (ADR 0195) : le message s'affiche avant la réponse du serveur. */}
          {sending.map((p) => (
            <View key={p.id} style={styles.sending}>
              <MessageBubble
                message={{
                  id: p.id,
                  mine: true,
                  kind: p.photo ? "photo" : "texte",
                  body: p.body,
                  url: p.photo ?? null,
                  hidden: false,
                  read: false,
                  day: "",
                  time: t.sending,
                }}
                showRead={false}
              />
            </View>
          ))}
        </ScrollView>
        {seeking ? (
          <View pointerEvents="none" style={styles.newBelowBox}>
            <View style={[styles.newBelow, { backgroundColor: ink }]}>
              <Text role="status" style={styles.newBelowText}>
                {t.seeking}
              </Text>
            </View>
          </View>
        ) : null}
        {newBelow && !seeking ? (
          <View pointerEvents="box-none" style={styles.newBelowBox}>
            <Tappable
              role="button"
              onPress={() => {
                setNewBelow(false);
                followEnd.current = true;
                scrollRef.current?.scrollToEnd({ animated: true });
              }}
              style={[styles.newBelow, { backgroundColor: ink }]}
            >
              <ArrowDown size={16} color={colors.surface} />
              <Text style={styles.newBelowText}>{t.newBelow}</Text>
            </Tappable>
          </View>
        ) : null}
        {lock ? (
          <LockedNotice
            lock={lock}
            canUnblock={block.canBlock}
            chantierId={id}
            otherName={conversation.otherName}
            artisan={artisan}
            onChange={reload}
          />
        ) : (
          // Exemple (ADR 0184) : la conversation se lit, rien ne s'envoie.
          <ExampleLock locked={isExampleId(id)} note>
            <Composer
              chantierId={id}
              placeholder={t.writeTo(conversation.shortName || conversation.otherName)}
              onSent={reload}
              tools={conversation.tools}
              onQuote={() => router.push(conversation.chantierPath)}
              onPending={(body) => {
                followEnd.current = true;
                const key = uploadId();
                setSending((list) => [...list, { id: key, body }]);
                return () => setSending((list) => list.filter((p) => p.id !== key));
              }}
              onPendingPhoto={(uri) => {
                followEnd.current = true;
                const key = uploadId();
                setSending((list) => [...list, { id: key, body: "", photo: uri }]);
                return () => setSending((list) => list.filter((p) => p.id !== key));
              }}
            />
          </ExampleLock>
        )}
      </KeyboardShift>
      <BlockSheet
        visible={blocking}
        onClose={() => setBlocking(false)}
        blocked={block.byMe}
        chantierId={id}
        otherName={conversation.otherName}
        artisan={artisan}
        onChange={reload}
      />
    </SafeAreaView>
  );
}

/** Message trouvé : posé un peu sous l'en-tête, avec ce qui le précède. */
const AIM_OFFSET = 140;

const toThread = (c: {
  messages: ConversationMessage[];
  hasOlder?: boolean;
}): MessageThread<ConversationMessage> => ({
  messages: c.messages,
  hasOlder: c.hasOlder ?? false,
});

const styles = StyleSheet.create({
  // Haut blanc (en-tête), fil sur fond crème.
  safe: { flex: 1, backgroundColor: colors.surface },
  thread: { backgroundColor: colors.background },
  sending: { opacity: 0.6 },
  header: {
    gap: spacing(2),
    paddingLeft: spacing(1),
    paddingRight: spacing(3),
    paddingTop: spacing(1),
    paddingBottom: spacing(3),
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  person: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  back: {
    width: 40,
    height: theme.touchTarget,
    marginRight: -spacing(1),
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  backPressed: { backgroundColor: colors["primary-soft"] },
  personText: { flex: 1, minWidth: 0 },
  name: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  chantier: { fontFamily: font.semibold, fontSize: 13, color: colors["primary-strong"] },
  call: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  messages: { flexGrow: 1, gap: spacing(3), paddingHorizontal: spacing(4), paddingVertical: 18 },
  message: { borderRadius: radius.card },
  aimed: { backgroundColor: colors["primary-soft"] },
  empty: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    color: colors["muted-foreground"],
    paddingVertical: spacing(10),
  },
  day: {
    alignSelf: "center",
    overflow: "hidden",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: 10,
    paddingVertical: 3,
    fontFamily: font.semibold,
    fontSize: 12,
    color: colors["muted-foreground"],
  },
  olderBox: { alignItems: "center", gap: spacing(2) },
  older: {
    minHeight: theme.touchTarget,
    justifyContent: "center",
    paddingHorizontal: spacing(4),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  olderText: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  olderFailed: {
    fontFamily: font.regular,
    fontSize: 13,
    color: colors.danger,
    textAlign: "center",
  },
  newBelowBox: { position: "absolute", left: 0, right: 0, bottom: 96, alignItems: "center" },
  newBelow: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    paddingHorizontal: spacing(4),
    borderRadius: radius.pill,
  },
  newBelowText: { fontFamily: font.semibold, fontSize: 14, color: colors.surface },
});
