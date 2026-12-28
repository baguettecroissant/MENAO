import {
  absenceOn,
  addDays,
  dayRoutes,
  freeDays,
  mondayOf,
  monthWeeks,
  movedItem,
  parisDateTime,
  parisToday,
  shiftMonth,
  teamCan,
  weekDates,
  type AgendaMove,
  type Route,
} from "@menao/core";
import { router, useFocusEffect } from "expo-router";
import { ChevronLeft, ChevronRight, Plus, X } from "lucide-react-native";
import { useCallback, useRef, useState } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import { SlotsSheet } from "@/components/messages/rich";
import { FicheButton, FicheScreen, PillTabs } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { examplesActive } from "@/lib/examples";
import {
  formatCivilDay,
  formatDayAndTime,
  formatDuration,
  formatMonthName,
  formatTime,
} from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { loadAgendaView, refreshAgendaSnapshot } from "@/lib/agenda-offline";
import { confirmationBadge, inWindow } from "@/lib/agenda-view";
import { syncPhoneCalendar } from "@/lib/phone-calendar";
import {
  loadAgendaChoices,
  loadAgendaTravel,
  moveAgendaItem,
  type AgendaChantierInfo,
  type AgendaEntry,
} from "@/lib/pro-agenda";
import { useTeamPosition } from "@/lib/team";
import { takeAgendaDay } from "@/lib/agenda-jump";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Skeleton, Tappable, toast } from "@/ui";
import { theme } from "@/ui/theme";
import { AgendaLegend, ConfirmationPill, OfflineBanner } from "./agenda-kit";
import { DayGrid } from "./day-grid";
import { dayHeadline, dayTravel } from "./hour-grid-rules";
import { ItemSheet } from "./item-sheet";
import { dotStyle, lookOf, placeOf, titleOf, type Look } from "./look";
import { MonthGrid } from "./month-grid";

const { colors, font } = theme;
const t = fr.proAgenda;
const tb = t.board;
const INITIALS = fr.proLive.weekdays;
/** Glissé horizontal minimal (points) pour changer de jour. */
const SWIPE = 60;

export type AppView = "jour" | "mois";
type Confirm = { item: AgendaEntry; move: AgendaMove; undo: AgendaMove | null; notify: boolean };

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Agenda de l'appli (F-202, maquette lot 89) : vue Jour (bande des jours, résumé, grille horaire)
 * et vue Mois (grille du mois, liste du jour touché), fiche en feuille, création et déplacement.
 */
