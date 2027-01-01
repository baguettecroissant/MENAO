import {
  AGENT_EVENING_TIMES,
  AGENT_MORNING_HOURS,
  type AgentPreferences,
  clockSaid,
  frenchSpacing,
} from "@menao/core";
import { MessageSquare, Phone } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import { useAssistant } from "@/lib/assistant";
import { voiceIncluded } from "@/lib/assistant-voice";
import { haptic } from "@/lib/haptics";
import { theme } from "@/ui/theme";
import { Choice, Section, settings as kit, SwitchRow, Texts } from "./settings-kit";

const t = fr.proAgent.memory;
const { colors, font, spacing } = theme;

/** Cinq heures à toucher. */
function Hours({
  label,
  list,
  value,
  onPick,
}: {
  label: string;
  /** En minutes depuis minuit. */
  list: readonly number[];
  value: number;
  onPick: (minutes: number) => void;
}) {
  return (
    <View role="radiogroup" aria-label={label} style={styles.hours}>
      {list.map((minutes) => {
        const on = value === minutes;
        return (
          <Pressable
            key={minutes}
            role="radio"
            aria-checked={on}
            onPress={() => {
              if (on) return;
              haptic.select();
              onPick(minutes);
            }}
            style={[styles.hour, on && styles.hourOn]}
          >
            <Text
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={[styles.hourText, on && styles.hourTextOn]}
            >
              {frenchSpacing(clockSaid(minutes))}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Un point : en route ou non, écrit ou à voix haute, et son heure. */
function Point({
  title,
  text,
  on,
  onToggle,
  calls,
  onCalls,
  children,
}: {
  title: string;
  text: string;
  on: boolean;
  onToggle: (on: boolean) => void;
  /** `undefined` : elle ne peut qu'écrire ici. */
  calls: boolean | undefined;
  onCalls: (calls: boolean) => void;
  children: ReactNode;
}) {
  const { il } = useAssistant();
  return (
    <>
      <SwitchRow title={title} text={text} value={on} onChange={onToggle} />
      {on ? (
        <View style={styles.details}>
          {calls === undefined ? null : (
            <Choice
              label={title}
              options={[
                { key: "ecrit", text: t.writes(il), icon: MessageSquare, on: !calls },
                { key: "appelle", text: t.calls(il), icon: Phone, on: calls },
              ]}
              onPick={(key) => onCalls(key === "appelle")}
            />
          )}
          {children}
        </View>
      ) : null}
    </>
  );
}

/**
 * « Quand vous faites le point » (F-510, ADR 0669), comme sur le site : soir et matin, chacun son
 * interrupteur, son heure, et s'il s'écrit ou s'il se fait à voix haute. Les appels sont éteints tant
 * qu'il ne les choisit pas.
 */
export function PointsSettings({
  settings,
  onChange,
  worker,
}: {
  settings: AgentPreferences;
  onChange: (change: Partial<AgentPreferences>) => Promise<void>;
  /** Un ouvrier n'a que le point du matin, écrit. */
  worker: boolean;
}) {
  const { il, voice } = useAssistant();
  const [refused, setRefused] = useState(false);
  const { points } = settings;
  const callable = points && !worker;
  const choose = (change: Partial<NonNullable<typeof points>>) => {
    if (!points) return;
    const calls = change.soir_appel || change.matin_appel;
    if (calls && !points.appels) return setRefused(true);
    setRefused(false);
    void onChange({ points: { ...points, ...change } });
    if (calls) void voiceIncluded();
  };
  const rings = (settings.soir && points?.soir_appel) || (settings.matin && points?.matin_appel);
  const evening = points?.soir_appel
    ? voice.gender === "m"
      ? t.eveningTextHe
      : t.eveningText
    : t.eveningWritten;
  return (
    <Section title={t.moments}>
      <View style={kit.list}>
        {worker ? null : (
          <Point
            title={t.evening}
            text={evening}
            on={settings.soir}
            onToggle={(soir) => void onChange({ soir })}
            calls={callable ? points.soir_appel : undefined}
            onCalls={(soir_appel) => choose({ soir_appel })}
          >
            {points ? (
              <Hours
                label={t.hour(t.evening)}
                list={AGENT_EVENING_TIMES}
                value={points.soir_a}
                onPick={(at) =>
                  choose({ soir_a: AGENT_EVENING_TIMES.find((time) => time === at) ?? 1110 })
                }
              />
            ) : null}
          </Point>
        )}
        <View style={!worker && kit.border}>
          <Point
            title={t.morning}
            text={t.morningText}
            on={settings.matin}
            onToggle={(matin) => void onChange({ matin })}
            calls={callable ? points.matin_appel : undefined}
            onCalls={(matin_appel) => choose({ matin_appel })}
          >
            <Hours
              label={t.hour(t.morning)}
              list={AGENT_MORNING_HOURS.map((hour) => hour * 60)}
              value={settings.heure * 60}
              onPick={(at) => void onChange({ heure: at / 60 })}
            />
          </Point>
        </View>
        {/* Sans prix ni lien : rien ne s'achète dans l'application. */}
        {refused ? (
          <Text role="alert" style={[styles.refused, kit.border]}>
            {frenchSpacing(fr.proAgent.talk.troubles.formule)}
          </Text>
        ) : null}
        {rings ? (
          <View style={[styles.once, kit.border]}>
            <Texts title={t.once(il)} text={t.onceText(il)} />
          </View>
        ) : null}
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  details: { gap: spacing(3), paddingHorizontal: spacing(4), paddingBottom: spacing(4) },
  hours: { flexDirection: "row", gap: 6 },
  hour: {
    flex: 1,
    minHeight: theme.touchTarget,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  hourOn: { borderColor: colors.primary, backgroundColor: colors["primary-soft"] },
  hourText: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  hourTextOn: { color: colors["primary-strong"] },
  refused: {
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3),
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors.foreground,
  },
  once: { paddingHorizontal: spacing(4), paddingVertical: spacing(3) },
});
