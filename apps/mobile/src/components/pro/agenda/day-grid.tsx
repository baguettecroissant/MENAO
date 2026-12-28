import {
  agendaItemMovable,
  minutesToTime,
  parisDateTime,
  rangesOn,
  timeToMinutes,
  weekdayOf,
  type HoursRange,
  type Route,
} from "@menao/core";
import { Car, MapPin } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { fr } from "@/i18n/fr";
import { confirmationBadge } from "@/lib/agenda-view";
import type { AgendaEntry } from "@/lib/pro-agenda";
import { theme } from "@/ui/theme";
import { ConfirmationPill, Stripes } from "./agenda-kit";
import { gridSpan, layoutDay, snapMinutes } from "./hour-grid-rules";
import { blockBorder, kindLabel, lookOf, placeOf, titleOf } from "./look";

const { colors, font } = theme;
const tb = fr.proAgenda.board;
/** Hauteur d'une heure, en points. */
const HOUR = 56;
const GUTTER = 46;

type Placed = AgendaEntry & { startMinutes: number; endMinutes: number };

const clock = (minutes: number) => minutesToTime(Math.min(minutes, 23 * 60 + 59)).replace(":", "h");

/**
 * Grille horaire d'une journée (F-202) : horaires de travail en clair, heure actuelle en rouge.
 * Toucher un élément ouvre sa fiche ; appui long : il passe en déplacement, et toucher une heure
 * le pose à cette heure. Toucher une heure libre ajoute un rendez-vous.
 */
