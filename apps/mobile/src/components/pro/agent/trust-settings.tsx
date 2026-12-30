import {
  frenchSpacing,
  parseAgentTrust,
  TRUST_DELAYS,
  TRUST_GESTURES,
  type AgentTrust,
} from "@menao/core";
import { LockKeyhole } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import type { Agent } from "@/lib/agent";
import { useAssistant } from "@/lib/assistant";
import { useExamplesActive } from "@/lib/examples";
import { haptic } from "@/lib/haptics";
import { setTrust, setTrustDelay, useBoardRead } from "@/lib/preparations";
import { theme } from "@/ui/theme";
import { SAND } from "./board-parts";

const t = fr.proAgent.board.trust;
const { colors, font, spacing } = theme;

function Choice({
  label,
  options,
  onPick,
}: {
  label: string;
  options: { key: string; text: string; on: boolean; strong?: boolean }[];
  onPick: (key: string) => void;
}) {
  return (
    <View role="radiogroup" aria-label={label} style={styles.choice}>
      {options.map(({ key, text, on, strong }) => (
        <Pressable
          key={key}
          role="radio"
          aria-checked={on}
          onPress={() => {
            if (on) return;
            haptic.select();
            onPick(key);
          }}
          style={[styles.option, on && (strong ? styles.optionStrong : styles.optionOn)]}
        >
          <Text
            style={[
              styles.optionText,
              on && (strong ? styles.optionTextStrong : styles.optionTextOn),
            ]}
          >
            {text}
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

const Texts = ({ title, text }: { title: string; text: string }) => (
  <View style={styles.texts}>
    <Text style={styles.strong}>{title}</Text>
    <Text style={styles.detail}>{frenchSpacing(text)}</Text>
  </View>
);

/**
 * « Avant chaque envoi », ou « Ce que Manon fait seule » (F-483, ADR 0644), comme sur le site :
 * l'artisan décide geste par geste. « Faire seule » ne se montre que si la base l'ouvre ; rien ne
 * s'affiche pour l'équipe ni dans les exemples.
 */
export function TrustSettings({ agent }: { agent: Agent }) {
  const { name, voice } = useAssistant();
  const m = voice.gender === "m";
  const { refresh } = useBoardRead();
  const examples = useExamplesActive();
  const read = parseAgentTrust(agent.thread?.reglages);
  // Choix affiché tout de suite ; un refus le ramène à celui de la base.
  const [pending, setPending] = useState<AgentTrust | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!read || examples) return null;
  const now = pending ?? read;
  const change = async (next: AgentTrust, act: Promise<string | null>) => {
    setPending(next);
    const refused = await act.catch(() => fr.proAgent.board.failed);
    setError(refused);
    if (refused) setPending(null);
    void agent.refresh();
    void refresh();
  };
  return (
    <View style={styles.section}>
      <Text role="heading" style={styles.title}>
        {now.ouverte ? t.title(name, m) : t.before}
      </Text>
      {error ? (
        <Text role="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
      {now.ouverte ? (
        <View style={styles.list}>
          {TRUST_GESTURES.map((g, at) => {
            const [title, detail] = t.gestures[g] ?? [g, ""];
            return (
              <View key={g} style={[styles.row, at > 0 && styles.border]}>
                <Texts title={title} text={detail} />
                <Choice
                  label={title}
                  options={[
                    { key: "demander", text: t.ask, on: !now.seule[g] },
                    { key: "seule", text: t.alone(m), on: now.seule[g], strong: true },
                  ]}
                  onPick={(key) => {
                    const alone = key === "seule";
                    void change(
                      { ...now, seule: { ...now.seule, [g]: alone } },
                      setTrust(g, alone),
                    );
                  }}
                />
              </View>
            );
          })}
        </View>
      ) : null}
      <View style={styles.list}>
        <View style={styles.row}>
          <Texts title={t.delay} text={t.delayText} />
          <Choice
            label={t.delay}
            options={TRUST_DELAYS.map((d) => ({
              key: String(d),
              text: frenchSpacing(t.minutes(d)),
              on: now.delai === d,
            }))}
            onPick={(key) => {
              const delai = TRUST_DELAYS.find((d) => String(d) === key) ?? 10;
              void change({ ...now, delai }, setTrustDelay(delai));
            }}
          />
        </View>
        <View style={[styles.row, styles.border]}>
          <Texts title={t.quiet} text={t.quietText} />
        </View>
      </View>
      <View style={[styles.list, styles.lock]}>
        <LockKeyhole size={20} color={colors["muted-foreground"]} style={styles.lockIcon} />
        <View style={styles.fill}>
          <Texts title={t.always} text={t.alwaysText} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  section: { gap: spacing(2.5) },
  title: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  error: { fontFamily: font.medium, fontSize: 14, color: colors.danger },
  list: {
    ...theme.sheet,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  row: { gap: spacing(2.5), paddingHorizontal: spacing(4), paddingVertical: 14 },
  border: { borderTopWidth: 1, borderTopColor: colors.border },
  texts: { gap: 2 },
  strong: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: colors.foreground },
  detail: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  choice: { flexDirection: "row", padding: 3, borderRadius: 13, backgroundColor: SAND },
  option: {
    flex: 1,
    minHeight: theme.touchTarget,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 11,
  },
  optionOn: { backgroundColor: "#ffffff", boxShadow: "0 1px 3px rgba(17, 23, 40, 0.18)" },
  optionStrong: { backgroundColor: colors.ink },
  optionText: { fontFamily: font.semibold, fontSize: 14, color: colors["muted-foreground"] },
  optionTextOn: { color: colors.foreground },
  optionTextStrong: { color: "#ffffff" },
  lock: {
    flexDirection: "row",
    gap: spacing(3),
    paddingHorizontal: spacing(4),
    paddingVertical: 14,
  },
  lockIcon: { marginTop: 1 },
});
