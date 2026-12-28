import type { TodoItem } from "@menao/core";
import type { Href } from "expo-router";
import { StyleSheet, Text, View } from "react-native";
import Animated, { FadeInDown, ReduceMotion, ZoomIn } from "react-native-reanimated";
import { DayLeaf, RealObject, type ObjectName } from "@/components/real-object";
import { fr } from "@/i18n/fr";
import { formatDayAndTime } from "@/lib/format";
import { theme } from "@/ui/theme";

const t = fr.proDashboard;
const buttons = fr.proLiveHome.todoButtons;
const { colors, font, spacing } = theme;

export type TodoLine = {
  key: string;
  /** Objet réel, le même que sur le site (F-376) ; `day` : feuille d'éphéméride à cette date. */
  object: ObjectName;
  day?: string;
  title: string;
  /** Les travaux concernés, quand il y en a : mis en avant, le titre au-dessus. */
  subject?: string;
  detail: string;
  /** Bouton de la première ligne : « Voir la demande », « Préparer le devis ». */
  action: string;
  href: Href;
};

/** Objet de la ligne, ou la feuille du jour pour un rendez-vous. */
export function LineObject({ line: l, size }: { line: TodoLine; size: number }) {
  return l.day ? (
    <DayLeaf iso={l.day} width={size * 0.86} />
  ) : (
    <RealObject name={l.object} width={size} height={size} />
  );
}

/** Ligne affichée pour chaque élément de `artisanTodo` (@menao/core), comme sur le site. */
export function line(item: TodoItem): TodoLine {
  const action = buttons[item.kind];
  switch (item.kind) {
    case "demande":
      return {
        key: `demande-${item.id}`,
        object: "lettre",
        title: t.todo.demande,
        subject: item.title,
        detail: item.place,
        action,
        href: `/opportunite/${item.id}`,
      };
    case "rdv": {
      const { time } = formatDayAndTime(item.at);
      return {
        key: `rdv-${item.appointment}-${item.chantierId}`,
        object: "ephemeride",
        day: item.at,
        title: item.appointment === "visite" ? t.todo.visite(time) : t.todo.demarrage(time),
        subject: item.title,
        detail: item.place,
        action,
        href: `/pro-chantier/${item.chantierId}`,
      };
    }
    case "devis":
      return {
        key: `devis-${item.chantierId}`,
        object: "signature",
        title: t.todo.devis,
        subject: item.title,
        detail: item.place,
        action,
        href: `/pro-chantier/${item.chantierId}/devis`,
      };
    case "documents":
      return {
        key: "documents",
        object: "chemise",
        title: t.todo.documents,
        detail: item.types.map((type) => fr.proDossier.documents[type]).join(", "),
        action,
        href:
          item.types.length === 1
            ? { pathname: "/pro-document", params: { type: item.types[0] } }
            : "/pro-documents",
      };
    case "urssaf":
      return {
        key: "urssaf",
        object: "chemise",
        title: t.todo.urssaf,
        detail: t.todo.urssafHint,
        action,
        href: { pathname: "/pro-document", params: { type: "urssaf" } },
      };
    case "paiements":
      return {
        key: "paiements",
        object: "terminal",
        title: t.todo.paiements,
        detail: t.todo.paiementsHint,
        action,
        href: "/pro-paiements",
      };
    case "avis":
      return {
        key: "avis",
        object: "etoile",
        title: t.todo.avis(item.count),
        detail: t.todo.avisHint,
        action,
        href: "/pro-avis",
      };
    case "cadeau":
      return {
        key: "cadeau",
        object: "colis",
        title: t.todo.cadeau,
        detail: t.todo.cadeauHint,
        action,
        href: "/pro-cadeau",
      };
  }
}

/** Plus rien à faire : une tasse de café, et c'est dit. */
export function AllDone() {
  return (
    <Animated.View
      entering={FadeInDown.duration(320).reduceMotion(ReduceMotion.System)}
      style={styles.done}
    >
      <Animated.View
        entering={ZoomIn.delay(120).springify().damping(12).reduceMotion(ReduceMotion.System)}
      >
        <RealObject name="cafe" width={58} height={52} />
      </Animated.View>
      <View style={styles.doneText}>
        <Text style={styles.doneTitle}>{t.allDone}</Text>
        <Text style={styles.doneHint}>{t.allDoneHint}</Text>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  done: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3.5),
    padding: spacing(4),
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  doneText: { flex: 1, gap: 2 },
  doneTitle: { fontFamily: font.semibold, fontSize: 16, color: colors.foreground },
  doneHint: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
});
