import { router, type Href } from "expo-router";
import { ArrowRight, CalendarDays, ChevronRight, Clock, MapPin, Phone } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import {
  RefreshControl,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Path } from "react-native-svg";
import { dashboardActivity, teamCan, todoForPosition } from "@menao/core";
import { NewBadgeModal } from "@/components/grade/new-badge-modal";
import { PhotoNudge } from "@/components/pro/photo-nudge";
import { TodoCarousel, TodoList } from "@/components/pro/todo-list";
import {
  Cascade,
  DayHeroCard,
  DayTimeline,
  DocumentAlert,
  LevelCard,
  LiveSectionHead,
  MonthMoneyCard,
  ReviewCard,
} from "@/components/pro/day-kit";
import { ExamplesCard } from "@/components/examples";
import { PushPrompt } from "@/components/push-prompt";
import { Bay, StatusVeil, useBayScroll } from "@/components/scene/bay";
import { DashboardSkeleton } from "@/components/skeletons";
import { TabHeader } from "@/components/tab-header";
import { fr } from "@/i18n/fr";
import { formatDayAndTime, formatToday } from "@/lib/format";
import { loadGrade, markBadgesSeen } from "@/lib/grade";
import { useExamplesActive } from "@/lib/examples";
import { loadDashboard, type Dashboard } from "@/lib/pro-dashboard";
import { useProfileSummary } from "@/lib/profile-summary";
import { useTeamPosition } from "@/lib/team";
import { loadSecretaryTodo } from "@/lib/secretary";
import { useFocusData } from "@/lib/use-focus-data";
import { useUnread } from "@/lib/unread";
import { Notice, Tappable, useReveal } from "@/ui";
import { useBottomSpace } from "@/ui/bottom-space";
import { theme } from "@/ui/theme";

const t = fr.proDashboard;
const live = fr.proLiveHome;
const { colors, font, spacing } = theme;

