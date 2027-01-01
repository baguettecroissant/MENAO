import { frenchSpacing } from "@menao/core";
import { AudioLines } from "lucide-react-native";
import { useState } from "react";
import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { FicheButton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { useAssistant } from "@/lib/assistant";
import { useReadyCount } from "@/lib/calls";
import { haptic } from "@/lib/haptics";
import { shortcuts } from "@/lib/shortcuts";
import { theme } from "@/ui/theme";
import { AssistantFace } from "./agent-bell";
import { Muted } from "./board-parts";
import { OpenCard, Section, settings as kit } from "./settings-kit";

const t = fr.proAgent.shortcuts;
const { colors, font, spacing } = theme;
const ANDROID = Platform.OS === "android";
/** Les boutons de l'écran verrouillé se choisissent depuis iOS 18. */
const BUTTONS = Platform.OS !== "ios" || Number.parseInt(String(Platform.Version), 10) >= 18;

/** « Lui parler sans ouvrir MENAO », dans ses réglages ; rien là où l'application n'a pas ses raccourcis. */
export function ShortcutsCard({ onOpen }: { onOpen: () => void }) {
  return shortcuts ? (
    <OpenCard
      icon={AudioLines}
      title={t.title}
      detail={ANDROID ? t.detail.android : t.detail.ios}
      onPress={onOpen}
    />
  ) : null;
}

/** Le widget de l'iPhone, tel qu'il sera sur son écran. */
function Preview() {
  const { name } = useAssistant();
  const ready = useReadyCount() ?? 0;
  return (
    <View aria-hidden pointerEvents="none" style={styles.preview}>
      <Svg style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs>
          <LinearGradient id="raccourci" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#3b5ae0" />
            <Stop offset="1" stopColor="#1b2f93" />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#raccourci)" />
      </Svg>
      <AssistantFace size={52} />
      <View style={styles.fill}>
        <Text style={styles.previewName}>{t.talkTo(name)}</Text>
        <Text style={styles.previewText}>
          {ready > 0 ? fr.proAgent.board.ready(ready) : t.touch}
        </Text>
      </View>
      <View style={styles.sound}>
        <AudioLines size={19} color="#ffffff" />
      </View>
    </View>
  );
}

function Steps({ steps }: { steps: readonly string[] }) {
  return (
    <View role="list" style={kit.list}>
      {steps.map((step, at) => (
        <View key={step} role="listitem" style={[styles.step, at > 0 && kit.border]}>
          <View style={styles.number}>
            <Text allowFontScaling={false} style={styles.numberText}>
              {at + 1}
            </Text>
          </View>
          <Text style={styles.stepText}>{frenchSpacing(step)}</Text>
        </View>
      ))}
    </View>
  );
}

function OnPhone() {
  const { face, button, home, siri } = t.ios;
  return (
    <>
      <Section title={face.title}>
        <Steps steps={face.steps} />
      </Section>
      {BUTTONS ? (
        <Section title={button.title}>
          <Steps steps={button.steps} />
          <Muted>{button.more}</Muted>
        </Section>
      ) : null}
      <Section title={home.title}>
        <Steps steps={home.steps} />
      </Section>
      <Section title={siri.title}>
        <View style={[kit.list, styles.siri]}>
          <Text style={styles.stepText}>{frenchSpacing(siri.text)}</Text>
        </View>
      </Section>
    </>
  );
}

function OnAndroid() {
  const a = t.android;
  const [said, setSaid] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const add = async () => {
    setBusy(true);
    const done = await shortcuts?.ajouterTuile().catch(() => "non" as const);
    setBusy(false);
    if (done === "posee") haptic.success();
    setSaid(done === "posee" ? a.added : done === "deja" ? a.already : null);
  };
  return (
    <Section title={a.title}>
      {shortcuts?.tuile ? (
        <>
          <FicheButton label={a.add} loading={busy} onPress={() => void add()} />
          <View role="status" aria-live="polite">
            {said ? <Text style={styles.done}>{frenchSpacing(said)}</Text> : null}
          </View>
          <Muted>{a.byHand}</Muted>
        </>
      ) : null}
      <Steps steps={a.steps} />
    </Section>
  );
}

/** Où poser son visage ou son bouton, selon le téléphone (F-510, ADR 0669). */
export function ShortcutsHelp() {
  const insets = useSafeAreaInsets();
  const { il } = useAssistant();
  return (
    <ScrollView
      contentContainerStyle={[styles.page, { paddingBottom: insets.bottom + spacing(8) }]}
    >
      <View style={styles.top}>
        {ANDROID ? null : <Preview />}
        <Text style={styles.lead}>{frenchSpacing(t.lead(il))}</Text>
      </View>
      {ANDROID ? <OnAndroid /> : <OnPhone />}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    gap: spacing(6),
    paddingHorizontal: spacing(4),
    paddingTop: spacing(5),
  },
  fill: { flex: 1, minWidth: 0 },
  top: { gap: spacing(3) },
  preview: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    overflow: "hidden",
    padding: spacing(4),
    borderRadius: 24,
    backgroundColor: "#1b2f93",
  },
  previewName: { fontFamily: font.bold, fontSize: 17, lineHeight: 22, color: "#ffffff" },
  previewText: { fontFamily: font.regular, fontSize: 14, lineHeight: 19, color: "#dfe6ff" },
  sound: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255, 255, 255, 0.18)",
  },
  lead: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: colors.label },
  step: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing(3),
    paddingHorizontal: spacing(4),
    paddingVertical: 13,
  },
  number: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors["primary-soft"],
  },
  numberText: { fontFamily: font.bold, fontSize: 13, color: colors["primary-strong"] },
  stepText: {
    flex: 1,
    minWidth: 0,
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.foreground,
  },
  siri: { flexDirection: "row", paddingHorizontal: spacing(4), paddingVertical: 14 },
  done: { fontFamily: font.semibold, fontSize: 14, lineHeight: 20, color: colors.success },
});
