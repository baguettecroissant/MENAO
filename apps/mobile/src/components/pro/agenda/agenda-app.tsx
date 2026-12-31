import {
  AGENDA_MINE,
  absenceOn,
  addDays,
  agendaPeople,
  agendaPersonFor,
  blockDays,
  dayHours,
  dayRoutes,
  firstFreeStart,
  freeUpDays,
  isEmptyChange,
  minutesToTime,
  mondayOf,
  monthWeeks,
  nextAgendaItem,
  parisDateTime,
  parisToday,
  searchAgenda,
  shiftMonth,
  teamCan,
  togglePickedDay,
  worksToDate,
  type DayPart,
  type DaysOffChange,
  type Route,
  WEATHER_SOURCE,
} from "@menao/core";
import { router, useFocusEffect } from "expo-router";
import { ChevronLeft, ChevronRight, Plus, Search, SlidersHorizontal, X } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from "react-native";
import { SlotsSheet } from "@/components/messages/rich";
import { FicheScreen, PillTabs } from "@/components/pro/fiche-kit";
import { TabHeader } from "@/components/tab-header";
import { fr } from "@/i18n/fr";
import { takeAgendaDay } from "@/lib/agenda-jump";
import { loadAgendaView, refreshAgendaSnapshot } from "@/lib/agenda-offline";
import { inWindow } from "@/lib/agenda-view";
import { examplesActive } from "@/lib/examples";
import { formatDayLabel, formatMonthName } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { kv } from "@/lib/kv";
import { syncPhoneCalendar } from "@/lib/phone-calendar";
import {
  loadAgendaChoices,
  loadAgendaRange,
  loadAgendaTravel,
  loadWorkStarts,
  type AgendaChantierInfo,
  type AgendaEntry,
} from "@/lib/pro-agenda";
import { saveDaysOff } from "@/lib/pro-availability";
import { loadArtisanChantiers } from "@/lib/pro-chantiers";
import { useTeamPosition } from "@/lib/team";
import { useWeather } from "@/lib/team-day";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Skeleton, Tappable, toast } from "@/ui";
import { theme } from "@/ui/theme";
import { useInTab } from "@/ui/top-edge";
import { OfflineBanner } from "./agenda-kit";
import { DaysOffBar } from "./days-off-bar";
import { ItemCard, capitalize, type NextUp } from "./item-card";
import { ItemSheet } from "./item-sheet";
import { whereOf } from "./look";
import { MonthPicker } from "./month-picker";
import { PlanningList, type ChantierLook } from "./planning-list";
import { WorksView } from "./works-view";

const { colors, font } = theme;
const t = fr.proAgenda;
const tb = t.board;

export type AppView = "planning" | "mois" | "chantiers";
const VIEWS: readonly AppView[] = ["planning", "mois", "chantiers"];

/** Semaines lues d'emblée, ajoutées à la fois, et au plus (comme sur le site). */
const FEED_START = 5;
const FEED_STEP = 4;
const FEED_MAX = 26;
/** Recherche : quatre semaines passées, un semestre à venir ; dix réponses au plus. */
const SEARCH_BACK_DAYS = 28;
const SEARCH_AHEAD_DAYS = 182;
const SEARCH_SHOWN = 10;

const daysFrom = (first: string, last: string) => {
  const days: string[] = [];
  for (let d = first; d <= last; d = addDays(d, 1)) days.push(d);
  return days;
};