/** Arc décoratif bleu clair des cartes de la maquette « Dashboard », comme sur le site. */
function Arc({ style }: { style: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" aria-hidden style={style}>
      <Svg viewBox="0 0 64 40" width="100%" height="100%">
        <Path
          d="M6 36 A28 28 0 0 1 58 22"
          fill="none"
          stroke={colors["primary-soft"]}
          strokeWidth={8}
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
}

/** Indicateur : intitulé, valeur en bleu, détail facultatif ; ouvre l'écran concerné. */
function Kpi({
  label,
  value,
  detail,
  href,
  wide = false,
}: {
  label: string;
  value: string;
  detail?: ReactNode;
  href?: Href;
  wide?: boolean;
}) {
  const body = (
    <>
      {/* Arc dessiné d'abord : il reste sous le texte. */}
      <Arc style={styles.kpiArc} />
      <Text style={styles.kpiLabel}>{label}</Text>
      <Text style={styles.kpiValue}>{value}</Text>
      {detail ? <View style={styles.kpiDetailBox}>{detail}</View> : null}
    </>
  );
  const style = [styles.kpi, wide && styles.kpiWide];
  return href ? (
    <Tappable
      role="link"
      aria-label={`${label} : ${value}`}
      onPress={() => router.push(href)}
      style={style}
    >
      {body}
    </Tappable>
  ) : (
    <View style={style}>{body}</View>
  );
}

/** Titre de section, avec un lien à droite (« Voir l'agenda », « Toutes mes demandes »). */
function SectionHead({ title, link }: { title: string; link?: { label: string; href: Href } }) {
  return (
    <View style={styles.sectionHead}>
      <Text role="heading" style={styles.sectionTitle}>
        {title}
      </Text>
      {link ? (
        <Tappable
          role="link"
          hitSlop={8}
          onPress={() => router.push(link.href)}
          style={styles.sectionLink}
        >
          <Text style={styles.sectionLinkText}>{link.label}</Text>
          <ArrowRight size={14} color={colors["primary-strong"]} />
        </Tappable>
      ) : null}
    </View>
  );
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Rendez-vous à venir (refonte « Nette », ADR 0245) : une ligne par rendez-vous dans la carte, icône
 * bleue pour une visite, verte pour un démarrage, avec le jour, l'heure et l'adresse.
 */
function AppointmentRow({
  appointment: a,
  first,
}: {
  appointment: Dashboard["appointments"][number];
  first: boolean;
}) {
  const { day, time } = formatDayAndTime(a.startsAt);
  const start = a.kind === "demarrage";
  return (
    <Tappable
      role="link"
      aria-label={t.appointment(t.kinds[a.kind], day, time, a.title)}
      onPress={() => router.push(`/pro-chantier/${a.chantierId}`)}
      style={[styles.appointment, !first && styles.appointmentBorder]}
    >
      <View style={[styles.appointmentIcon, start && styles.appointmentIconStart]}>
        <CalendarDays size={20} color={start ? colors.success : colors["primary-strong"]} />
      </View>
      <View style={styles.appointmentText}>
        <Text style={styles.cardTitle} numberOfLines={1}>
          {a.title}
        </Text>
        <View style={styles.row}>
          <Text style={styles.meta}>
            {fr.proAgenda.kinds[a.kind]} · {capitalize(day)}
          </Text>
          <Clock size={13} color={colors["muted-foreground"]} />
          <Text style={styles.meta}>{time}</Text>
        </View>
        {a.place ? (
          <View style={styles.row}>
            <MapPin size={13} color={colors.primary} />
            <Text style={styles.meta} numberOfLines={1}>
              {a.place}
            </Text>
          </View>
        ) : null}
      </View>
      <ChevronRight size={18} color={colors["muted-foreground"]} />
    </Tappable>
  );
}

/** Carte « Prochains rendez-vous » avec le lien vers l'agenda. */
function Upcoming({ appointments }: { appointments: Dashboard["appointments"] }) {
  return (
    <View style={styles.upcoming}>
      <SectionHead title={t.upcoming} link={{ label: t.openAgenda, href: "/pro-agenda" }} />
      {appointments.length === 0 ? (
        <Text style={styles.emptyText}>{t.noUpcoming}</Text>
      ) : (
        <View>
          {appointments.map((a, i) => (
            <AppointmentRow key={`${a.kind}-${a.chantierId}`} appointment={a} first={i === 0} />
          ))}
        </View>
      )}
    </View>
  );
}

/** Hauteur de la date, du bonjour et de la vue sur les toits, au-dessus de la journée. */
const HEAD = 212;

/**
 * Tableau de bord de l'artisan (F-16), d'après les maquettes « Dashboard » et « Dashboard avec
 * RDV » et comme sur le site : en-tête (bonjour, cloche, photo) sur la baie de Nice à l'heure qu'il
 * est (F-376), puis la journée, les choses à faire, l'argent du mois et ce qui est à surveiller.
 * Aucun lien vers l'abonnement ni vers le site (règle 10).
 */
export function DashboardScreen() {
  const [data, reload] = useFocusData(loadDashboard, undefined, "tab:accueil");
  // Gamification (F-24) : carte « Mon grade MENAO » et badge tout juste obtenu à fêter.
  const [grade, reloadGrade] = useFocusData(loadGrade);
  const [celebrated, setCelebrated] = useState(false);
  // Photo de profil : carte d'invitation tant qu'il n'y en a pas.
  const profile = useProfileSummary();
  const { refresh } = useUnread();
  const insets = useSafeAreaInsets();
  const bottomSpace = useBottomSpace();
  const [refreshing, setRefreshing] = useState(false);
  const { y, covered, onScroll } = useBayScroll(HEAD);
  /** Haut du contenu, en points depuis le haut de la page. */
  const [top, setTop] = useState(0);
  const measure = (event: LayoutChangeEvent) => setTop(Math.round(event.nativeEvent.layout.y));
  const examples = useExamplesActive();
  // Place dans l'entreprise (ADR 0241) : l'ouvrier voit ses rendez-vous et ses chantiers ; le chef,
  // tout sauf ce qui revient au patron (dossier, paiements en ligne, avis, grade, parrainage).
  const position = useTeamPosition() ?? "patron";
  const patron = position === "patron";
  // Squelette du tableau de bord pendant le premier chargement, puis fondu (ADR 0192).
  const reveal = useReveal(data !== undefined);
  const newBadge = celebrated
    ? null
    : (grade?.badges.find((b) => b.unlocked_at && !b.seen) ?? null);
  async function closeBadge(next?: () => void) {
    setCelebrated(true);
    await markBadgesSeen();
    next?.();
    reloadGrade();
  }

  const now = new Date();
  // Encours de l'année : à venir sur les devis signés et soldes à réclamer (ADR 0185).
  const activity = data ? dashboardActivity(data.activityInput, now.getFullYear(), now) : null;
  const todo = data ? todoForPosition(data.todo, position) : [];
  const [secretaryTodo] = useFocusData(loadSecretaryTodo);
  // « Tout voir » : la liste entière des choses à faire à la place des cartes glissées.
  const [allTodo, setAllTodo] = useState(false);
  const watch =
    data &&
    ((patron && (data.renewals.length > 0 || grade || data.latestReview)) ||
      (profile && !profile.avatarUrl));

  return (
    <SafeAreaView style={styles.safe} edges={["left", "right"]}>
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + spacing(2), paddingBottom: spacing(10) + bottomSpace },
        ]}
        style={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            tintColor="#ffffff"
            colors={[colors.primary]}
            onRefresh={async () => {
              setRefreshing(true);
              refresh();
              await Promise.all([reload(), reloadGrade()]);
              setRefreshing(false);
            }}
          />
        }
      >
        {/* Sans photo de chantier en tête, la ville s'arrête derrière la première carte. */}
        <Bay
          horizon={insets.top + 58}
          y={y}
          end={
            top && data && (position === "ouvrier" || !data.hero) ? top + spacing(16) : undefined
          }
        />
        <View style={styles.head}>
          <TabHeader
            onPhoto
            eyebrow={formatToday(now)}
            title={t.greeting(data?.firstName ?? null)}
            subtitle={data && position !== "ouvrier" ? t.todoLead(todo.length) : undefined}
          />
        </View>

        {data === undefined ? (
          <DashboardSkeleton />
        ) : data === null ? (
          <Notice tone="error">{t.error}</Notice>
        ) : position === "ouvrier" ? (
          <Animated.View entering={reveal} style={styles.revealed} onLayout={measure}>
            {examples ? null : <PushPrompt />}
            <Upcoming appointments={data.appointments} />
            <Kpi label={t.worker.chantiers} value={t.worker.open} href="/pro/chantiers" wide />
          </Animated.View>
        ) : (
          <Animated.View entering={reveal} style={styles.revealed} onLayout={measure}>
            {/* Compte suspendu sans document en cause : l'alerte générique reste. */}
            {data.suspended && !data.renewals.some((r) => r.daysLeft < 0) ? (
              <Notice tone="error">{t.suspended}</Notice>
            ) : null}
            {data.radiated ? (
              <Notice tone="error">{t.radiated(data.radiated.reason)}</Notice>
            ) : null}
            {/* Inscription non finalisée : aucune action possible dans l'application (règle 10). */}
            {patron && data.visibility && data.visibility.missing.includes("abonnement") ? (
              <Notice tone="info">{t.hiddenSignup}</Notice>
            ) : null}
            {/* Rien reçu pour l'instant : l'espace rempli d'exemples (ADR 0184). */}
            {data.examplesShown && !examples ? (
              <ExamplesCard
                title={fr.proExamples.dashboardCard.title}
                text={fr.proExamples.dashboardCard.text}
                action={fr.proExamples.dashboardCard.open}
                onHide={() => void reload()}
              />
            ) : null}
            {/* Lot 101 : le chantier du jour en photo, puis la journée dans l'ordre. */}
            {data.hero ? (
              <Cascade index={0}>
                <DayHeroCard hero={data.hero} />
              </Cascade>
            ) : null}
            <Cascade index={1}>
              <DayTimeline
                items={data.day}
                currentId={data.currentDayItemId}
                onScene={!data.hero}
              />
            </Cascade>
            {/* Appels pris par la secrétaire, encore à traiter (ADR 0362) : patron et chef d'équipe. */}
            {secretaryTodo && secretaryTodo.count > 0 && teamCan(position, "secretary") ? (
              <Tappable
                role="link"
                aria-label={`${fr.proSecretary.alert.title(secretaryTodo.count)}. ${fr.proSecretary.alert.text(secretaryTodo.urgent)}`}
                onPress={() => router.push("/pro-secretaire")}
                style={styles.secretary}
              >
                <View style={styles.secretaryIcon}>
                  <Phone size={18} color={colors.danger} />
                </View>
                <View style={styles.secretaryText}>
                  <Text style={styles.secretaryTitle}>
                    {fr.proSecretary.alert.title(secretaryTodo.count)}
                  </Text>
                  <Text style={styles.secretaryHint}>
                    {fr.proSecretary.alert.text(secretaryTodo.urgent)}
                  </Text>
                </View>
                <ChevronRight size={18} color={colors.label} />
              </Tappable>
            ) : null}
            {/* « À faire » : cartes glissées, ou la liste entière avec « Tout voir ». */}
            {todo.length === 0 || allTodo ? (
              <View style={styles.todoBlock}>
                <TodoList items={todo} />
                {allTodo ? (
                  <Tappable role="button" onPress={() => setAllTodo(false)} hitSlop={8}>
                    <Text style={styles.sectionLinkText}>{live.seeLess}</Text>
                  </Tappable>
                ) : null}
              </View>
            ) : (
              <View style={styles.todoBlock}>
                <LiveSectionHead
                  title={live.todoTitle}
                  count={todo.length}
                  link={{ label: live.seeAll, onPress: () => setAllTodo(true) }}
                />
                <TodoCarousel items={todo} />
              </View>
            )}
            {activity && teamCan(position, "money") ? (
              <MonthMoneyCard
                data={data}
                upcomingCents={activity.upcomingCents}
                toCollectCents={activity.toCollectCents}
              />
            ) : null}
            {/* « À surveiller » : ce qui peut bloquer, le niveau expliqué, le dernier avis. */}
            {watch ? (
              <View style={styles.todoBlock}>
                <LiveSectionHead title={live.watchTitle} />
                {patron ? data.renewals.map((r) => <DocumentAlert key={r.type} {...r} />) : null}
                {patron && grade ? <LevelCard grade={grade} /> : null}
                {patron && data.latestReview ? <ReviewCard review={data.latestReview} /> : null}
                {profile && !profile.avatarUrl ? <PhotoNudge /> : null}
              </View>
            ) : null}
            {examples ? null : <PushPrompt compact />}
          </Animated.View>
        )}
      </Animated.ScrollView>
      <NewBadgeModal
        badge={newBadge}
        onClose={() => closeBadge()}
        onCollection={() => closeBadge(() => router.push("/pro-grade"))}
      />
      <StatusVeil shown={covered} />
    </SafeAreaView>
  );
}

