import {
  departureSaid,
  frenchSpacing,
  isWatch,
  preparationSaid,
  type Preparation,
  WEATHER_SOURCE,
} from "@menao/core";
import { router, type Href } from "expo-router";
import { useEffect, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Keyboard,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { askAssistant } from "@/lib/agent-question";
import { agentRoute } from "@/lib/agent-route";
import { haptic } from "@/lib/haptics";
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

const t = fr.proAgent.board;
const { colors, font, spacing } = theme;
/** Accordée : ce qui part, et quand. */
type Gone = { p: Preparation; at: string };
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

function Quiet({
  label,
  disabled = false,
  onPress,
}: {
  label: string;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      role="button"
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.quiet, pressed && styles.pressed]}
    >
      <Text style={styles.quietText}>{label}</Text>
    </Pressable>
  );
}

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
  const insets = useSafeAreaInsets();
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
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        contentContainerStyle={styles.body}
      >
        {sent}
        <Animated.View entering={arriving} style={styles.card}>
          <Text role="heading" style={styles.title}>
            {frenchSpacing(view.titre)}
          </Text>
          {view.dit ? <Text style={styles.said}>{frenchSpacing(view.dit)}</Text> : null}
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
        </Animated.View>
      </ScrollView>
      <View style={[styles.foot, { paddingBottom: Math.max(14, insets.bottom) }]}>
        {error ? (
          <Text role="alert" style={styles.error}>
            {error}
          </Text>
        ) : null}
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
      </View>
    </>
  );
}

const goneText = ({ p }: Gone) => (p.view.plan ? t.shifted(clientOf(p)) : preparationSaid(p, true));

/**
 * « C'est prêt » (F-483, ADR 0644), comme sur le site : une carte par chose préparée, la plus
 * pressée d'abord. La liste est celle de l'ouverture ; ce qui arrive entre-temps attend la prochaine
 * fois.
 */
export function BoardPile({
  ready,
  delay,
  refresh,
  onJournal,
}: {
  ready: readonly Preparation[];
  /** Temps pour annuler, en minutes. */
  delay: number;
  refresh: Refresh;
  onJournal: () => void;
}) {
  const now = useNow();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState(() => [...ready]);
  const [at, setAt] = useState(0);
  const [gone, setGone] = useState<Gone[]>([]);
  const [kept, setKept] = useState(false);
  const p = items[at];
  // Tout part dans le temps d'annuler, ou plus tard (soir, dimanche).
  const soon = gone.every((g) => Date.parse(g.at) - now.getTime() <= delay * 60_000);
  const end =
    gone.length === 0
      ? kept
        ? { title: t.waiting, text: t.waitingText }
        : { title: t.allSeen, text: t.allSeenText }
      : { title: t.settled, text: soon ? t.settledText(delay) : t.settledLater };

  // VoiceOver : la carte change sans changer d'écran.
  const said = p ? `${t.step(at + 1, items.length, p.view.de)}. ${p.view.titre}` : end.title;
  useEffect(() => {
    if (at > 0) AccessibilityInfo.announceForAccessibility(said);
  }, [at, said]);

  const strip = (g: Gone) => (
    <Leaving
      key={g.p.id}
      text={goneText(g)}
      detail={t.leaves(departureSaid(g.at, now))}
      onPress={async () => {
        const error = await cancelPreparation(g.p.id).catch(() => t.failed);
        void refresh();
        if (error) return error;
        // Arrêtée : elle revient à la fin de la pile.
        setGone((list) => list.filter((x) => x !== g));
        setItems((list) => [...list, g.p]);
        return null;
      }}
    />
  );
  if (p) {
    const last = gone.at(-1);
    return (
      <BoardPanel title={t.title} detail={t.step(at + 1, items.length, p.view.de)}>
        <View aria-hidden style={styles.steps}>
          {items.map((x, i) => (
            <View
              key={`${x.id}-${i}`}
              style={[styles.step, i < at && styles.stepDone, i === at && styles.stepNow]}
            />
          ))}
        </View>
        <Card
          key={`${p.id}-${at}`}
          p={p}
          sent={last ? strip(last) : null}
          refresh={refresh}
          onNext={(when, later) => {
            if (later) setKept(true);
            if (when) setGone((list) => [...list, { p, at: when }]);
            setAt(at + 1);
          }}
        />
      </BoardPanel>
    );
  }
  return (
    <BoardPanel title={t.doneTitle} detail={t.doneSub}>
      <ScrollView contentContainerStyle={styles.body}>
        <Animated.View entering={arriving} style={[styles.card, styles.end]}>
          <AssistantFace size={96} />
          <Text role="heading" style={[styles.title, styles.center]}>
            {end.title}
          </Text>
          <Text style={[styles.said, styles.center]}>{end.text}</Text>
        </Animated.View>
        {gone.map(strip)}
      </ScrollView>
      <View style={[styles.foot, { paddingBottom: Math.max(14, insets.bottom) }]}>
        <FicheButton tall label={t.seeDay} onPress={onJournal} />
      </View>
    </BoardPanel>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.6 },
  steps: {
    flexDirection: "row",
    gap: 6,
    paddingHorizontal: spacing(4),
    paddingTop: spacing(3),
  },
  step: { flex: 1, height: 5, borderRadius: 3, backgroundColor: "#e4e0d2" },
  stepDone: { backgroundColor: colors.success },
  stepNow: { backgroundColor: colors.primary },
  body: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    gap: 14,
    padding: spacing(4),
  },
  card: { gap: 14 },
  title: {
    fontFamily: font.display,
    fontSize: 22,
    lineHeight: 27,
    letterSpacing: -0.6,
    color: colors.foreground,
  },
  said: { fontFamily: font.regular, fontSize: 17, lineHeight: 25, color: colors.foreground },
  end: { alignItems: "center", paddingTop: spacing(4) },
  center: { textAlign: "center" },
  foot: {
    gap: 6,
    paddingHorizontal: spacing(4),
    paddingTop: spacing(3),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  error: {
    paddingHorizontal: 4,
    paddingBottom: 4,
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.danger,
  },
  choices: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center" },
  quiet: { minHeight: theme.touchTarget, justifyContent: "center", paddingHorizontal: spacing(2) },
  quietText: { fontFamily: font.semibold, fontSize: 14, color: colors["muted-foreground"] },
});
