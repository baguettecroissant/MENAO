import {
  agentDay,
  departureSaid,
  frenchSpacing,
  parisToday,
  preparationSaid,
  readyLeaving,
  readyWaiting,
  teamCan,
  type AgentLink,
  type Preparation,
  type PreparationBoard,
  type ReadyPile,
} from "@menao/core";
import { AudioLines, MessageCircle, Mic } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";
import { capitalize, FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { agentRoute } from "@/lib/agent-route";
import { useAssistant } from "@/lib/assistant";
import { holdReady } from "@/lib/calls";
import { haptic } from "@/lib/haptics";
import { emitLiveChange } from "@/lib/live-signal";
import { cancelPreparation, laterTrust, setTrust, useNow } from "@/lib/preparations";
import { useTeamPosition } from "@/lib/team";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";
import { openScreen } from "./agent-link";
import { BoardPanel, Box, clock, Leaving, Muted } from "./board-parts";
import { clientOf } from "./board-pile";

const t = fr.proAgent.board;
const { colors, font, radius, spacing } = theme;
type Refresh = () => Promise<void>;

/** Où revoir ce qu'elle a fait. */
function routeOf(p: Preparation): string | null {
  const link: AgentLink | null = p.demande
    ? { ecran: "demande", id: p.demande }
    : !p.chantier
      ? null
      : p.geste === "devis"
        ? { ecran: "preparer_devis", id: p.chantier }
        : { ecran: p.view.sms ? "chantier" : "conversation", id: p.chantier };
  return link && agentRoute(link);
}

const RING = 52;
const RING_STROKE = 5;
const AROUND = Math.PI * (RING - RING_STROKE);

/** Le temps qu'il reste avant le départ, en minutes et en couleur. */
function Countdown({ left, whole }: { left: number; whole: number }) {
  const share = Math.min(1, left / whole);
  const circle = {
    cx: RING / 2,
    cy: RING / 2,
    r: (RING - RING_STROKE) / 2,
    strokeWidth: RING_STROKE,
    fill: "none",
  };
  return (
    <View style={styles.ring}>
      <Svg width={RING} height={RING} style={StyleSheet.absoluteFill}>
        <Circle {...circle} stroke={colors["primary-soft"]} />
        <Circle
          {...circle}
          stroke={colors.primary}
          strokeDasharray={`${AROUND * share} ${AROUND}`}
          transform={`rotate(-90 ${RING / 2} ${RING / 2})`}
        />
      </Svg>
      <Text allowFontScaling={false} style={styles.ringText}>
        {frenchSpacing(`${Math.max(1, Math.round(left / 60_000))} min`)}
      </Text>
    </View>
  );
}

/** Un départ : le temps qu'il reste, ce qui part, et « Annuler ». */
function Departure({ p, now, refresh }: { p: Preparation; now: Date; refresh: Refresh }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const leaves = p.le ? Date.parse(p.le) : now.getTime();
  const left = Math.max(0, leaves - now.getTime());
  const whole = Math.max(1, leaves - (p.depuis ? Date.parse(p.depuis) : leaves));
  const near = left < 60 * 60_000;
  return (
    <View style={styles.line}>
      {near ? <Countdown left={left} whole={whole} /> : null}
      <View style={styles.fill}>
        <Text style={styles.strong}>{preparationSaid(p)}</Text>
        {!near && p.le ? <Muted>{t.leaves(departureSaid(p.le, now))}</Muted> : null}
        {error ? (
          <Text role="alert" style={styles.error}>
            {error}
          </Text>
        ) : p.texte ? (
          <Text numberOfLines={2} style={styles.quoted}>
            {frenchSpacing(`« ${p.texte} »`)}
          </Text>
        ) : null}
      </View>
      <FicheButton
        label={t.cancel}
        variant="secondary"
        disabled={busy}
        onPress={async () => {
          haptic.tap();
          setBusy(true);
          setError(await cancelPreparation(p.id).catch(() => t.failed));
          await refresh();
          setBusy(false);
        }}
      />
    </View>
  );
}

/** « Je m'en occupe ? » : après dix accords sans rien changer. */
function Offer({
  offer: { geste, nombre },
  refresh,
  onSettings,
}: {
  offer: NonNullable<PreparationBoard["proposition"]>;
  refresh: Refresh;
  onSettings: () => void;
}) {
  const { voice } = useAssistant();
  const [state, setState] = useState<"ask" | "yes" | "no">("ask");
  const [error, setError] = useState<string | null>(null);
  if (state === "no") return null;
  if (state === "yes") {
    return (
      <Leaving
        text={t.taken(t.takenWhat[geste] ?? "", voice.gender === "m")}
        detail={t.takenText}
        action={t.settings}
        onPress={async () => {
          onSettings();
          return null;
        }}
      />
    );
  }
  return (
    <View style={styles.offer}>
      <Text style={styles.offerText}>
        {frenchSpacing(t.offer(nombre, t.offerWhat[geste] ?? ""))}
      </Text>
      {error ? (
        <Text role="alert" style={styles.offerText}>
          {error}
        </Text>
      ) : null}
      <View style={styles.offerChoice}>
        <Tappable
          role="button"
          onPress={async () => {
            haptic.tap();
            const refused = await setTrust(geste, true).catch(() => t.failed);
            if (refused) setError(refused);
            else setState("yes");
          }}
          style={styles.offerYes}
        >
          <Text style={styles.offerYesText}>{t.offerYes}</Text>
        </Tappable>
        <Tappable
          role="button"
          onPress={async () => {
            setState("no");
            await laterTrust(geste).catch(() => undefined);
            await refresh();
          }}
          style={styles.offerNo}
        >
          <Text style={styles.offerNoText}>{t.offerNo}</Text>
        </Tappable>
      </View>
    </View>
  );
}

/**
 * « La journée de Manon » (F-483, ADR 0644), comme sur le site : ce qui va partir, ce qu'elle a
 * fait, heure par heure.
 */
export function BoardJournal({
  board,
  call,
  refresh,
  onPile,
  onSettings,
  onTalk,
  onSpeak,
  onVisit,
}: {
  board: PreparationBoard;
  /** Ce que ses appels ont laissé (F-510). */
  call: ReadyPile | null;
  refresh: Refresh;
  onPile: () => void;
  onSettings: () => void;
  onTalk: () => void;
  /** Lui parler, raconter une visite (F-485). */
  onSpeak: () => void;
  onVisit: () => void;
}) {
  const { name, voice } = useAssistant();
  const position = useTeamPosition();
  const insets = useSafeAreaInsets();
  const now = useNow();
  // Départs montrés à l'ouverture et disparus sans être partis : annulés ici.
  const [known, setKnown] = useState(board.partent);
  const fresh = board.partent.filter((p) => !known.some((k) => k.id === p.id));
  if (fresh.length > 0) setKnown([...known, ...fresh]);
  const cancelled = known.filter(
    (k) =>
      !board.partent.some((p) => p.id === k.id) &&
      !board.faites.some((p) => p.id === k.id) &&
      k.le !== null &&
      Date.parse(k.le) > now.getTime(),
  );
  // L'offre reste à l'écran une fois acceptée, le temps de le dire.
  const [offer] = useState(board.proposition);
  const lines = board.faites.map((p) => {
    const href = routeOf(p);
    return {
      key: `${p.id}-${p.geste}`,
      at: p.le ?? "",
      text: preparationSaid(p, true),
      who: p.seule ? t.alone(voice.gender === "m") : t.forYou,
      open: href ? () => openScreen(href) : null,
    };
  });
  if (board.matin) {
    lines.push({ key: "matin", at: board.matin, text: t.morning, who: t.forYou, open: onTalk });
  }
  lines.sort((a, b) => b.at.localeCompare(a.at));
  const waiting = board.pretes.length + readyWaiting(call).length;
  const leaving = readyLeaving(call);
  return (
    <BoardPanel title={t.journal(name)} detail={capitalize(agentDay(parisToday()))}>
      <ScrollView contentContainerStyle={styles.body}>
        {waiting > 0 ? (
          <Box title={t.yours}>
            <View style={styles.line}>
              <Text style={[styles.strong, styles.fill]}>{t.ready(waiting)}</Text>
              <FicheButton label={t.see} onPress={onPile} />
            </View>
          </Box>
        ) : null}
        {board.partent.length + leaving.length > 0 ? (
          <Box title={t.leaving}>
            <View style={styles.departures}>
              {leaving.map(({ card: { id, view, part_le } }) => (
                <Leaving
                  key={id}
                  text={view.titre}
                  detail={part_le ? t.leaves(departureSaid(part_le, now)) : undefined}
                  onPress={async () => {
                    const error = await holdReady(id).catch(() => t.failed);
                    emitLiveChange();
                    return error;
                  }}
                />
              ))}
              {board.partent.map((p) => (
                <Departure key={p.id} p={p} now={now} refresh={refresh} />
              ))}
            </View>
          </Box>
        ) : null}
        {cancelled.map((p) => (
          <Leaving key={p.id} text={t.cancelled} detail={t.cancelledText(clientOf(p))} />
        ))}
        <Box title={t.done}>
          {lines.length === 0 ? <Muted>{t.nothing}</Muted> : null}
          {lines.map((l, index) => (
            <View key={l.key} style={[styles.done, index > 0 && styles.doneBorder]}>
              <Text maxFontSizeMultiplier={1.2} style={styles.time}>
                {l.at ? frenchSpacing(clock(l.at)) : ""}
              </Text>
              <View style={styles.fill}>
                <Text style={styles.doneText}>{frenchSpacing(l.text)}</Text>
                <Text style={styles.small}>{l.who}</Text>
              </View>
              {l.open ? (
                <Pressable
                  role="link"
                  aria-label={`${t.see} : ${l.text}`}
                  hitSlop={14}
                  onPress={l.open}
                  style={({ pressed }) => pressed && styles.pressed}
                >
                  <Text style={styles.link}>{t.see}</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </Box>
        {offer ? <Offer offer={offer} refresh={refresh} onSettings={onSettings} /> : null}
      </ScrollView>
      <View style={[styles.foot, { paddingBottom: Math.max(14, insets.bottom) }]}>
        <View style={styles.talk}>
          <FicheButton
            tall
            grow
            variant="secondary"
            icon={MessageCircle}
            label={t.ask(name)}
            onPress={onTalk}
          />
          <Tappable
            role="button"
            aria-label={fr.proAgent.talk.start(name)}
            onPress={onSpeak}
            scaleTo={0.94}
            style={styles.speak}
          >
            <AudioLines size={22} color={colors["primary-foreground"]} />
          </Tappable>
        </View>
        {position && teamCan(position, "money") ? (
          <Pressable
            role="button"
            onPress={onVisit}
            style={({ pressed }) => [styles.visit, pressed && styles.pressed]}
          >
            <Mic size={20} color={colors.foreground} />
            <Text style={styles.visitText}>{fr.proAgent.visit.action}</Text>
          </Pressable>
        ) : null}
      </View>
    </BoardPanel>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.6 },
  body: { width: "100%", maxWidth: 640, alignSelf: "center", gap: 14, padding: spacing(4) },
  line: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  departures: { gap: spacing(4) },
  strong: { fontFamily: font.bold, fontSize: 16, lineHeight: 22, color: colors.foreground },
  quoted: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
  },
  error: { fontFamily: font.medium, fontSize: 14, lineHeight: 19, color: colors.danger },
  ring: { width: RING, height: RING, alignItems: "center", justifyContent: "center" },
  ringText: { fontFamily: font.bold, fontSize: 12, color: colors.foreground },
  done: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing(2.5),
    paddingVertical: spacing(3),
  },
  doneBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  time: {
    minWidth: 60,
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
    fontVariant: ["tabular-nums"],
  },
  doneText: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.foreground },
  small: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  link: { fontFamily: font.semibold, fontSize: 15, lineHeight: 21, color: colors.ink },
  offer: { gap: spacing(3), padding: spacing(4), borderRadius: 18, backgroundColor: colors.ink },
  offerText: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22, color: "#ffffff" },
  offerChoice: { flexDirection: "row", gap: spacing(2) },
  offerYes: {
    flex: 1,
    minHeight: theme.touchTarget,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: "#ffffff",
  },
  offerYesText: { fontFamily: font.semibold, fontSize: 15, color: colors.ink },
  offerNo: {
    minHeight: theme.touchTarget,
    justifyContent: "center",
    paddingHorizontal: spacing(3),
  },
  offerNoText: { fontFamily: font.semibold, fontSize: 15, color: "#ffffff" },
  foot: {
    gap: 6,
    paddingHorizontal: spacing(4),
    paddingTop: spacing(3),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
  talk: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  speak: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  visit: {
    minHeight: theme.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(2),
  },
  visitText: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
});
