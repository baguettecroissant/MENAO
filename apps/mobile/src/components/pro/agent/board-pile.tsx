import {
  departureSaid,
  frenchSpacing,
  isWatch,
  preparationSaid,
  type Preparation,
  type ReadyPile,
  type ReadyThing,
  readyWaiting,
  readyWords,
  WEATHER_SOURCE,
} from "@menao/core";
import { router, type Href } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Keyboard,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { askAssistant } from "@/lib/agent-question";
import { agentRoute } from "@/lib/agent-route";
import { holdReady } from "@/lib/calls";
import { haptic } from "@/lib/haptics";
import { emitLiveChange } from "@/lib/live-signal";
import {
  cancelPreparation,
  dropPreparation,
  goPreparation,
  laterPreparation,
  sentPreparation,
  useNow,
} from "@/lib/preparations";
import { theme } from "@/ui/theme";
import { AssistantFace } from "./agent-bell";
import { openScreen } from "./agent-link";
import { CardBody, CardFoot, cardText, Quiet } from "./board-card";
import {
  arriving,
  BoardPanel,
  Box,
  Figures,
  Leaving,
  MessageField,
  Muted,
  Plan,
  Reasons,
  Slots,
} from "./board-parts";
import { ReadyCard } from "./ready-card";

const t = fr.proAgent.board;
const tr = fr.proAgent.call.ready;
const { colors, spacing } = theme;
/** Une préparation (F-483), ou une chose prête après un appel (F-510). */
type Item = { id: string; de: string; titre: string } & (
  { p: Preparation; c?: undefined } | { c: ReadyThing; p?: undefined }
);
const itemOf = (p: Preparation): Item => ({ id: p.id, de: p.view.de, titre: p.view.titre, p });
const thingOf = (c: ReadyThing): Item => {
  const { de, titre } = readyWords(c);
  return { id: c.card.id, de, titre, c };
};
/** Accordée : ce qui part, et quand ; sans heure, c'est déjà fait. */
type Gone = { item: Item; at: string | null };
type Refresh = () => Promise<void>;

export const clientOf = (p: Preparation) => p.view.client ?? fr.proFollowUp.yourClientFallback;

/** L'écran où vérifier : ses comptes, la demande ou la conversation. */
function screenOf(p: Preparation): { href: string; label: string } | null {
  const to = (
    ecran: "argent" | "agenda" | "chantier" | "demande" | "conversation",
    id: string | null,
    label: string,
  ) => {
    const href = agentRoute(id ? { ecran, id } : { ecran });
    return href ? { href, label } : null;
  };
  if (isWatch(p.geste)) {
    const { ecran } = p.view;
    return ecran ? to(ecran, p.chantier, t.screens[ecran]) : null;
  }
  if (p.demande) return to("demande", p.demande, t.seeRequest);
  return p.chantier && !p.view.sms && p.geste !== "devis"
    ? to("conversation", p.chantier, t.seeTalk)
    : null;
}

/** Le SMS s'ouvre dans l'application Messages, déjà écrit : l'artisan l'envoie lui-même. */
const openSms = (to: string, text: string) =>
  Linking.openURL(`sms:${to}?&body=${encodeURIComponent(text)}`).then(
    () => true,
    () => false,
  );

