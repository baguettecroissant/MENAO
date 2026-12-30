import type { TeamPermission } from "@menao/core";
import type { Href } from "expo-router";
import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type TextStyle } from "react-native";
import { LinearFill } from "@/components/client-space-kit";
import type { ObjectName } from "@/components/real-object";
import { fr } from "@/i18n/fr";
import { formatDayMonth } from "@/lib/format";
import type { ProMenu, ProMenuBadge } from "@/lib/pro-menu";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proMenu;
const { colors, font } = theme;

export type Item = {
  key: string;
  label: string;
  object: ObjectName;
  href: Href;
  badge?: ProMenuBadge;
  /** Réservée aux places qui ont l'un de ces droits (ADR 0241). */
  team?: readonly TeamPermission[];
};

/**
 * Rubriques qui ne sont ni dans la barre du bas, ni sur la ligne du titre : un objet réel pour
 * chacune, comme sur le site (ADR 0614, 0619).
 */
export const MORE_ITEMS: readonly Item[] = [
  {
    key: "secretaire",
    label: t.secretary,
    object: "combine",
    href: "/pro-secretaire",
    badge: "secretary",
    team: ["secretary"],
  },
  // Carnet privé de chacun (F-481, ADR 0642).
  { key: "notes", label: t.notes, object: "carnet", href: "/pro-notes" },
  {
    key: "vitrine",
    label: fr.proMe.storefront.title,
    object: "cocarde",
    href: "/pro-vitrine",
    badge: "reviews",
    team: ["storefront"],
  },
  {
    key: "entreprise",
    label: fr.proMe.company.title,
    object: "chemise",
    href: "/pro-mon-entreprise",
    badge: "company",
    // Sans aucun de ces droits, la page n'aurait rien à montrer.
    team: ["storefront", "dossier", "subscription", "team", "money"],
  },
];

type SignState = { ok: boolean; label: string };

/** Ce que la plaque dit de la fiche publique ; rien pour un membre de l'équipe (ADR 0241). */
function signState(menu: ProMenu | null): SignState | null {
  if (menu?.example) return { ok: false, label: t.example };
  if (!menu?.visibility) return null;
  const { missing, publicHidden, availability } = menu.visibility;
  if (missing.length > 0) return { ok: false, label: t.state.hidden };
  if (publicHidden) return { ok: false, label: t.state.masked };
  if (availability.kind === "pause") return { ok: false, label: ta.pause };
  if (availability.kind === "conges")
    return { ok: false, label: ta.conges(formatDayMonth(availability.until)) };
  return { ok: true, label: t.state.visible };
}
const ta = fr.proAgenda.availability;

/** Plaque émaillée au nom de l'entreprise ; celle du patron ouvre « Mes disponibilités ». */
export function Sign({ menu, onPress }: { menu: ProMenu | null; onPress: () => void }) {
  const name = menu?.company ?? fr.brand;
  const state = signState(menu);
  const size: TextStyle =
    name.length > 19
      ? { fontSize: 16, lineHeight: 19 }
      : name.length > 13
        ? { fontSize: 18.5, lineHeight: 22 }
        : { fontSize: 23, lineHeight: 27 };
  const plate = (
    <View style={styles.sign}>
      <LinearFill
        stops={[
          [0, "#3158e6"],
          [0.55, "#2546c6"],
          [1, "#1c37a6"],
        ]}
      />
      {/* Reflet de l'émail. */}
      <LinearFill
        diagonal
        stops={[
          [0, "#ffffff", 0.26],
          [0.36, "#ffffff", 0.05],
          [0.38, "#ffffff", 0],
          [1, "#ffffff", 0],
        ]}
      />
      <View style={styles.signRim} />
      <View style={styles.signLine} />
      <View style={styles.screws}>
        <View style={styles.screw} />
        <View style={styles.screw} />
      </View>
      <Text style={[styles.signName, size]} numberOfLines={2}>
        {name}
      </Text>
      {state ? (
        <View style={styles.signState}>
          <View style={[styles.dot, state.ok && styles.dotOk]} />
          <Text style={styles.signStateText} numberOfLines={1}>
            {state.label}
          </Text>
        </View>
      ) : null}
    </View>
  );
  if (!menu?.visibility) return plate;
  return (
    <Tappable
      role="link"
      aria-label={[name, state?.label].filter(Boolean).join(", ")}
      onPress={onPress}
      scaleTo={0.985}
    >
      {plate}
    </Tappable>
  );
}

