import {
  createVisit,
  VISIT_TOLD_MAX,
  VISIT_TOPICS,
  VISIT_WANTS,
  visitRequest,
  visitTopics,
  type VisitWant,
} from "@menao/core";
import { Check, Mic, Pause } from "lucide-react-native";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { AppState, Keyboard, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LevelBars } from "@/components/dictation-button";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import type { Agent } from "@/lib/agent";
import { useAssistant } from "@/lib/assistant";
import { haptic } from "@/lib/haptics";
import { useTalkDevices } from "@/lib/talk-device";
import { Checkbox } from "@/ui";
import { FramedInput } from "@/ui/framed-input";
import { theme } from "@/ui/theme";

const t = fr.proAgent.visit;
const { colors, font, radius, spacing } = theme;
/** Récit commencé, gardé écran fermé ; il suit la discussion, donc le compte. */
const drafts = new WeakMap<Agent["source"], string>();
type Visit = ReturnType<typeof createVisit>;

/**
 * Raconter une visite en repartant de chez le client (F-485, ADR 0646), comme sur le site : il parle
 * comme à un collègue, relit, et elle prépare le devis, les notes et le message.
 */
export function VisitStory({
  source,
  onGive,
}: {
  source: Agent["source"];
  onGive: (request: string) => void;
}) {
  const { voice } = useAssistant();
  const [level, setLevel] = useState(0);
  const devices = useTalkDevices(voice.gender, (now) =>
    setLevel((before) => (Math.abs(before - now) > 0.05 ? now : before)),
  );
  const first = useRef(devices.visit);
  const [visit, setVisit] = useState<Visit | null>(null);
  useEffect(() => {
    const mine = createVisit(first.current, drafts.get(source));
    setVisit(mine);
    const keep = mine.subscribe(() => void drafts.set(source, mine.view().told));
    const app = AppState.addEventListener("change", (state) => {
      if (state === "background") mine.leave();
    });
    return () => {
      keep();
      app.remove();
      mine.leave();
    };
  }, [source]);
  return visit ? (
    <Story
      visit={visit}
      level={level}
      onGive={(request) => {
        drafts.delete(source);
        onGive(request);
      }}
    />
  ) : null;
}