/** Une chose à la fois : ce qu'elle a préparé, ce qu'elle en dit, et l'accord de l'artisan. */
function Card({
  p,
  sent,
  refresh,
  onNext,
}: {
  p: Preparation;
  /** Ce qui vient d'être accordé, juste avant. */
  sent: ReactNode;
  refresh: Refresh;
  /** Heure de départ, ou « plus tard ». */
  onNext: (at: string | null, later?: boolean) => void;
}) {
  const { view } = p;
  const slots = view.creneaux ?? [];
  const [text, setText] = useState(p.texte ?? "");
  const [chosen, setChosen] = useState(() => slots.map((s) => s.debut));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const who = clientOf(p);
  const screen = screenOf(p);
  const watch = isWatch(p.geste);
  const act = watch ? view.gestes?.[0] : undefined;
  const run = async (
    decide: () => Promise<{ error: string | null; at?: string }>,
    later = false,
  ) => {
    if (busy) return;
    Keyboard.dismiss();
    setBusy(true);
    // Réseau coupé : le refus s'affiche, le message corrigé reste.
    const { error: refused, at } = await decide().catch(() => ({ error: t.failed, at: undefined }));
    setBusy(false);
    if (refused) {
      haptic.error();
      return setError(refused);
    }
    if (at) haptic.success();
    void refresh();
    onNext(at ?? null, later);
  };
  const put = (decide: () => Promise<string | null>, later = false) =>
    run(async () => ({ error: await decide() }), later);
  // Vu : la suite se fait dans la discussion, ou sur le devis.
  const seen = () => void dropPreparation(p.id).then(refresh, () => undefined);
  const go = () =>
    run(async () => {
      const result = await goPreparation(
        p.id,
        p.texte === null ? null : text,
        p.geste === "creneaux" ? chosen : undefined,
      );
      return "error" in result ? result : { error: null, at: result.at };
    });
  const empty = p.geste === "creneaux" && chosen.length === 0;
  const blank = p.texte !== null && !text.trim();
  const { sms } = view;
  const main: { label: string; onPress: () => void; off?: boolean } = watch
    ? {
        label: act?.texte ?? t.seen,
        onPress: () => {
          if (!act) return void put(() => dropPreparation(p.id));
          seen();
          askAssistant(act.demande, { replace: true });
        },
      }
    : p.geste === "devis"
      ? {
          label: t.openQuote,
          off: !p.chantier,
          onPress: () => {
            const href = p.chantier && agentRoute({ ecran: "preparer_devis", id: p.chantier });
            if (!href) return;
            seen();
            router.replace(href as Href);
          },
        }
      : sms
        ? {
            label: t.sms,
            off: blank,
            onPress: () =>
              void put(async () =>
                (await openSms(sms, text)) ? sentPreparation(p.id, text) : t.failed,
              ),
          }
        : {
            label: empty ? t.advice.pick : view.plan ? t.shift : (t.send[p.geste]?.(who) ?? t.see),
            off: empty || blank,
            onPress: () => void go(),
          };
  const field = p.geste === "reponse" ? t.yourReply : t.yourMessage;
  return (
    <>
      <CardBody sent={sent} title={view.titre} said={view.dit}>
        {p.geste !== "creneaux" ? null : slots.length > 0 ? (
          <Box title={t.slotsTitle(slots.length)}>
            <Slots list={slots} chosen={chosen} onChange={setChosen} />
          </Box>
        ) : (
          <Muted>{t.noSlots}</Muted>
        )}
        {view.plan ? (
          <Box title={t.change}>
            <Plan plan={view.plan} />
          </Box>
        ) : null}
        {p.texte === null ? null : (
          <Box title={field}>
            <MessageField label={field} value={text} max={view.max ?? 2000} onChange={setText} />
          </Box>
        )}
        {sms ? <Muted>{t.smsNote}</Muted> : null}
        {watch ? (
          <>
            {view.chiffres?.length ? <Figures list={view.chiffres} /> : null}
            {view.raisons?.length ? (
              <Box>
                <Reasons list={view.raisons} next={p.geste !== "bilan"} />
              </Box>
            ) : null}
            <Muted>{p.geste === "meteo" ? WEATHER_SOURCE : t.watchNote}</Muted>
          </>
        ) : null}
        {p.geste === "devis" ? (
          <>
            {view.points?.length ? (
              <Box>
                <Reasons list={view.points.map((texte) => ({ texte, attention: true }))} />
              </Box>
            ) : null}
            <Muted>{t.quoteNote}</Muted>
          </>
        ) : null}
      </CardBody>
      <CardFoot error={error}>
        <FicheButton
          tall
          label={main.label}
          loading={busy}
          disabled={main.off ?? false}
          onPress={main.onPress}
        />
        <View style={styles.choices}>
          <Quiet
            label={t.later}
            disabled={busy}
            onPress={() => void put(() => laterPreparation(p.id), true)}
          />
          {!watch || act ? (
            <Quiet
              label={watch ? t.seen : p.geste === "devis" ? t.dropQuote : t.drop}
              disabled={busy}
              onPress={() => void put(() => dropPreparation(p.id))}
            />
          ) : null}
          {screen ? <Quiet label={screen.label} onPress={() => openScreen(screen.href)} /> : null}
        </View>
      </CardFoot>
    </>
  );
}

const goneText = ({ item: { p, c } }: Gone) =>
  c ? readyWords(c).fini : p.view.plan ? t.shifted(clientOf(p)) : preparationSaid(p, true);

/**
 * « C'est prêt » (F-483, ADR 0644), comme sur le site : une carte par chose préparée, la plus
 * pressée d'abord, et avant elles ce que le dernier appel a laissé à valider (F-510). La liste est
 * celle de l'ouverture ; ce qui arrive entre-temps attend la prochaine fois.
 */
