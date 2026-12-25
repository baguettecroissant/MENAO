import type { IllustrationName } from "@menao/ui-tokens";
import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { EMPTY_OBJECTS, RealObject, type ObjectName } from "@/components/real-object";
import { theme } from "@/ui/theme";

const { colors, font, radius, spacing } = theme;

/** Cadre en pointillés d'une liste vide : objet réel, titre éventuel, texte, action facultative. */
export function EmptyState({
  illustration = "documents",
  object = EMPTY_OBJECTS[illustration],
  title,
  children,
  action,
}: {
  illustration?: IllustrationName;
  /** Objet posé à la place de celui de la liste (« colis » pour un cadeau). */
  object?: ObjectName;
  title?: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <View style={styles.frame}>
      <RealObject name={object} width={116} height={96} />
      {title ? <Text style={styles.title}>{title}</Text> : null}
      {children ? <Text style={styles.text}>{children}</Text> : null}
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: spacing(8),
    paddingHorizontal: spacing(6),
    borderRadius: radius.card,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  title: {
    fontFamily: font.medium,
    fontSize: 17,
    color: colors.foreground,
    textAlign: "center",
  },
  text: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
    textAlign: "center",
  },
});
