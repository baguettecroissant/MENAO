import { frenchSpacing } from "@menao/core";
import type { LucideIcon } from "lucide-react-native";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { ToolSwitch } from "@/components/pro/tools-kit";
import { haptic } from "@/lib/haptics";
import { theme } from "@/ui/theme";
import { SAND } from "./board-parts";

const { colors, font, spacing } = theme;

/** Une partie des réglages de l'assistante : son titre, puis ses cartes. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <Text role="heading" style={styles.title}>
        {title}
      </Text>
      {children}
    </View>
  );
}

export const Texts = ({ title, text }: { title: string; text: string }) => (
  <View style={styles.texts}>
    <Text style={styles.strong}>{title}</Text>
    <Text style={styles.detail}>{frenchSpacing(text)}</Text>
  </View>
);

export function SwitchRow({
  title,
  text,
  value,
  onChange,
}: {
  title: string;
  text: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.switchRow}>
      <View style={styles.fill}>
        <Texts title={title} text={text} />
      </View>
      <ToolSwitch label={title} value={value} onChange={onChange} tone="primary" />
    </View>
  );
}

/** Deux ou trois choix côte à côte, sur fond beige. */
export function Choice({
  label,
  options,
  onPick,
}: {
  label: string;
  options: { key: string; text: string; on: boolean; strong?: boolean; icon?: LucideIcon }[];
  onPick: (key: string) => void;
}) {
  return (
    <View role="radiogroup" aria-label={label} style={styles.choice}>
      {options.map(({ key, text, on, strong, icon: Icon }) => {
        const ink = on ? (strong ? "#ffffff" : colors.foreground) : colors["muted-foreground"];
        return (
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
            {Icon ? <Icon size={18} color={ink} /> : null}
            <Text style={[styles.optionText, { color: ink }]}>{text}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export const settings = StyleSheet.create({
  list: {
    ...theme.sheet,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  border: { borderTopWidth: 1, borderTopColor: colors.border },
  strong: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: colors.foreground },
  detail: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  error: { fontFamily: font.medium, fontSize: 14, lineHeight: 20, color: colors.danger },
});

const styles = StyleSheet.create({
  ...settings,
  fill: { flex: 1, minWidth: 0 },
  section: { gap: spacing(2.5) },
  title: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  texts: { gap: 2 },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingHorizontal: spacing(4),
    paddingVertical: 14,
  },
  choice: { flexDirection: "row", padding: 3, borderRadius: 13, backgroundColor: SAND },
  option: {
    flex: 1,
    minHeight: theme.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(2),
    borderRadius: 11,
  },
  optionOn: { backgroundColor: "#ffffff", boxShadow: "0 1px 3px rgba(17, 23, 40, 0.18)" },
  optionStrong: { backgroundColor: colors.ink },
  optionText: { flexShrink: 1, fontFamily: font.semibold, fontSize: 14 },
});