export function DayGrid({
  date,
  items,
  hours,
  absent,
  today,
  now,
  canEdit,
  movingId,
  onSelect,
  onStartMove,
  onTapTime,
  routes,
}: {
  date: string;
  items: readonly AgendaEntry[];
  hours: readonly HoursRange[];
  absent: boolean;
  today: string;
  now: Date;
  canEdit: boolean;
  /** Élément en cours de déplacement. */
  movingId: string | null;
  onSelect: (item: AgendaEntry) => void;
  onStartMove: (item: AgendaEntry) => void;
  /** Heure touchée (minutes depuis minuit, au quart d'heure). */
  onTapTime: (minutes: number) => void;
  /** Trajet estimé avant chaque visite ou jour de travaux (F-203). */
  routes?: ReadonlyMap<string, Route>;
}) {
  const placed: Placed[] = items
    .map((item) => {
      const at = parisDateTime(new Date(item.start));
      return {
        ...item,
        day: at.date,
        startMinutes: at.minutes,
        endMinutes: Math.min(24 * 60, at.minutes + Math.max(item.durationMinutes, 15)),
      };
    })
    .filter((p) => p.day === date);
  const span = gridSpan(hours, placed);
  const height = ((span.end - span.start) / 60) * HOUR;
  const yOf = (minutes: number) => ((minutes - span.start) / 60) * HOUR;
  const ranges = rangesOn(hours, weekdayOf(date));
  const nowAt = parisDateTime(now);
  const showNow = date === today && nowAt.minutes >= span.start && nowAt.minutes <= span.end;
  // La première heure a aussi sa marque : un rendez-vous tout en haut de la grille (08h00) doit
  // se lire sans deviner l'heure.
  const hourMarks = Array.from(
    { length: (span.end - span.start) / 60 },
    (_, i) => span.start / 60 + i,
  );

  return (
    <View style={styles.wrap}>
      <View style={[styles.gutter, { height }]}>
        {hourMarks
          // L'heure en cours remplace la marque d'heure qu'elle recouvrirait (lot 101).
          .filter((h) => !showNow || Math.abs(h * 60 - nowAt.minutes) > 12)
          .map((h) => (
            <Text key={h} style={[styles.hour, { top: Math.max(0, yOf(h * 60) - 7) }]}>
              {String(h).padStart(2, "0")}h00
            </Text>
          ))}
        {showNow ? (
          <Text style={[styles.hour, styles.nowLabel, { top: yOf(nowAt.minutes) - 7 }]}>
            {`${String(Math.floor(nowAt.minutes / 60)).padStart(2, "0")}h${String(nowAt.minutes % 60).padStart(2, "0")}`}
          </Text>
        ) : null}
      </View>
      <Pressable
        accessibilityHint={canEdit ? tb.tapToAdd : undefined}
        aria-label={tb.tapToAdd}
        disabled={!canEdit && !movingId}
        onPress={(event) =>
          onTapTime(snapMinutes(span.start + (event.nativeEvent.locationY / HOUR) * 60))
        }
        style={[styles.column, { height }, hours.length > 0 && styles.closed]}
      >
        {ranges.map((r) => (
          <View
            key={r.start}
            pointerEvents="none"
            style={[
              styles.open,
              {
                top: yOf(timeToMinutes(r.start)),
                height: yOf(timeToMinutes(r.end)) - yOf(timeToMinutes(r.start)),
              },
            ]}
          />
        ))}
        {hourMarks.map((h) => (
          <View key={h} pointerEvents="none" style={[styles.line, { top: yOf(h * 60) }]} />
        ))}
        {absent ? <View pointerEvents="none" style={styles.absent} /> : null}
        {routes
          ? layoutDay(placed).map(({ item, column, columns }) => {
              const r = routes.get(item.id);
              if (!r) return null;
              const top = Math.max(0, yOf(item.startMinutes - r.minutes));
              const h = yOf(item.startMinutes) - top - 2;
              if (h < 12) return null;
              return (
                <View
                  key={`trajet-${item.id}`}
                  pointerEvents="none"
                  style={[
                    styles.travel,
                    {
                      top,
                      height: h,
                      left: `${(column / columns) * 100}%`,
                      width: `${100 / columns}%`,
                    },
                  ]}
                >
                  <Car size={11} color={colors["muted-foreground"]} />
                  <Text numberOfLines={1} style={styles.travelText}>
                    {tb.travel.block(r.minutes)}
                  </Text>
                </View>
              );
            })
          : null}
        {layoutDay(placed).map(({ item, column, columns }) => {
          const look = lookOf(item);
          const Icon = look.icon;
          const top = yOf(item.startMinutes);
          // Rendez-vous court : bloc lisible et zone de toucher élargie (F-323).
          const h = Math.max(yOf(item.endMinutes) - top - 2, 28);
          const moving = movingId === item.id;
          const badge = confirmationBadge(item.visit, item.start, now);
          const label = [
            kindLabel(item),
            `${clock(item.startMinutes)} – ${clock(item.endMinutes)}`,
            titleOf(item),
            placeOf(item),
            badge ? tb.confirmation[badge] : null,
          ]
            .filter(Boolean)
            .join(", ");
          return (
            <Pressable
              key={item.id}
              role="button"
              aria-label={label}
              onPress={() => onSelect(item)}
              onLongPress={canEdit && agendaItemMovable(item) ? () => onStartMove(item) : undefined}
              delayLongPress={350}
              hitSlop={{ top: 6, bottom: 6 }}
              style={({ pressed }) => [
                styles.item,
                {
                  top,
                  height: h,
                  left: `${(column / columns) * 100}%`,
                  width: `${100 / columns}%`,
                  backgroundColor: look.bg,
                },
                blockBorder(look),
                moving && styles.moving,
                pressed && styles.pressed,
              ]}
            >
              <Stripes look={look} />
              <View style={styles.itemHead}>
                <Icon size={13} color={look.fg} strokeWidth={2.6} />
                <Text numberOfLines={1} style={[styles.itemTitle, { color: look.fg }]}>
                  {titleOf(item)}
                </Text>
                {item.workDay && columns === 1 ? (
                  <Text style={[styles.itemTag, { color: look.fg }]}>
                    {tb.workDay(item.workDay.index, item.workDay.count)}
                  </Text>
                ) : null}
                {badge ? <ConfirmationPill badge={badge} compact={columns > 1} /> : null}
              </View>
              {h >= 36 ? (
                <Text numberOfLines={1} style={[styles.itemSub, { color: look.fg }]}>
                  {clock(item.startMinutes)} – {clock(item.endMinutes)}
                </Text>
              ) : null}
              {h >= 54 && placeOf(item) ? (
                <View style={styles.itemPlace}>
                  <MapPin size={11} color={look.fg} />
                  <Text numberOfLines={1} style={[styles.itemSub, { color: look.fg }]}>
                    {placeOf(item)}
                  </Text>
                </View>
              ) : null}
            </Pressable>
          );
        })}
        {showNow ? (
          <View pointerEvents="none" style={[styles.now, { top: yOf(nowAt.minutes) }]}>
            <View style={styles.nowDot} />
          </View>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 8,
    paddingRight: 6,
    overflow: "hidden",
  },
  gutter: { width: GUTTER, position: "relative" },
  hour: {
    position: "absolute",
    right: 6,
    fontFamily: font.semibold,
    fontSize: 11,
    color: colors["muted-foreground"],
  },
  nowLabel: { fontFamily: font.bold, color: colors.danger },
  column: { flex: 1, position: "relative" },
  closed: { backgroundColor: colors.background },
  open: { position: "absolute", left: 0, right: 0, backgroundColor: colors.surface },
  line: { position: "absolute", left: 0, right: 0, height: 1, backgroundColor: colors.border },
  absent: {
    ...StyleSheet.absoluteFill,
    backgroundColor: colors["warning-soft"],
    opacity: 0.6,
  },
  // Lot 6 (F-333) : bloc plein, texte blanc, sans liseré.
  item: {
    position: "absolute",
    borderRadius: 8,
    // Liseré blanc : deux blocs pleins côte à côte ou à la suite restent distincts.
    borderWidth: 1,
    borderColor: colors.surface,
    paddingHorizontal: 8,
    paddingVertical: 4,
    gap: 1,
    overflow: "hidden",
  },
  moving: {
    opacity: 0.55,
    transform: [{ scale: 0.97 }],
    shadowColor: "#111728",
    shadowOpacity: 0.25,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
  },
  pressed: { opacity: 0.8 },
  travel: {
    position: "absolute",
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    borderRadius: 6,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors["border-strong"],
    overflow: "hidden",
  },
  travelText: { fontFamily: font.semibold, fontSize: 11, color: colors["muted-foreground"] },
  itemHead: { flexDirection: "row", alignItems: "center", gap: 4 },
  itemTitle: { flex: 1, fontFamily: font.bold, fontSize: 12.5 },
  itemTag: { fontFamily: font.bold, fontSize: 10.5 },
  itemSub: { fontFamily: font.medium, fontSize: 11.5 },
  itemPlace: { flexDirection: "row", alignItems: "center", gap: 3 },
  now: { position: "absolute", left: 0, right: 0, height: 2, backgroundColor: colors.danger },
  nowDot: {
    position: "absolute",
    left: -4,
    top: -4,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.danger,
  },
});