/**
 * Agenda de l'appli (F-451, ADR 0613), les mêmes vues que sur le site : « Planning », une liste qui
 * défile à partir d'aujourd'hui ; « Mois », un petit calendrier ; « Chantiers », en cours, à venir,
 * à planifier et terminés. Toucher un rendez-vous ouvre sa fiche, toucher un moment libre ajoute.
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
  /** Planning : premier jour montré. Mois : jour choisi. */
  const [date, setDate] = useState(initialDate ?? today);
  const [weeks, setWeeks] = useState(FEED_START);
  const [selected, setSelected] = useState<AgendaEntry | null>(null);
  const [query, setQuery] = useState<string | null>(null);
  // Visite annulée avec « Proposer d'autres créneaux » : conversation du chantier (lot 6).
  const [slotsFor, setSlotsFor] = useState<string | null>(null);
  // Jours choisis dans le mois pour les bloquer ou les libérer (F-469) ; null : on consulte.
  const [pickedDays, setPicked] = useState<string[] | null>(null);
  const [savingDays, setSavingDays] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const inTab = useInTab();
  const position = useTeamPosition();
  const example = examplesActive();
  const allowed = (!position || teamCan(position, "agenda")) && !example;

  const monday = mondayOf(date);
  const month = monthWeeks(date).flat();
  const first = view === "mois" ? (month[0] ?? date) : monday;
  const last = view === "mois" ? (month[month.length - 1] ?? date) : addDays(monday, weeks * 7 - 1);
  const [data, reload] = useFocusData(
    useCallback(() => loadAgendaView(first, last), [first, last]),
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
  const [choices, reloadChoices] = useFocusData(useCallback(() => loadAgendaChoices(), []));
  const [travel] = useFocusData(useCallback(() => loadAgendaTravel(), []));
  const [chantiers, reloadChantiers] = useFocusData(
    loadArtisanChantiers,
    undefined,
    "tab:chantiers",
  );
  // Vue « Chantiers » : le premier jour de travaux se lit à part.
  const toDate = worksToDate(chantiers ?? [], today).join(",");
  const [starts] = useFocusData(
    useCallback(() => loadWorkStarts(toDate ? toDate.split(",") : []), [toDate]),
  );
  const works = useMemo(
    () => chantiers?.map((c) => ({ ...c, works_start_at: starts?.[c.chantier_id] ?? null })),
    [chantiers, starts],
  );
  // La saisie filtre sur place : seule l'ouverture de la recherche lit l'agenda.
  const searching = query !== null;
  const [searchable] = useFocusData(
    useCallback(
      () =>
        searching
          ? loadAgendaRange(addDays(today, -SEARCH_BACK_DAYS), addDays(today, SEARCH_AHEAD_DAYS))
          : Promise.resolve(null),
      [searching, today],
    ),
  );

  const toTop = () => scroll.current?.scrollTo({ y: 0, animated: false });
  function show(next: AppView, day: string) {
    setView(next);
    setPicked(null);
    setDate(day);
    setWeeks(FEED_START);
    toTop();
  }
  // Jour d'où l'ajout est parti : enregistré à une autre date, l'agenda y va (F-263).
  const addedFrom = useRef<string | null>(null);
  useFocusEffect(
    useCallback(() => {
      const jump = takeAgendaDay();
      if (jump && jump !== addedFrom.current) {
        setDate(jump);
        setWeeks(FEED_START);
        scroll.current?.scrollTo({ y: 0, animated: false });
      }
      addedFrom.current = null;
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

  const weather = useWeather() ?? null;

  const now = new Date();
  const items = useMemo(() => data?.items ?? [], [data]);
  // Toute l'entreprise, mes rendez-vous ou une personne (F-493) : choix gardé, par compte. Les
  // moments libres et les conflits se comptent toujours sur toute l'entreprise.
  const team = travel?.team ?? null;
  const choiceKey = team?.selfId ? `menao_agenda_${team.selfId}` : null;
  const [choice, setChoice] = useState("");
  useEffect(() => {
    if (!choiceKey) return;
    let active = true;
    void kv.get(choiceKey).then((saved) => active && setChoice(saved ?? ""));
    return () => {
      active = false;
    };
  }, [choiceKey]);
  const people = useMemo(() => (team ? agendaPeople(team) : null), [team]);
  const chosen = useMemo(() => agendaPersonFor(people, choice), [people, choice]);
  const shown = useMemo(() => (chosen ? items.filter(chosen.has) : items), [items, chosen]);
  const shownWorks = useMemo(
    () =>
      chosen
        ? works?.filter((w) => chosen.has({ kind: "chantier", chantierId: w.chantier_id }))
        : works,
    [works, chosen],
  );
  const hours = data?.hours ?? [];
  const absences = data?.absences ?? [];
  const covers = (d: string) =>
    data ? d >= data.first && d <= data.last && (!offline || inWindow(d, offline)) : false;
  const days = daysFrom(date, last).filter(covers);
  const looks = useMemo(
    () =>
      Object.fromEntries(
        (chantiers ?? []).map((c): [string, ChantierLook] => [
          c.chantier_id,
          { trade: c.trade_code, photo: c.photoUrl ?? null },
        ]),
      ),
    [chantiers],
  );
  const info = (item: AgendaEntry): AgendaChantierInfo | null =>
    (item.chantierId && choices?.chantierInfo[item.chantierId]) || null;
  const routes = useMemo(
    () => (travel ? dayRoutes(items, travel.points, travel.home) : new Map<string, Route>()),
    [items, travel],
  );
  const nextItem = nextAgendaItem(shown, now);
  const next: NextUp | null = nextItem && {
    travel: new Date(nextItem.start) > now ? (routes.get(nextItem.id) ?? null) : null,
    where: whereOf(nextItem, info(nextItem)),
  };

  function add(day: string) {
    if (!canEdit) return;
    addedFrom.current = day;
    const start = firstFreeStart({ date: day, hours, absences, items, now: new Date() });
    router.push({
      pathname: "/pro-agenda/nouveau",
      params: {
        date: day,
        debut: minutesToTime(start),
        fin: minutesToTime(Math.min(start + 60, 23 * 60 + 59)),
      },
    });
  }
  function changed() {
    void syncPhoneCalendar({ force: true });
    void reload().then(() => refreshAgendaSnapshot({ force: true }));
    void reloadChantiers();
    void reloadChoices();
  }

  const picked = view === "mois" && canEdit ? pickedDays : null;
  /** Enregistre des jours bloqués ou libérés, avec « Annuler ». */
  async function changeDays(change: DaysOffChange, text: string) {
    if (savingDays || isEmptyChange(change)) return;
    setSavingDays(true);
    const failed = { error: fr.errors.generic, undo: null };
    const { error, undo } = await saveDaysOff(change).catch(() => failed);
    setSavingDays(false);
    changed();
    if (error || !undo) {
      toast.error(error ?? fr.errors.generic);
      return;
    }
    setPicked(null);
    toast.undo(text, tb.daysOff.undo, () => {
      void saveDaysOff(undo)
        .catch(() => failed)
        .then((back) => {
          changed();
          if (back.error) toast.error(back.error);
          else toast.success(tb.daysOff.undone);
        });
    });
  }
  const freeDaysOff = (chosen: readonly string[]) => {
    const absent = chosen.filter((d) => absenceOn(absences, d));
    void changeDays(freeUpDays({ days: absent, absences, today }), tb.daysOff.freed(absent.length));
  };
  const blockDaysOff = (part: DayPart, label: string) => {
    const free = (picked ?? []).filter((d) => !absenceOn(absences, d));
    void changeDays(
      blockDays({ days: free, part, label, absences, hours }),
      tb.daysOff.blocked[part](free.length),
    );
  };

  const row = {
    today,
    looks,
    nextId: nextItem?.id ?? null,
    next,
    canEdit,
    weather,
    onOpen: setSelected,
    onAdd: add,
  };
  // Dans l'onglet, la recherche est au bout des vues ; le « + » de la barre du bas ajoute.
  const search = (
    <Tappable
      role="button"
      aria-label={tb.searchLabel}
      onPress={() => {
        haptic.select();
        setQuery("");
        toTop();
      }}
      style={styles.outline}
    >
      <Search size={20} color={colors.foreground} />
    </Tappable>
  );
  const actions = (
    <>
      {searching ? null : (
        <Tappable
          role="button"
          aria-label={tb.searchLabel}
          onPress={() => {
            haptic.select();
            setQuery("");
            toTop();
          }}
          style={styles.icon}
        >
          <Search size={22} color={colors.foreground} />
        </Tappable>
      )}
      {canEdit ? (
        <Tappable
          role="button"
          aria-label={tb.newItem}
          onPress={() => add(view === "mois" && date > today ? date : today)}
          style={styles.round}
        >
          <Plus size={22} color={colors.surface} />
        </Tappable>
      ) : null}
    </>
  );
  const loading = (
    <View role="progressbar" aria-label={fr.nav.loading} aria-busy style={styles.skeleton}>
      <Skeleton width="45%" height={22} />
      <Skeleton height={92} />
      <Skeleton height={72} />
      <Skeleton height={92} />
      <Skeleton height={72} />
    </View>
  );

  return (
    <FicheScreen
      title={t.title}
      right={actions}
      scrollRef={scroll}
      onRefresh={() => Promise.all([reload(), reloadChantiers(), reloadChoices()])}
      onNearEnd={
        view === "planning" && query === null && !offline && data?.last === last && weeks < FEED_MAX
          ? () => setWeeks((w) => Math.min(FEED_MAX, w + FEED_STEP))
          : undefined
      }
    >
      {inTab ? <TabHeader title={t.title} /> : null}
      {query !== null ? (
        <SearchPanel
          query={query}
          items={searchable?.items ?? null}
          onQuery={setQuery}
          onClose={() => setQuery(null)}
          onOpen={setSelected}
        />
      ) : (
        <>
          <View style={styles.top}>
            <View style={styles.flex}>
              <PillTabs
                label={tb.viewsLabel}
                options={VIEWS.map((v) => ({ value: v, label: tb.views[v] }))}
                value={view}
                onChange={(v) => {
                  if (v !== view) show(v, v === "planning" && date < today ? today : date);
                }}
              />
            </View>
            {inTab ? search : null}
            {allowed ? (
              <Tappable
                role="button"
                aria-label={tb.availability}
                onPress={() => router.push("/pro-disponibilites")}
                style={styles.outline}
              >
                <SlidersHorizontal size={20} color={colors.foreground} />
              </Tappable>
            ) : null}
          </View>
          {people && choiceKey ? (
            <PillTabs
              label={tb.team.label}
              scrollable
              options={[
                { value: "", label: tb.team.all },
                ...[...people]
                  .sort((a, b) => Number(b.self) - Number(a.self))
                  .map((p) =>
                    p.self
                      ? { value: AGENDA_MINE, label: tb.team.mine }
                      : { value: p.key, label: p.name || tb.team.roles[p.role] },
                  ),
              ]}
              value={chosen ? (chosen.self ? AGENDA_MINE : chosen.key) : ""}
              onChange={(next) => {
                setChoice(next);
                void kv.set(choiceKey, next);
              }}
            />
          ) : null}
          {data === null ? <Notice tone="error">{tb.error}</Notice> : null}
          {offline ? <OfflineBanner savedAt={offline.savedAt} /> : null}

          {view === "chantiers" ? (
            shownWorks ? (
              <WorksView
                sources={shownWorks}
                today={today}
                looks={looks}
                canEdit={canEdit}
                plannable={new Set((choices?.chantiers ?? []).map((c) => c.id))}
                onPlan={(chantierId) => {
                  const day = dayHours(hours, today);
                  router.push({
                    pathname: "/pro-agenda/nouveau",
                    params: {
                      type: "chantier",
                      chantierId,
                      date: today,
                      debut: day.start,
                      fin: day.end,
                    },
                  });
                }}
              />
            ) : data === null ? null : (
              loading
            )
          ) : (
            <>
              {view === "mois" ? (
                <View style={styles.monthRow}>
                  <Text
                    role="heading"
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={styles.monthTitle}
                  >
                    {capitalize(formatMonthName(date.slice(0, 7)))} {date.slice(0, 4)}
                  </Text>
                  {date.slice(0, 7) !== today.slice(0, 7) ? (
                    <TodayPill onPress={() => setDate(today)} />
                  ) : null}
                  {([-1, 1] as const).map((step) => (
                    <Tappable
                      key={step}
                      role="button"
                      aria-label={step < 0 ? tb.previousMonth : tb.nextMonth}
                      onPress={() => {
                        haptic.select();
                        const day = shiftMonth(date, step);
                        setDate(day.slice(0, 7) === today.slice(0, 7) ? today : day);
                      }}
                      style={styles.outline}
                    >
                      {step < 0 ? (
                        <ChevronLeft size={20} color={colors.foreground} />
                      ) : (
                        <ChevronRight size={20} color={colors.foreground} />
                      )}
                    </Tappable>
                  ))}
                </View>
              ) : date !== today ? (
                <TodayPill onPress={() => show("planning", today)} />
              ) : null}
              {offline && !inWindow(date, offline) ? (
                <Notice tone="info">{tb.offline.outside}</Notice>
              ) : null}
              {view === "mois" ? (
                data === undefined ? (
                  <Skeleton height={360} />
                ) : (
                  <MonthPicker
                    date={date}
                    items={shown}
                    hours={hours}
                    absences={absences}
                    now={now}
                    loaded={covers(date)}
                    onSelect={(d) => {
                      haptic.select();
                      if (picked) setPicked(togglePickedDay(picked, d));
                      else setDate(d);
                    }}
                    picked={picked}
                    onBlock={(d) => {
                      haptic.select();
                      setPicked([d]);
                    }}
                    onFree={(d) => freeDaysOff([d])}
                    bar={
                      picked ? (
                        <DaysOffBar
                          days={picked}
                          absences={absences}
                          items={items}
                          busy={savingDays}
                          onBlock={blockDaysOff}
                          onFree={() => freeDaysOff(picked)}
                          onClose={() => setPicked(null)}
                        />
                      ) : null
                    }
                    {...row}
                  />
                )
              ) : days.length > 0 ? (
                <PlanningList
                  days={days}
                  items={shown}
                  hours={hours}
                  absences={absences}
                  now={now}
                  onEarlier={
                    offline
                      ? null
                      : () => {
                          setWeeks((w) => (date === monday ? w + 1 : w));
                          setDate(date === monday ? addDays(monday, -7) : monday);
                        }
                  }
                  {...row}
                />
              ) : data === null || offline ? null : (
                loading
              )}
            </>
          )}
          {offline && allowed ? <Text style={styles.hint}>{tb.offline.readOnly}</Text> : null}
          {view === "planning" && weather?.length ? (
            <Text style={styles.hint}>{WEATHER_SOURCE}</Text>
          ) : null}
        </>
      )}

      <ItemSheet
        item={selected}
        info={selected ? info(selected) : null}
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
        onEdit={(item) => {
          addedFrom.current = parisDateTime(new Date(item.start)).date;
        }}
        onDeleted={(undo) => {
          setSelected(null);
          if (undo) {
            toast.undo(tb.panel.deleted, fr.toastUndo, () => {
              void undo().then((failed) => {
                if (failed) toast.error(failed);
                else toast.success(tb.panel.restored);
                changed();
              });
            });
          } else toast.success(tb.panel.deleted);
          changed();
        }}
        onCancelled={(chantierId) => {
          setSelected(null);
          toast.success(tb.cancelVisit.done);
          changed();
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
    </FicheScreen>
  );
}

function TodayPill({ onPress }: { onPress: () => void }) {
  return (
    <Tappable
      role="button"
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={styles.today}
    >
      <Text style={styles.todayText}>{tb.today}</Text>
    </Tappable>
  );
}

/** Recherche dans l'agenda (F-451) : client, ville ou chantier, filtrée pendant la saisie. */
function SearchPanel({
  query,
  items,
  onQuery,
  onClose,
  onOpen,
}: {
  query: string;
  /** Éléments où chercher ; null tant qu'ils se lisent. */
  items: readonly AgendaEntry[] | null;
  onQuery: (query: string) => void;
  onClose: () => void;
  onOpen: (item: AgendaEntry) => void;
}) {
  const found = searchAgenda(items ?? [], query, (i) =>
    [i.client, i.secretary?.caller, i.secretary?.city].filter(Boolean).join(" "),
  ).slice(0, SEARCH_SHOWN);
  return (
    <>
      <View style={styles.top}>
        <View style={styles.search}>
          <Search size={20} color={colors["muted-foreground"]} />
          <TextInput
            value={query}
            onChangeText={onQuery}
            placeholder={tb.searchPlaceholder}
            placeholderTextColor={colors["subtle-foreground"]}
            aria-label={tb.searchLabel}
            autoFocus
            autoCorrect={false}
            returnKeyType="search"
            style={styles.searchInput}
          />
        </View>
        <Pressable
          role="button"
          aria-label={tb.searchClose}
          onPress={onClose}
          style={({ pressed }) => [styles.outline, pressed && styles.pressed]}
        >
          <X size={20} color={colors.foreground} />
        </Pressable>
      </View>
      {query.trim() === "" ? null : found.length > 0 ? (
        found.map((item) => (
          <View key={item.id} style={styles.found}>
            <Text style={styles.foundDay}>{capitalize(formatDayLabel(item.start))}</Text>
            <ItemCard item={item} onOpen={() => onOpen(item)} />
          </View>
        ))
      ) : (
        <Text role="status" style={styles.hint}>
          {items ? tb.searchEmpty : tb.searching}
        </Text>
      )}
    </>
  );
}

const round = { width: 44, height: 44, borderRadius: 22 } as const;
const styles = StyleSheet.create({
  flex: { flex: 1 },
  pressed: { opacity: 0.7 },
  skeleton: { gap: 14 },
  icon: { ...round, alignItems: "center", justifyContent: "center" },
  round: {
    width: 40,
    height: 40,
    margin: 2,
    borderRadius: 20,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  outline: {
    ...round,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  top: { flexDirection: "row", alignItems: "center", gap: 8 },
  monthRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  monthTitle: {
    flex: 1,
    fontFamily: font.display,
    fontSize: 25,
    letterSpacing: -0.5,
    color: colors.foreground,
  },
  today: {
    alignSelf: "flex-start",
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    justifyContent: "center",
  },
  todayText: { fontFamily: font.semibold, fontSize: 14.5, color: colors.foreground },
  hint: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors["muted-foreground"],
  },
  search: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  searchInput: {
    flex: 1,
    height: 46,
    fontFamily: font.regular,
    fontSize: 16,
    color: colors.foreground,
  },
  found: { gap: 6 },
  foundDay: { fontFamily: font.semibold, fontSize: 14, color: colors.label },
});
