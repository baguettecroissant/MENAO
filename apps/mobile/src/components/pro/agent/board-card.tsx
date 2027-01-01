import type { ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { frenchSpacing } from "@menao/core";
import { theme } from "@/ui/theme";
import { arriving } from "./board-parts";

const { colors, font, spacing } = theme;

/** Le haut d'une carte de la pile : ce qui vient de partir, ce qu'elle propose et ce qu'elle en dit. */
export function CardBody({
  sent,
  title,
  said,
  children,
}: {
  sent?: ReactNode;
  title: string;
  said?: string | undefined;
  children: ReactNode;
}) {
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="interactive"
      contentContainerStyle={styles.body}
    >
      {sent}
      <Animated.View entering={arriving} style={styles.card}>
        <Text role="heading" style={styles.title}>
          {frenchSpacing(title)}
        </Text>
        {said ? <Text style={styles.said}>{frenchSpacing(said)}</Text> : null}
        {children}
      </Animated.View>
    </ScrollView>
  );
}

/** Le bas d'une carte : le refus éventuel, le bouton, les autres choix. */
export function CardFoot({ error, children }: { error?: string | null; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.foot, { paddingBottom: Math.max(14, insets.bottom) }]}>
      {error ? (
        <Text role="alert" style={styles.error}>
          {frenchSpacing(error)}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

export function Quiet({
  label,
  disabled = false,
  danger = false,
  onPress,
}: {
  label: string;
  disabled?: boolean;
  danger?: boolean;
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
      <Text style={[styles.quietText, danger && styles.danger]}>{label}</Text>
    </Pressable>
  );
}

export const cardText = StyleSheet.create({
  title: {
    fontFamily: font.display,
    fontSize: 22,
    lineHeight: 27,
    letterSpacing: -0.6,
    color: colors.foreground,
  },
  said: { fontFamily: font.regular, fontSize: 17, lineHeight: 25, color: colors.foreground },
});

const styles = StyleSheet.create({
  ...cardText,
  pressed: { opacity: 0.6 },
  body: {
    width: "100%",
    maxWidth: 640,
    alignSelf: "center",
    gap: 14,
    padding: spacing(4),
  },
  card: { gap: 14 },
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
  quiet: { minHeight: theme.touchTarget, justifyContent: "center", paddingHorizontal: spacing(2) },
  danger: { color: colors.danger },
  quietText: { fontFamily: font.semibold, fontSize: 14, color: colors["muted-foreground"] },
});