export function BoardPile({
  ready,
  call,
  after = false,
  delay,
  refresh,
  onJournal,
}: {
  ready: readonly Preparation[];
  /** Après un appel. */
  call: ReadyPile | null;
  /** Ouverte par lui : rien d'autre, et elle lui dit au revoir. */
  after?: boolean;
  /** Temps pour annuler, en minutes. */
  delay: number;
  refresh: Refresh;
  onJournal?: () => void;
}) {
  const now = useNow();
  const [items, setItems] = useState(() => [
    ...readyWaiting(call).map(thingOf),
    ...ready.map(itemOf),
  ]);
  const [at, setAt] = useState(0);
  const [gone, setGone] = useState<Gone[]>([]);
  const [kept, setKept] = useState(false);
  const item = items[at];
  // Tout part dans le temps d'annuler, ou plus tard (soir, dimanche).
  const leaving = gone.flatMap((g) => g.at ?? []);
  const soon = leaving.every((when) => Date.parse(when) - now.getTime() <= delay * 60_000);
  const end = after
    ? {
        title: gone.length > 0 ? t.settled : kept ? tr.waiting : t.allSeen,
        text:
          leaving.length > 0
            ? soon
              ? tr.settled(delay)
              : t.settledLater
            : kept
              ? tr.waitingText
              : tr.settledAll,
      }
    : gone.length === 0
      ? kept
        ? { title: t.waiting, text: t.waitingText }
        : { title: t.allSeen, text: t.allSeenText }
      : { title: t.settled, text: soon ? t.settledText(delay) : t.settledLater };

  // VoiceOver : la carte change sans changer d'écran.
  const said = item ? `${t.step(at + 1, items.length, item.de)}. ${item.titre}` : end.title;
  useEffect(() => {
    if (at > 0) AccessibilityInfo.announceForAccessibility(said);
  }, [at, said]);

  const strip = (g: Gone) => (
    <Leaving
      key={g.item.id}
      text={goneText(g)}
      detail={g.at ? t.leaves(departureSaid(g.at, now)) : undefined}
      onPress={
        g.at
          ? async () => {
              const { id, c } = g.item;
              const error = await (c ? holdReady : cancelPreparation)(id).catch(() => t.failed);
              if (c) emitLiveChange();
              else void refresh();
              if (error) return error;
              // Arrêtée : elle revient à la fin de la pile.
              setGone((list) => list.filter((x) => x !== g));
              setItems((list) => [...list, g.item]);
              return null;
            }
          : undefined
      }
    />
  );
  if (item) {
    const last = gone.at(-1);
    return (
      <BoardPanel title={t.title} detail={t.step(at + 1, items.length, item.de)}>
        <View aria-hidden style={styles.steps}>
          {items.map((x, i) => (
            <View
              key={`${x.id}-${i}`}
              style={[styles.step, i < at && styles.stepDone, i === at && styles.stepNow]}
            />
          ))}
        </View>
        {item.c ? (
          <ReadyCard
            key={`${item.id}-${at}`}
            thing={item.c}
            sent={last ? strip(last) : null}
            onNext={(done, later) => {
              if (later) setKept(true);
              if (done) setGone((list) => [...list, { item, at: done.at }]);
              setAt(at + 1);
            }}
          />
        ) : (
          <Card
            key={`${item.id}-${at}`}
            p={item.p}
            sent={last ? strip(last) : null}
            refresh={refresh}
            onNext={(when, later) => {
              if (later) setKept(true);
              if (when) setGone((list) => [...list, { item, at: when }]);
              setAt(at + 1);
            }}
          />
        )}
      </BoardPanel>
    );
  }
  return (
    <BoardPanel title={t.doneTitle} detail={after ? tr.sub[call?.moment ?? "soir"] : t.doneSub}>
      <ScrollView contentContainerStyle={styles.body}>
        <Animated.View entering={arriving} style={styles.end}>
          <AssistantFace size={96} />
          <Text role="heading" style={[cardText.title, styles.center]}>
            {end.title}
          </Text>
          <Text style={[cardText.said, styles.center]}>{frenchSpacing(end.text)}</Text>
        </Animated.View>
        {gone.map(strip)}
      </ScrollView>
      <CardFoot>
        {after || !onJournal ? (
          <FicheButton tall label={tr.home} onPress={() => router.dismissTo("/pro")} />
        ) : (
          <FicheButton tall label={t.seeDay} onPress={onJournal} />
        )}
      </CardFoot>
    </BoardPanel>
  );
}

const styles = StyleSheet.create({
  steps: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: spacing(4),
    paddingTop: spacing(3),
  },
  step: { flex: 1, height: 5, borderRadius: 3, backgroundColor: "#e4e0d2" },
  stepDone: { backgroundColor: colors.success },
  stepNow: { backgroundColor: colors.primary },
  body: { width: "100%", maxWidth: 640, alignSelf: "center", gap: 14, padding: spacing(4) },
  end: { alignItems: "center", gap: 14, paddingTop: spacing(4) },
  center: { textAlign: "center" },
  choices: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
});