function Story({
  visit,
  level,
  onGive,
}: {
  visit: Visit;
  level: number;
  onGive: (request: string) => void;
}) {
  const { name } = useAssistant();
  const insets = useSafeAreaInsets();
  const { mode, told, seconds, trouble, room } = useSyncExternalStore(visit.subscribe, visit.view);
  const [wants, setWants] = useState<readonly VisitWant[]>(VISIT_WANTS);
  const seen = visitTopics(told);
  const start = () => {
    haptic.tap();
    void visit.start();
  };
  return (
    <>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={styles.body}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {mode === "relit" ? (
          <>
            <View style={styles.pair}>
              <Text role="heading" style={styles.lead}>
                {t.review}
              </Text>
              <Text style={styles.soft}>{told.trim() ? t.reviewHint : t.nothing}</Text>
            </View>
            <FramedInput
              aria-label={t.review}
              value={told}
              onChangeText={visit.edit}
              maxLength={VISIT_TOLD_MAX + 500}
              multiline
              scrollEnabled={false}
              frame={styles.frame}
              style={styles.input}
            />
            <View style={styles.wants}>
              <Text role="heading" style={styles.heading}>
                {t.wantsTitle}
              </Text>
              {VISIT_WANTS.map((want) => (
                <Checkbox
                  key={want}
                  label={t.wants[want]}
                  checked={wants.includes(want)}
                  onChange={(on) =>
                    setWants(VISIT_WANTS.filter((w) => (w === want ? on : wants.includes(w))))
                  }
                />
              ))}
            </View>
          </>
        ) : (
          <>
            <Text style={styles.lead}>{t.lead}</Text>
            {mode === "avant" ? null : (
              <View style={styles.time}>
                <Text aria-hidden style={styles.clock}>
                  {t.clock(seconds)}
                </Text>
                <View role="status" aria-live="polite" style={styles.state}>
                  {mode === "ecoute" ? <LevelBars level={level} /> : null}
                  <Text style={styles.stateText}>
                    {mode === "ecoute" ? t.listening : mode === "ecrit" ? t.writing : t.paused}
                  </Text>
                </View>
              </View>
            )}
            <View style={styles.wants}>
              <Text role="heading" style={styles.heading}>
                {t.topicsTitle}
              </Text>
              <View style={styles.topics}>
                {VISIT_TOPICS.map((topic) => {
                  const said = seen.includes(topic);
                  return (
                    <View
                      key={topic}
                      accessible
                      aria-label={said ? `${t.topics[topic]}, ${t.topicSaid}` : t.topics[topic]}
                      style={[styles.topic, said && styles.topicSaid]}
                    >
                      <View style={[styles.dot, said && styles.dotSaid]}>
                        {said ? <Check size={14} strokeWidth={3} color="#ffffff" /> : null}
                      </View>
                      <Text style={styles.topicText}>{t.topics[topic]}</Text>
                    </View>
                  );
                })}
              </View>
            </View>
            {told ? <Text style={styles.soft}>{told}</Text> : null}
          </>
        )}
      </ScrollView>
      <View style={[styles.foot, { paddingBottom: insets.bottom + spacing(3) }]}>
        {trouble ? (
          <Text role="alert" style={styles.error}>
            {t.troubles[trouble]}
          </Text>
        ) : null}
        {mode === "avant" ? (
          <FicheButton tall label={t.start} icon={Mic} onPress={start} />
        ) : mode === "relit" ? (
          <>
            <FicheButton
              tall
              label={t.send(name)}
              disabled={!told.trim()}
              onPress={() => {
                haptic.tap();
                onGive(visitRequest(told, wants));
              }}
            />
            {room ? (
              <FicheButton
                variant="secondary"
                label={t.more}
                icon={Mic}
                onPress={() => {
                  Keyboard.dismiss();
                  start();
                }}
              />
            ) : null}
          </>
        ) : (
          <View style={styles.row}>
            <View style={styles.fill}>
              <FicheButton
                tall
                variant="secondary"
                label={mode === "pause" ? t.resume : t.pause}
                icon={mode === "pause" ? Mic : Pause}
                disabled={mode === "ecrit"}
                onPress={mode === "pause" ? start : visit.pause}
              />
            </View>
            <View style={styles.fill}>
              <FicheButton
                tall
                label={t.done}
                loading={mode === "ecrit"}
                onPress={() => {
                  haptic.tap();
                  void visit.finish();
                }}
              />
            </View>
          </View>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  body: { gap: spacing(5), paddingHorizontal: spacing(5), paddingVertical: spacing(6) },
  pair: { gap: spacing(1) },
  lead: { fontFamily: font.semibold, fontSize: 18, lineHeight: 25, color: colors.foreground },
  heading: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  soft: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 23,
    color: colors["muted-foreground"],
  },
  frame: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  input: {
    minHeight: 180,
    padding: spacing(4),
    paddingTop: spacing(3.5),
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 24,
    textAlignVertical: "top",
    color: colors.foreground,
  },
  wants: { gap: spacing(2.5) },
  time: { flexDirection: "row", alignItems: "flex-end", gap: spacing(3) },
  clock: {
    fontFamily: font.bold,
    fontSize: 52,
    lineHeight: 56,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  state: { flexDirection: "row", alignItems: "center", gap: spacing(2), paddingBottom: 9 },
  stateText: { fontFamily: font.semibold, fontSize: 16, color: colors["muted-foreground"] },
  topics: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  topic: {
    flexBasis: "47%",
    flexGrow: 1,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    paddingHorizontal: spacing(3.5),
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  topicSaid: { borderColor: colors["primary-soft"], backgroundColor: colors["primary-soft"] },
  topicText: { flexShrink: 1, fontFamily: font.medium, fontSize: 15, color: colors.foreground },
  dot: {
    width: 22,
    height: 22,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: colors["border-strong"],
    alignItems: "center",
    justifyContent: "center",
  },
  dotSaid: { borderColor: colors.primary, backgroundColor: colors.primary },
  foot: {
    gap: spacing(2.5),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing(5),
    paddingTop: spacing(3.5),
  },
  row: { flexDirection: "row", gap: spacing(2.5) },
  error: { fontFamily: font.medium, fontSize: 14, lineHeight: 20, color: colors.danger },
});