/** Où faire ce qu'il manque ; la formule ne se règle pas dans l'appli (ADR 0124). */
const MISSING_HREF = {
  validation: "/pro-mon-entreprise",
  abonnement: null,
  paiements: "/pro-paiements",
} as const;

/** Sous la plaque, seulement quand il y a quelque chose à faire ou à savoir sur la fiche. */
export function Note({
  visibility,
  onGo,
}: {
  visibility: NonNullable<ProMenu["visibility"]>;
  onGo: (href: Href) => void;
}) {
  const { missing, publicHidden, availability } = visibility;
  const link = (key: string, text: string, href: Href | null) =>
    href ? (
      <Pressable key={key} role="link" hitSlop={4} onPress={() => onGo(href)}>
        <Text style={styles.noteLink}>{text}</Text>
      </Pressable>
    ) : (
      <Text key={key} style={styles.noteText}>
        {text}
      </Text>
    );
  let text: string;
  let links: ReactNode;
  if (missing.length > 0) {
    text = t.note.hidden;
    links = missing.map((key) => link(key, t.note.missing[key], MISSING_HREF[key]));
  } else if (publicHidden) {
    text = t.note.masked;
    links = link("equipe", t.note.maskedAction, "/contact");
  } else if (availability.kind === "disponible") {
    return null;
  } else {
    text =
      availability.kind === "a_partir_du"
        ? ta.aPartirDu(formatDayMonth(availability.date))
        : t.note.away;
    links = link("disponibilites", t.note.manage, "/pro-disponibilites");
  }
  return (
    <View style={styles.note}>
      <Text style={styles.noteText}>{text}</Text>
      {links}
    </View>
  );
}

const styles = StyleSheet.create({
  sign: {
    minHeight: 84,
    justifyContent: "center",
    alignItems: "center",
    gap: 2,
    paddingVertical: 12,
    paddingHorizontal: 24,
    borderRadius: 14,
    overflow: "hidden",
    backgroundColor: "#2546c6",
  },
  signRim: {
    ...StyleSheet.absoluteFill,
    borderRadius: 14,
    borderWidth: 2.5,
    borderColor: "#f4f6fb",
  },
  signLine: {
    position: "absolute",
    top: 5.5,
    left: 5.5,
    right: 5.5,
    bottom: 5.5,
    borderRadius: 9,
    borderWidth: 1.3,
    borderColor: "rgba(244, 246, 251, 0.95)",
  },
  screws: {
    ...StyleSheet.absoluteFill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 10,
  },
  screw: {
    width: 6,
    height: 6,
    borderRadius: 3,
    borderWidth: 1,
    borderColor: "#7d879c",
    backgroundColor: "#eef1f7",
  },
  signName: {
    fontFamily: font.display,
    letterSpacing: -0.4,
    textAlign: "center",
    color: "#ffffff",
  },
  signState: { flexDirection: "row", alignItems: "center", gap: 7, maxWidth: "100%" },
  signStateText: { flexShrink: 1, fontFamily: font.medium, fontSize: 13, color: "#ffffff" },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#ffb454" },
  dotOk: { backgroundColor: "#5fe3ac" },
  note: {
    alignItems: "flex-start",
    gap: 4,
    marginTop: -4,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: "rgba(255, 180, 84, 0.2)",
  },
  noteText: { fontFamily: font.regular, fontSize: 13, lineHeight: 17.5, color: colors.foreground },
  noteLink: {
    fontFamily: font.semibold,
    fontSize: 13,
    lineHeight: 17.5,
    color: "#8a4205",
    textDecorationLine: "underline",
  },
});