const cardShadow = "0 1px 3px rgba(17, 23, 40, 0.06)";

const styles = StyleSheet.create({
  secretary: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: spacing(3.5),
    paddingHorizontal: spacing(4),
    borderRadius: 16,
    backgroundColor: colors["danger-soft"],
  },
  secretaryIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  secretaryText: { flex: 1, gap: 1 },
  secretaryTitle: { fontFamily: font.bold, fontSize: 15, color: colors.foreground },
  secretaryHint: { fontFamily: font.regular, fontSize: 13, color: colors.label },
  safe: { flex: 1, backgroundColor: colors.background },
  scroll: { backgroundColor: "transparent" },
  head: { minHeight: HEAD - spacing(8) },
  todoBlock: { gap: spacing(3) },
  content: { padding: spacing(4), gap: spacing(6) },
  revealed: { gap: spacing(6) },
  kpi: {
    flexGrow: 1,
    flexBasis: "40%",
    minHeight: 92,
    gap: spacing(1),
    overflow: "hidden",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing(4),
    boxShadow: cardShadow,
  },
  kpiWide: { flexBasis: "100%" },
  kpiLabel: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  kpiValue: { fontFamily: font.display, fontSize: 22, lineHeight: 28, color: colors.primary },
  kpiArc: { position: "absolute", right: -4, bottom: 6, width: 56, height: 36 },
  // Le détail s'arrête avant l'arc, comme sur le site.
  kpiDetailBox: { paddingRight: spacing(10) },
  sectionHead: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: spacing(3),
  },
  sectionTitle: {
    flexShrink: 1,
    fontFamily: font.display,
    fontSize: 19,
    letterSpacing: -0.4,
    color: colors.foreground,
  },
  sectionLink: { flexDirection: "row", alignItems: "center", gap: spacing(1) },
  sectionLinkText: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  // Prochains rendez-vous : une carte, une ligne par rendez-vous (ADR 0245).
  upcoming: {
    gap: spacing(3),
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing(5),
    boxShadow: cardShadow,
  },
  appointment: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingVertical: spacing(3),
  },
  appointmentBorder: { borderTopWidth: 1, borderTopColor: colors.border },
  appointmentIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors["primary-soft"],
    alignItems: "center",
    justifyContent: "center",
  },
  appointmentIconStart: { backgroundColor: colors["success-soft"] },
  appointmentText: { flex: 1, gap: 3 },
  cardTitle: { fontFamily: font.semibold, fontSize: 16, lineHeight: 22, color: colors.foreground },
  row: { flexDirection: "row", alignItems: "center", gap: spacing(1.5) },
  meta: {
    flexShrink: 1,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  emptyText: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
});
