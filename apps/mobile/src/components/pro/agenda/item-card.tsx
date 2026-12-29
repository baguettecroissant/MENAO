import { agentRouteUrl, type DayFree, type Route } from "@menao/core";
import { Headset, Navigation } from "lucide-react-native";
import type { ReactNode } from "react";
import { Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import { confirmationBadge } from "@/lib/agenda-view";
import { useAssistant } from "@/lib/assistant";
import { formatClock, formatDayAndTime, formatTime, keepTogether } from "@/lib/format";
import type { AgendaEntry } from "@/lib/pro-agenda";
import { theme } from "@/ui/theme";
import { ConfirmationPill } from "./agenda-kit";
import { cardStyle, colorOf, detailOf, kindLabel, titleOf } from "./look";

const { colors, font } = theme;
const tb = fr.proAgenda.board;

const endOf = (item: AgendaEntry) =>
  new Date(new Date(item.start).getTime() + item.durationMinutes * 60_000).toISOString();

/** « mardi 29 décembre » (jour civil AAAA-MM-JJ). */
export const dayName = (date: string) => formatDayAndTime(`${date}T12:00:00Z`).day;

export const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** « Visite · 14h00 – 15h30 · Terrasse bois », pour le lecteur d'écran. */
export const itemLabel = (item: AgendaEntry) =>
  [
    kindLabel(item),
    `${formatTime(item.start)} – ${formatTime(endOf(item))}`,
    titleOf(item),
    item.workDay ? tb.workDayLong(item.workDay.index, item.workDay.count) : null,
  ]
    .filter(Boolean)
    .join(" · ");

/** « Journée libre », « Matin libre », « Libre 14h30 – 17h30 ». */
export const freeText = (free: DayFree) =>
  free.kind === "plages"
    ? tb.free.ranges(
        free.ranges.map((r) => `${formatClock(r.start)}\u00a0–\u00a0${formatClock(r.end)}`),
      )
    : tb.free[free.kind];

/** Départ conseillé et itinéraire du prochain rendez-vous du jour. */
export type NextUp = { travel: Route | null; where: string | null };

/**
 * Carte d'un rendez-vous (F-451), comme sur le site : heure et type en couleur, titre, client et
 * ville. Le prochain rendez-vous du jour porte en plus l'heure de départ et l'itinéraire.
 */
export function ItemCard({
  item,
  thumb = null,
  next = null,
  onOpen,
}: {
  item: AgendaEntry;
  /** Photo du chantier, à droite. */
  thumb?: ReactNode;
  next?: NextUp | null;
  onOpen: () => void;
}) {
  const { name } = useAssistant();
  const c = colorOf(item);
  const badge = confirmationBadge(item.visit, item.start, new Date());
  const detail = detailOf(item);
  const where = next?.where ?? null;
  return (
    <View style={[styles.card, cardStyle(item)]}>
      <Pressable
        role="button"
        aria-label={itemLabel(item)}
        onPress={onOpen}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}
      >
        <View style={styles.texts}>
          <Text style={[styles.time, { color: c.fg }]}>
            <Text style={styles.hours}>
              {formatTime(item.start)} – {formatTime(endOf(item))}
            </Text>{" "}
            · {kindLabel(item)}
            {item.workDay && item.workDay.count > 1
              ? `, ${tb.workDayLong(item.workDay.index, item.workDay.count)}`
              : ""}
          </Text>
          <Text numberOfLines={2} style={styles.title}>
            {keepTogether(titleOf(item))}
          </Text>
          {detail ? (
            <Text numberOfLines={1} style={styles.detail}>
              {detail}
            </Text>
          ) : null}
          {item.secretary ? (
            <View style={styles.taken}>
              <Headset size={14} color={colors["muted-foreground"]} />
              <Text style={styles.detail}>{tb.takenBy(name)}</Text>
            </View>
          ) : null}
          {badge ? (
            <View style={styles.badge}>
              <ConfirmationPill badge={badge} />
            </View>
          ) : null}
        </View>
        {thumb}
      </Pressable>
      {next && (next.travel || where) ? (
        <View style={[styles.next, { borderTopColor: c.edge }]}>
          {next.travel ? (
            <Text style={styles.leave}>
              {tb.travel.leave(formatTime(next.travel.departAt), next.travel.minutes)}
            </Text>
          ) : null}
          {where ? (
            <Pressable
              role="button"
              aria-label={tb.panel.route}
              hitSlop={4}
              onPress={() => {
                void Linking.openURL(
                  agentRouteUrl(where, Platform.OS === "ios" ? "apple" : "google"),
                );
              }}
              style={({ pressed }) => [styles.route, pressed && styles.pressed]}
            >
              <Navigation size={16} color={colors.surface} />
              <Text style={styles.routeText}>{tb.panel.route}</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 16 },
  main: { flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 14 },
  pressed: { opacity: 0.7 },
  texts: { flex: 1, gap: 3 },
  time: { fontFamily: font.semibold, fontSize: 13.5, lineHeight: 18 },
  hours: { fontFamily: font.bold },
  title: { fontFamily: font.semibold, fontSize: 16.5, lineHeight: 22, color: colors.foreground },
  detail: {
    flexShrink: 1,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  taken: { flexDirection: "row", alignItems: "center", gap: 5 },
  badge: { flexDirection: "row", marginTop: 4 },
  next: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 14,
    paddingVertical: 11,
    borderTopWidth: 1,
  },
  leave: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: 14.5,
    lineHeight: 20,
    color: colors.foreground,
  },
  route: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    minHeight: 40,
    paddingHorizontal: 15,
    borderRadius: 20,
    backgroundColor: colors.primary,
  },
  routeText: { fontFamily: font.semibold, fontSize: 14, color: colors.surface },
});