export function AgendaApp({
  initialView,
  initialDate,
}: {
  initialView: AppView;
  initialDate: string | null;
}) {
  const today = parisToday();
  const [view, setView] = useState<AppView>(initialView);
  const [date, setDate] = useState(initialDate ?? today);
  const [selected, setSelected] = useState<AgendaEntry | null>(null);
  const [moving, setMoving] = useState<AgendaEntry | null>(null);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  // Visite annulée avec « Proposer d'autres créneaux » : conversation du chantier (lot 6).
  const [slotsFor, setSlotsFor] = useState<string | null>(null);
  const position = useTeamPosition();
  const example = examplesActive();
  const allowed = (!position || teamCan(position, "agenda")) && !example;

  const range =
    view === "jour"
      ? { first: mondayOf(date), last: addDays(mondayOf(date), 6) }
      : (() => {
          const days = monthWeeks(date).flat();
          return { first: days[0] ?? date, last: days[days.length - 1] ?? date };
        })();
  const [data, reload] = useFocusData(
    useCallback(() => loadAgendaView(range.first, range.last), [range.first, range.last]),
  );
  // Hors connexion (lot 6, F-333) : agenda gardé des 14 jours, en lecture seule.
  const offline = data?.offline ?? null;
  const canEdit = allowed && !offline;
  // Les 14 prochains jours gardés sur le téléphone, mis à jour à l'affichage.
  useFocusEffect(
    useCallback(() => {
      if (!example) void refreshAgendaSnapshot();
    }, [example]),
  );
  const [choices] = useFocusData(useCallback(() => loadAgendaChoices(), []));
  const [travel] = useFocusData(useCallback(() => loadAgendaTravel(), []));
  // Retour d'un rendez-vous ou d'un créneau enregistré à une autre date : l'agenda y va (F-263).
  useFocusEffect(
    useCallback(() => {
      const jump = takeAgendaDay();
      if (jump) setDate(jump);
    }, []),
  );
  // Calendrier du téléphone (ADR 0203) : synchronisé à l'affichage, l'agenda relu ensuite.
  useFocusEffect(
    useCallback(() => {
      if (!canEdit) return;
      let active = true;
      void syncPhoneCalendar().then((result) => {
        if (active && result === "ok") void reload();
      });
      return () => {
        active = false;
      };
    }, [reload, canEdit]),
  );

  const touch = useRef<{ x: number; y: number } | null>(null);
  const current = data && data.first === range.first ? data : null;
  const items = current?.items ?? [];
  const info = (id: string | null): AgendaChantierInfo | null =>
    (id && choices?.chantierInfo[id]) || null;
  const dayItems = items.filter((i) => parisDateTime(new Date(i.start)).date === date);
  const headline = dayHeadline(items, date);
  const routes = travel ? dayRoutes(items, travel.points, travel.home) : new Map<string, Route>();
  const trip = dayTravel(
    routes,
    dayItems.map((i) => i.id),
  );
  const absent = current ? absenceOn(current.absences, date) : null;

  async function save(move: AgendaMove, notify: boolean, undo: AgendaMove | null) {
    const failed = await moveAgendaItem(move, notify);
    if (failed) {
      toast.error(failed);
      return;
    }
    void syncPhoneCalendar({ force: true });
    await reload();
    void refreshAgendaSnapshot({ force: true });
    if (undo) {
      toast.undo(tb.move.moved, tb.move.undo, () => {
        void moveAgendaItem(undo, notify).then(async (e) => {
          if (e) toast.error(e);
          await reload();
        });
      });
    } else toast.success(tb.move.moved);
  }

  function place(minutes: number) {
    if (!moving) {
      if (!canEdit) return;
      const start = Math.min(minutes, 22 * 60);
      router.push({
        pathname: "/pro-agenda/nouveau",
        params: { date, debut: hhmm(start), fin: hhmm(start + 60) },
      });
      return;
    }
    const item = moving;
    setMoving(null);
    const move = movedItem(item, {
      date,
      startMinutes: minutes,
      durationMinutes: item.durationMinutes,
    });
    if (!move) return;
    const at = parisDateTime(new Date(item.start));
    const undo = movedItem(item, {
      date: at.date,
      startMinutes: at.minutes,
      durationMinutes: item.durationMinutes,
    });
    if (item.kind === "visite" || item.kind === "chantier") {
      setConfirm({ item, move, undo, notify: true });
      return;
    }
    void save(move, false, undo);
  }

  function shift(direction: 1 | -1) {
    haptic.select();
    if (view === "mois") setDate(shiftMonth(date, direction));
    else setDate(addDays(date, direction));
  }

  const addButton = canEdit ? (
    <Tappable
      role="button"
      aria-label={tb.newItem}
      onPress={() => router.push({ pathname: "/pro-agenda/nouveau", params: { date } })}
      style={styles.round}
    >
      <Plus size={22} color={colors.surface} />
    </Tappable>
  ) : undefined;

  if (data === undefined) {
    return (
      <FicheScreen title={t.title} right={addButton}>
        <View role="progressbar" aria-label={fr.nav.loading} aria-busy style={styles.skeleton}>
          <Skeleton height={64} />
          <Skeleton width="60%" height={20} />
          <Skeleton height={420} />
        </View>
      </FicheScreen>
    );
  }

  const month = date.slice(0, 7);
  const monthFree = current
    ? new Set(
        freeDays({
          from: range.first,
          days: 42,
          hours: current.hours,
          absences: current.absences,
          items,
        }).filter((d) => d >= today),
      )
    : new Set<string>();

  return (
    <FicheScreen title={t.title} right={addButton} onRefresh={reload}>
      <View style={styles.top}>
        <View style={styles.topRow}>
          <Text role="heading" style={[styles.month, styles.flex]}>
            {capitalize(formatMonthName(month))} {month.slice(0, 4)}
          </Text>
          {/* Vue du mois : les flèches à côté du nom du mois. */}
          {view === "mois" ? (
            <>
              <Tappable
                role="button"
                aria-label={tb.previousMonth}
                onPress={() => shift(-1)}
                hitSlop={4}
                style={styles.monthArrow}
              >
                <ChevronLeft size={18} color={colors.foreground} />
              </Tappable>
              <Tappable
                role="button"
                aria-label={tb.nextMonth}
                onPress={() => shift(1)}
                hitSlop={4}
                style={styles.monthArrow}
              >
                <ChevronRight size={18} color={colors.foreground} />
              </Tappable>
            </>
          ) : null}
        </View>
        <View style={styles.topRow}>
          <View style={styles.tabs}>
            <PillTabs
              label={tb.viewsLabel}
              options={[
                { value: "jour", label: tb.views.jour },
                { value: "mois", label: tb.views.mois },
              ]}
              value={view}
              onChange={(v) => setView(v)}
            />
          </View>
          {view === "mois" && month !== today.slice(0, 7) ? (
            <Tappable
              role="button"
              onPress={() => {
                haptic.select();
                setDate(today);
              }}
              style={styles.todayButton}
            >
              <Text style={styles.todayButtonText}>{tb.today}</Text>
            </Tappable>
          ) : null}
        </View>
      </View>
      {data === null ? <Notice tone="error">{tb.error}</Notice> : null}
      {offline ? <OfflineBanner savedAt={offline.savedAt} /> : null}
      {offline && !inWindow(date, offline) ? (
        <Notice tone="info">{tb.offline.outside}</Notice>
      ) : null}

      {view === "jour" ? (
        <>
          <View style={styles.stripRow}>
            <Tappable
              role="button"
              aria-label={tb.previousWeek}
              onPress={() => setDate(addDays(date, -7))}
              style={styles.arrow}
            >
              <ChevronLeft size={18} color={colors.foreground} />
            </Tappable>
            <View role="tablist" aria-label={t.daysLabel} style={styles.strip}>
              {weekDates(date).map((d, i) => {
                const on = d === date;
                const dots: Look[] = [];
                for (const x of items) {
                  if (parisDateTime(new Date(x.start)).date !== d) continue;
                  const look = lookOf(x);
                  if (!dots.some((l) => l.kind === look.kind)) dots.push(look);
                }
                const away = current ? absenceOn(current.absences, d) !== null : false;
                return (
                  <Pressable
                    key={d}
                    role="tab"
                    aria-selected={on}
                    aria-label={formatCivilDay(d)}
                    onPress={() => {
                      haptic.select();
                      setDate(d);
                    }}
                    style={[styles.stripDay, away && styles.stripAway, on && styles.stripOn]}
                  >
                    <Text style={[styles.stripInitial, on && styles.onText]}>{INITIALS[i]}</Text>
                    <Text
                      style={[
                        styles.stripNumber,
                        d === today && !on && styles.todayText,
                        on && styles.onText,
                      ]}
                    >
                      {Number(d.slice(8, 10))}
                    </Text>
                    <View style={styles.dots}>
                      {dots.slice(0, 3).map((look) => (
                        <View
                          key={look.kind}
                          style={[
                            styles.dot,
                            on ? { backgroundColor: colors.surface } : dotStyle(look),
                          ]}
                        />
                      ))}
                    </View>
                  </Pressable>
                );
              })}
            </View>
            <Tappable
              role="button"
              aria-label={tb.nextWeek}
              onPress={() => setDate(addDays(date, 7))}
              style={styles.arrow}
            >
              <ChevronRight size={18} color={colors.foreground} />
            </Tappable>
          </View>

          <View style={styles.dayHead}>
            <Text style={styles.dayTitle}>
              {capitalize(dayTitle(date))}
              {date === today ? ` · ${tb.todayShort}` : ""}
            </Text>
            {date !== today ? (
              <Tappable
                role="button"
                onPress={() => {
                  haptic.select();
                  setDate(today);
                }}
                style={styles.todayButton}
              >
                <Text style={styles.todayButtonText}>{tb.today}</Text>
              </Tappable>
            ) : null}
          </View>
          <View style={styles.chips}>
            {absent ? <Chip text={tb.chips.absent} tone="warning" /> : null}
            {headline.visits > 0 ? <Chip text={tb.chips.visits(headline.visits)} /> : null}
            {headline.chantiers > 0 ? <Chip text={tb.chips.chantier} /> : null}
            {headline.proposed > 0 ? <Chip text={tb.chips.proposed(headline.proposed)} /> : null}
            {trip.minutes > 0 ? <Chip text={tb.travel.chip(formatDuration(trip.minutes))} /> : null}
            {trip.firstDepart ? (
              <Chip text={tb.chips.first(formatTime(trip.firstDepart))} />
            ) : headline.first ? (
              <Chip text={tb.chips.first(headline.first.replace(":", "h"))} />
            ) : null}
            {!absent && dayItems.length === 0 ? (
              <Text style={styles.muted}>{tb.emptyDay}</Text>
            ) : null}
          </View>

          {moving ? (
            <View style={styles.moving}>
              <Text style={styles.movingText}>{tb.moving(titleOf(moving))}</Text>
              <Pressable
                role="button"
                aria-label={tb.movingCancel}
                hitSlop={8}
                onPress={() => setMoving(null)}
              >
                <X size={20} color={colors["primary-strong"]} />
              </Pressable>
            </View>
          ) : null}

          <View
            onTouchStart={(e) => {
              touch.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
            }}
            onTouchEnd={(e) => {
              const start = touch.current;
              touch.current = null;
              if (!start) return;
              const dx = e.nativeEvent.pageX - start.x;
              const dy = e.nativeEvent.pageY - start.y;
              if (Math.abs(dx) > SWIPE && Math.abs(dy) < SWIPE / 2) shift(dx < 0 ? 1 : -1);
            }}
          >
            <DayGrid
              date={date}
              items={items}
              hours={current?.hours ?? []}
              absent={absent !== null}
              today={today}
              now={new Date()}
              canEdit={canEdit}
              movingId={moving?.id ?? null}
              onSelect={(item) => (moving ? undefined : setSelected(item))}
              onStartMove={(item) => {
                haptic.tap();
                setMoving(item);
              }}
              onTapTime={place}
              routes={routes}
            />
          </View>
          {canEdit ? <Text style={styles.hint}>{tb.longPressHint}</Text> : null}
          {offline && allowed ? <Text style={styles.hint}>{tb.offline.readOnly}</Text> : null}
          <AgendaLegend />
        </>
      ) : (
        <>
          <MonthGrid
            date={date}
            selected={date}
            today={today}
            items={items}
            absences={current?.absences ?? []}
            freeDays={monthFree}
            onSelectDay={(d) => {
              haptic.select();
              setDate(d);
            }}
          />
          <Text style={styles.dayTitle}>{capitalize(dayTitle(date))}</Text>
          {dayItems.length === 0 ? (
            <Text style={styles.muted}>{monthFree.has(date) ? tb.freeDay : tb.emptyDay}</Text>
          ) : (
            <View style={styles.list}>
              {dayItems.map((item) => {
                const look = lookOf(item);
                const Icon = look.icon;
                const badge = confirmationBadge(item.visit, item.start, new Date());
                return (
                  <Pressable
                    key={item.id}
                    role="button"
                    onPress={() => setSelected(item)}
                    style={({ pressed }) => [
                      styles.listRow,
                      look.dashed && {
                        borderStyle: "dashed",
                        borderColor: look.bar,
                        borderWidth: 1.5,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={[styles.listIcon, dotStyle(look)]}>
                      <Icon size={15} color={look.dashed ? look.fg : colors.surface} />
                    </View>
                    <Text style={styles.listTime}>{formatTime(item.start)}</Text>
                    <View style={styles.flex}>
                      <Text numberOfLines={1} style={styles.listTitle}>
                        {titleOf(item)}
                      </Text>
                      {placeOf(item) ? (
                        <Text numberOfLines={1} style={styles.muted}>
                          {placeOf(item)}
                        </Text>
                      ) : null}
                    </View>
                    {badge ? (
                      <View style={badge === "confirme" ? styles.listBadge : null}>
                        <ConfirmationPill badge={badge} />
                      </View>
                    ) : null}
                    <ChevronRight size={16} color={colors["muted-foreground"]} />
                  </Pressable>
                );
              })}
            </View>
          )}
          <AgendaLegend />
        </>
      )}

      <ItemSheet
        item={selected}
        info={selected ? info(selected.chantierId) : null}
        canEdit={canEdit}
        example={example}
        travel={selected ? (routes.get(selected.id) ?? null) : null}
        offline={offline !== null}
        canNotify={
          !example &&
          !offline &&
          selected !== null &&
          parisDateTime(new Date(selected.start)).date === today
        }
        onClose={() => setSelected(null)}
        onDeleted={() => {
          setSelected(null);
          toast.success(tb.panel.deleted);
          void syncPhoneCalendar({ force: true });
          void reload().then(() => refreshAgendaSnapshot({ force: true }));
        }}
        onCancelled={(chantierId) => {
          setSelected(null);
          toast.success(tb.cancelVisit.done);
          void syncPhoneCalendar({ force: true });
          void reload().then(() => refreshAgendaSnapshot({ force: true }));
          // La feuille des créneaux s'ouvre une fois la fiche refermée (deux feuilles à la suite).
          if (chantierId) setTimeout(() => setSlotsFor(chantierId), 450);
        }}
      />

      {slotsFor ? (
        <SlotsSheet
          visible
          chantierId={slotsFor}
          onClose={() => setSlotsFor(null)}
          onDone={() => {
            setSlotsFor(null);
            toast.success(tb.cancelVisit.slotsSent);
            void reload();
          }}
        />
      ) : null}

      <BottomSheet
        visible={confirm !== null}
        onClose={() => setConfirm(null)}
        title={confirm?.item.kind === "chantier" ? tb.move.titleWorkDay : tb.move.titleVisit}
        closeLabel={tb.move.cancel}
      >
        {confirm ? (
          <View style={styles.confirm}>
            <Text style={styles.confirmWhen}>
              {capitalize(formatCivilDay(confirm.move.date))} ·{" "}
              {(confirm.move.kind === "visite" ? confirm.move.time : confirm.move.start).replace(
                ":",
                "h",
              )}
            </Text>
            {confirm.item.kind === "chantier" ? (
              <View style={styles.switchRow}>
                <Switch
                  accessibilityLabel={tb.move.notify}
                  value={confirm.notify}
                  onValueChange={(notify) => setConfirm({ ...confirm, notify })}
                  trackColor={{ true: colors.success, false: colors["border-strong"] }}
                />
                <Text style={styles.switchText}>{tb.move.notify}</Text>
              </View>
            ) : (
              <Text style={styles.muted}>{tb.move.notifyVisit}</Text>
            )}
            <FicheButton
              label={
                confirm.item.kind === "visite" || confirm.notify
                  ? tb.move.confirmNotify
                  : tb.move.confirm
              }
              onPress={() => {
                const c = confirm;
                setConfirm(null);
                void save(c.move, c.item.kind === "chantier" && c.notify, c.undo);
              }}
            />
          </View>
        ) : null}
      </BottomSheet>
    </FicheScreen>
  );
}

/** « lundi 23 novembre ». */
const dayTitle = (date: string) => formatDayAndTime(`${date}T12:00:00Z`).day;

const hhmm = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;

function Chip({ text, tone }: { text: string; tone?: "warning" }) {
  return (
    <View style={[styles.chip, tone === "warning" && styles.chipWarning]}>
      <Text style={[styles.chipText, tone === "warning" && styles.chipWarningText]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  skeleton: { gap: 14 },
  round: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  top: { gap: 10 },
  topRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  monthArrow: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  month: { fontFamily: font.display, fontSize: 28, letterSpacing: -0.6, color: colors.foreground },
  tabs: { width: 200 },
  // Lot 101 : la semaine dans une carte blanche, sur une ligne.
  stripRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingVertical: 6,
  },
  arrow: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  todayButton: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
    justifyContent: "center",
  },
  todayButtonText: { fontFamily: font.semibold, fontSize: 13.5, color: colors.foreground },
  strip: { flex: 1, flexDirection: "row", gap: 2 },
  stripDay: { flex: 1, alignItems: "center", gap: 3, paddingVertical: 8, borderRadius: 14 },
  stripAway: { backgroundColor: colors["warning-soft"] },
  stripOn: { backgroundColor: colors.foreground },
  stripInitial: { fontFamily: font.semibold, fontSize: 11.5, color: colors["muted-foreground"] },
  stripNumber: { fontFamily: font.display, fontSize: 18, color: colors.foreground },
  todayText: { color: colors.danger },
  onText: { color: colors.surface },
  dots: { flexDirection: "row", gap: 3, height: 7 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  dayHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  dayTitle: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" },
  chip: {
    height: 30,
    paddingHorizontal: 10,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: "center",
  },
  chipWarning: { backgroundColor: colors["warning-soft"], borderColor: colors["warning-soft"] },
  chipText: { fontFamily: font.semibold, fontSize: 12.5, color: colors.foreground },
  chipWarningText: { color: colors.warning },
  muted: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  moving: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    padding: 12,
    borderRadius: 14,
    backgroundColor: colors["primary-soft"],
  },
  movingText: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: 13.5,
    color: colors["primary-strong"],
  },
  hint: { fontFamily: font.regular, fontSize: 12.5, color: colors["muted-foreground"] },
  flex: { flex: 1 },
  list: { gap: 8 },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  listIcon: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  // « Confirmé » : pastille blanche, détourée sur la ligne blanche.
  listBadge: { borderRadius: 10, borderWidth: 1, borderColor: colors.border },
  listTime: { width: 46, fontFamily: font.bold, fontSize: 13, color: colors.foreground },
  listTitle: { fontFamily: font.semibold, fontSize: 14.5, color: colors.foreground },
  pressed: { opacity: 0.75 },
  confirm: { gap: 14 },
  confirmWhen: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  switchRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  switchText: { flex: 1, fontFamily: font.medium, fontSize: 14, color: colors.foreground },
});
