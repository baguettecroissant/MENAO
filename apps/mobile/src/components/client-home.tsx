import {
  isChantierFinished,
  parisToday,
  seasonIdeas,
  type ChantierStatus,
  type LogementProgress,
} from "@menao/core";
import {
  CLIENT_HERO_GRADIENT,
  CLIENT_NAV_COLORS,
  CLIENT_TODO_COLORS,
  LOGEMENT_COLORS,
} from "@menao/ui-tokens";
import { router, useFocusEffect, useIsFocused } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  Bell,
  Building2,
  Camera,
  ChevronRight,
  ClipboardCheck,
  CreditCard,
  FilePen,
  FileSearch,
  Flower2,
  Leaf,
  Mic,
  ShieldCheck,
  Snowflake,
  Star,
  Sun,
  type LucideIcon,
} from "lucide-react-native";
import { useCallback, useState, type ReactNode } from "react";
import { Image, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { FinishedChantierCard } from "@/components/chantier/chantier-card";
import { RequestGroup } from "@/components/chantier/request-group";
import {
  ClientChantierCard,
  openTodo,
  todoAmount,
  type HomeTodo,
} from "@/components/client-chantier-card";
import { HeroFill, LinearFill, RoundButton } from "@/components/client-space-kit";
import { LightMark } from "@/components/light-mark";
import { GroupTitle, ListGroup, ListRow } from "@/components/list-kit";
import { FicheCard } from "@/components/pro/fiche-kit";
import { ProgressBar } from "@/components/pro/tools-kit";
import { PushPrompt } from "@/components/push-prompt";
import { fr } from "@/i18n/fr";
import { loadClientHome, type ClientHome } from "@/lib/client-home";
import { tradePhotoUrl } from "@/lib/client-space";
import {
  formatCents,
  formatCentsWhole,
  formatDateNumeric,
  formatDayMonthShort,
  formatMonthName,
  formatTime,
  formatToday,
} from "@/lib/format";
import { chooseSlot } from "@/lib/requests";
import { useUnread } from "@/lib/unread";
import { useFocusData } from "@/lib/use-focus-data";
import { Body, Chip, Notice, Skeleton, Tappable, celebrate, useCountUp, useReveal } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.clientSpace;
const { colors, font, radius, spacing } = theme;
const GUTTER = spacing(4.5);

/** Icône de la chose à faire, blanche sur le carré ambré de la carte jaune. */
const TODO_ICONS: Record<HomeTodo["kind"], LucideIcon> = {
  signer_devis: FilePen,
  payer_acompte: CreditCard,
  payer_demarrage: CreditCard,
  valider_reception: ClipboardCheck,
  confirmer_levee: ShieldCheck,
  payer_solde: CreditCard,
  donner_avis: Star,
};

/** Icône de la saison, devant « Idées pour {mois} » (janvier = 0). */
const SEASON_ICONS: readonly LucideIcon[] = [
  Snowflake,
  Snowflake,
  Flower2,
  Flower2,
  Flower2,
  Sun,
  Sun,
  Sun,
  Leaf,
  Leaf,
  Leaf,
  Snowflake,
];

/** Ouvre la saisie de la demande, avec une action lancée ou un texte prêt. */
const openSearch = (params: { texte?: string; metier?: string; action?: string } = {}) =>
  router.push({ pathname: "/recherche", params });

/**
 * Accueil du particulier connecté (F-237, lot 96, ADR 0435), maquette « Sur le téléphone » :
 * nouveau particulier (aucun chantier ni demande) → bandeau bleu, saisie, idées du mois et
 * « Mon logement » ; sinon la chose à faire en tête, trois chiffres, les chantiers en grandes
 * cartes photo, puis les demandes en attente et les chantiers terminés (ancien onglet
 * « Mes chantiers »). Fondu court à l'ouverture, chiffres qui défilent : rien d'autre.
 */
export function ClientHomeScreen() {
  const [home, reload] = useFocusData(loadClientHome);
  const { refresh } = useUnread();
  // Retour sur l'accueil : pastille de la cloche à jour.
  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );
  const onRefresh = useCallback(async () => {
    refresh();
    await reload();
  }, [refresh, reload]);
  const reveal = useReveal(home !== undefined);

  if (home === undefined) return <HomeSkeleton />;
  const fresh =
    home !== null &&
    home.mine.chantiers.length === 0 &&
    home.mine.requests.length === 0 &&
    home.proposals.length === 0;
  if (fresh) return <NewClientHome home={home} onRefresh={onRefresh} reveal={reveal} />;
  return <ActiveClientHome home={home} onRefresh={onRefresh} reveal={reveal} />;
}

type HomeProps = {
  onRefresh: () => Promise<void>;
  reveal: ReturnType<typeof useReveal>;
};

/** Défilement de l'accueil, tirer vers le bas pour relire. */
function HomeScroll({
  onRefresh,
  light = false,
  style,
  children,
}: {
  onRefresh: () => Promise<void>;
  light?: boolean;
  style?: object;
  children: ReactNode;
}) {
  const [refreshing, setRefreshing] = useState(false);
  return (
    <ScrollView
      style={styles.page}
      contentContainerStyle={style}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          tintColor={light ? colors["primary-foreground"] : colors.primary}
          accessibilityLabel={fr.nav.refreshing}
          onRefresh={async () => {
            setRefreshing(true);
            await onRefresh();
            setRefreshing(false);
          }}
        />
      }
    >
      {children}
    </ScrollView>
  );
}

/** Cloche des notifications, avec sa pastille ; blanche sur le bandeau bleu. */
function HomeBell({ light = false }: { light?: boolean }) {
  const { notifications } = useUnread();
  return (
    <Pressable
      role="button"
      aria-label={fr.notificationCenter.bell(notifications)}
      onPress={() => router.push("/notifications")}
      style={({ pressed }) => [styles.bell, light && styles.bellLight, pressed && styles.pressed]}
    >
      <Bell size={20} color={light ? colors["primary-foreground"] : colors.foreground} />
      {notifications > 0 ? (
        <View style={[styles.bellBadge, light && styles.bellBadgeLight]}>
          <Text style={styles.bellBadgeText}>{notifications > 9 ? "9+" : notifications}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * Nouveau particulier : bandeau bleu en dégradé (date, « Bonjour », question, maison au trait,
 * saisie), idées de travaux du mois en photos, puis « Mon logement ».
 */
function NewClientHome({ home, onRefresh, reveal }: HomeProps & { home: ClientHome }) {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  return (
    <HomeScroll onRefresh={onRefresh} light style={styles.freshContent}>
      {/* Texte de la barre d'état en blanc sur le bandeau bleu, tant que l'accueil est affiché. */}
      {focused ? <StatusBar style="light" /> : null}
      <View style={[styles.hero, { paddingTop: insets.top + spacing(3) }]}>
        <HeroFill colors={CLIENT_HERO_GRADIENT.stops} />
        {/* Bleu au-dessus du bandeau quand on tire la page vers le bas. */}
        <View style={styles.heroOverscroll} />
        <View style={styles.heroTop}>
          <Text style={styles.heroDate}>{formatToday()}</Text>
          <HomeBell light />
        </View>
        <View style={styles.heroHead}>
          <View style={styles.heroTexts}>
            <Text role="heading" aria-level={1} style={styles.heroHello}>
              {t.hello(home.firstName)}
            </Text>
            <Text style={styles.heroQuestion}>{t.heroQuestion}</Text>
          </View>
          <LightMark mood={home.heroMood} width={136} style={styles.heroMark} />
        </View>
        <DescribeCard hero />
      </View>
      <Animated.View entering={reveal} style={styles.freshBody}>
        <PushPrompt />
        <Ideas />
        <LogementCard progress={home.logement} />
        <DraftRow home={home} />
      </Animated.View>
    </HomeScroll>
  );
}

/** Carte de saisie : « Décrivez vos travaux… », bouton photo et micro (parcours de recherche). */
function DescribeCard({ hero = false }: { hero?: boolean }) {
  return (
    <View style={[styles.describe, hero ? styles.describeHero : styles.describePlain]}>
      <Pressable
        role="button"
        aria-label={t.describeLabel}
        onPress={() => openSearch()}
        style={({ pressed }) => [styles.describeField, pressed && styles.pressed]}
      >
        <Text style={styles.describeText}>{t.describe}</Text>
      </Pressable>
      <View style={styles.describeTools}>
        <RoundButton
          icon={Camera}
          label={t.photo}
          onPress={() => openSearch({ action: "photo" })}
        />
        <RoundButton
          icon={Mic}
          label={t.dictate}
          filled
          onPress={() => openSearch({ action: "dictee" })}
        />
      </View>
    </View>
  );
}

/** « Idées pour {mois} » : cartes photo qui défilent, chacune ouvre une demande toute prête. */
function Ideas() {
  const month = parisToday().slice(0, 7);
  const index = Number(month.slice(5, 7)) - 1;
  const Icon = SEASON_ICONS[index] ?? Snowflake;
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Icon size={16} color="#0284c7" />
        <Text role="heading" style={styles.sectionTitle}>
          {t.ideasTitle(formatMonthName(month))}
        </Text>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.bleedContent}
      >
        {seasonIdeas(index).map((idea) => {
          const photo = tradePhotoUrl(idea.trade);
          return (
            <Tappable
              key={idea.id}
              role="button"
              aria-label={idea.title}
              onPress={() => openSearch({ texte: idea.need, metier: idea.trade })}
              scaleTo={0.97}
              style={styles.idea}
            >
              {photo ? (
                <Image source={{ uri: photo }} style={styles.ideaPhoto} alt="" />
              ) : (
                <View style={styles.ideaPhoto} />
              )}
              <Text style={styles.ideaTitle} numberOfLines={2}>
                {idea.title}
              </Text>
            </Tappable>
          );
        })}
      </ScrollView>
    </View>
  );
}

/** « Mon logement · N sur 4 » et sa barre violette : ouvre l'écran Mon logement. */
function LogementCard({ progress }: { progress: LogementProgress }) {
  return (
    <Tappable
      role="link"
      aria-label={t.logementCardLabel(progress.done, progress.total)}
      onPress={() => router.push("/mon-logement")}
      scaleTo={0.985}
      style={styles.logement}
    >
      <View style={[styles.logementIcon, { backgroundColor: CLIENT_NAV_COLORS.logement.bg }]}>
        <Building2 size={20} color={CLIENT_NAV_COLORS.logement.fg} />
      </View>
      <View style={styles.logementTexts}>
        <Text style={styles.logementTitle}>{t.logementCard(progress.done, progress.total)}</Text>
        <ProgressBar
          value={progress.done}
          target={progress.total}
          label={t.logementCardLabel(progress.done, progress.total)}
          color={LOGEMENT_COLORS.bar}
          height={5}
        />
      </View>
      <ChevronRight size={18} color={colors["muted-foreground"]} />
    </Tappable>
  );
}

/** Dernière recherche commencée sans demande envoyée. */
function DraftRow({ home }: { home: ClientHome }) {
  const draft = home.draft;
  if (!draft) return null;
  const title = draft.title ?? fr.myChantiers.drafts.untitled;
  return (
    <>
      <Heading title={fr.home.dashboard.draftTitle} />
      <ListGroup>
        <ListRow
          icon={{ icon: FileSearch, tone: "neutral" }}
          label={`${fr.myChantiers.drafts.resume} : ${title}`}
          title={title}
          detail={[draft.city, fr.myChantiers.drafts.started(formatDateNumeric(draft.createdAt))]
            .filter(Boolean)
            .join(" · ")}
          onPress={() => router.push({ pathname: "/projet/[id]", params: { id: draft.id } })}
        />
      </ListGroup>
    </>
  );
}

/**
 * Particulier avec des chantiers ou des demandes : la chose à faire en tête (carte jaune), trois
 * chiffres, les chantiers en cours en grandes cartes, puis demandes, terminés et Mon logement.
 */
/**
 * Accueil avec chantiers : bandeau bleu bas (date, « Bonjour », pastille de l'état) et le logo en
 * verre dont la lumière suit la situation (lot 97, ADR 0436), puis le contenu.
 */
function ActiveClientHome({ home, onRefresh, reveal }: HomeProps & { home: ClientHome | null }) {
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const mood = home?.heroMood ?? "en_cours";
  const pill =
    home === null
      ? null
      : mood === "urgent"
        ? t.heroMood.urgent
        : mood === "termine"
          ? t.heroMood.finished
          : home.figures.active > 0
            ? t.heroMood.active(home.figures.active)
            : null;
  return (
    <HomeScroll onRefresh={onRefresh} light style={styles.freshContent}>
      {focused ? <StatusBar style="light" /> : null}
      <View style={[styles.hero, styles.heroActive, { paddingTop: insets.top + spacing(3) }]}>
        <HeroFill colors={CLIENT_HERO_GRADIENT.stops} />
        <View style={styles.heroOverscroll} />
        <View style={styles.heroTop}>
          <Text style={styles.heroDate}>{formatToday()}</Text>
          <HomeBell light />
        </View>
        <View style={styles.heroHead}>
          <View style={styles.heroTexts}>
            <Text role="heading" aria-level={1} style={styles.heroHello}>
              {t.hello(home?.firstName ?? null)}
            </Text>
            {pill ? <Text style={styles.heroPill}>{pill}</Text> : null}
          </View>
          <LightMark mood={mood} width={136} style={styles.heroMark} />
        </View>
      </View>
      {home === null ? (
        <View style={styles.activeBody}>
          <Notice tone="error">{t.error}</Notice>
        </View>
      ) : (
        <Animated.View entering={reveal} style={styles.activeBody}>
          <PushPrompt />
          <ActiveContent home={home} />
        </Animated.View>
      )}
    </HomeScroll>
  );
}

function ActiveContent({ home }: { home: ClientHome }) {
  const { mine } = home;
  const [slotError, setSlotError] = useState<string | null>(null);
  const todoByChantier = new Map(home.todos.map((todo) => [todo.row.c.chantier_id, todo]));
  const finished = mine.chantiers.filter((c) => isChantierFinished(c.status as ChantierStatus));
  const pendingProjects = [
    ...new Set(mine.requests.filter((r) => !r.chantier_id).map((r) => r.project_id)),
  ];
  const now = new Date();
  const photoOf = (path: string | null) => (path ? (mine.photoByPath.get(path) ?? null) : null);
  const first = home.todos[0];

  /** Accepter en un toucher (ADR 0222) : un toucher fixe le rendez-vous. */
  async function choose(proposalId: string, slot: string) {
    setSlotError(null);
    const result = await chooseSlot(proposalId, slot);
    if ("error" in result) return setSlotError(result.error);
    celebrate(fr.moments.appointment);
    router.push(`/chantier/${result.chantierId}`);
  }

  return (
    <>
      {first ? <TodoCard todo={first} more={home.todos.length - 1} /> : null}
      {mine.chantiers.length > 0 ? (
        <Figures
          active={home.figures.active}
          todo={home.todos.length}
          paidCents={home.figures.paidCents}
        />
      ) : null}

      {home.proposals.length > 0 ? (
        <>
          <GroupTitle title={fr.myChantiers.slots.title} count={home.proposals.length} />
          {slotError ? <Notice tone="error">{slotError}</Notice> : null}
          {home.proposals.map((p) => (
            <FicheCard key={p.id} padding={4} gap={0}>
              <Text style={styles.slotsFrom}>{fr.myChantiers.slots.from(p.artisan)}</Text>
              <View style={styles.slotsChips}>
                {p.slots.map((iso) => (
                  <Chip
                    key={iso}
                    label={fr.proAppointment.suggestion(formatDayMonthShort(iso), formatTime(iso))}
                    onPress={() => choose(p.id, iso)}
                  />
                ))}
              </View>
              <Body muted>{fr.myChantiers.slots.hint}</Body>
            </FicheCard>
          ))}
        </>
      ) : null}

      {home.active.map((c) => (
        <ClientChantierCard
          key={c.chantier_id}
          c={c}
          photoUrl={photoOf(c.photo_path)}
          tradeCode={home.tradeCodes[c.project_id] ?? null}
          todo={todoByChantier.get(c.chantier_id) ?? null}
        />
      ))}

      {pendingProjects.length > 0 ? (
        <>
          <GroupTitle title={t.pendingTitle} count={pendingProjects.length} />
          {pendingProjects.map((projectId) => (
            <RequestGroup
              key={projectId}
              items={mine.requests.filter((r) => r.project_id === projectId)}
              photoUrl={mine.photoByProject.get(projectId) ?? null}
              now={now}
              cancelledByClient={mine.cancelledByClient}
              chantier={mine.chantierOf.get(projectId) ?? null}
            />
          ))}
        </>
      ) : null}

      <Heading title={t.newProject} />
      <DescribeCard />
      <DraftRow home={home} />

      {finished.length > 0 ? (
        <>
          <GroupTitle title={t.finishedTitle} count={finished.length} />
          {finished.map((c) => (
            <FinishedChantierCard key={c.chantier_id} c={c} photoUrl={photoOf(c.photo_path)} />
          ))}
        </>
      ) : null}

      {home.logement.done < home.logement.total ? <LogementCard progress={home.logement} /> : null}
    </>
  );
}

/** Carte jaune de la chose à faire, en tête de l'accueil. */
function TodoCard({ todo, more }: { todo: HomeTodo; more: number }) {
  const Icon = TODO_ICONS[todo.kind];
  const amount = todoAmount(todo);
  const title = t.todo[todo.kind](todo.row.c.artisan_name);
  const detail = [
    amount === null
      ? null
      : todo.kind === "signer_devis"
        ? t.ttc(formatCents(amount))
        : formatCents(amount),
    todo.row.c.title,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <View style={styles.stackTight}>
      <Tappable
        role="link"
        aria-label={`${title}, ${detail}`}
        onPress={() => openTodo(todo)}
        scaleTo={0.985}
        style={styles.todo}
      >
        <LinearFill
          horizontal
          stops={[
            [0, CLIENT_TODO_COLORS.from],
            [1, colors.surface],
          ]}
        />
        <View style={styles.todoIcon}>
          <Icon size={18} strokeWidth={2.2} color={colors["primary-foreground"]} />
        </View>
        <View style={styles.flex}>
          <Text style={styles.todoTitle} numberOfLines={2}>
            {title}
          </Text>
          <Text style={styles.todoDetail} numberOfLines={1}>
            {detail}
          </Text>
        </View>
        <ChevronRight size={18} color={colors.foreground} />
      </Tappable>
      {more > 0 ? <Text style={styles.more}>{t.moreTodos(more)}</Text> : null}
    </View>
  );
}

/** Trois chiffres (en cours, à faire, payé) qui défilent 0,6 s à l'ouverture. */
function Figures({ active, todo, paidCents }: { active: number; todo: number; paidCents: number }) {
  const shownActive = useCountUp(active);
  const shownTodo = useCountUp(todo);
  const shownPaid = useCountUp(paidCents);
  const figures = [
    { value: String(shownActive), spoken: String(active), label: t.figures.active },
    { value: String(shownTodo), spoken: String(todo), label: t.figures.todo },
    {
      value: formatCentsWhole(shownPaid),
      spoken: formatCentsWhole(paidCents),
      label: t.figures.paid,
    },
  ];
  return (
    <View role="list" aria-label={t.figures.label} style={styles.figures}>
      {figures.map((f) => (
        <View
          key={f.label}
          role="listitem"
          accessible
          aria-label={`${f.spoken} ${f.label}`}
          style={styles.figure}
        >
          <Text style={styles.figureValue} numberOfLines={1} adjustsFontSizeToFit>
            {f.value}
          </Text>
          <Text style={styles.figureLabel}>{f.label}</Text>
        </View>
      ))}
    </View>
  );
}

/** Titre de groupe sans nombre (mêmes lettres que GroupTitle). */
function Heading({ title }: { title: string }) {
  return (
    <Text role="heading" style={styles.heading}>
      {title}
    </Text>
  );
}

/** Premier chargement : la forme de l'accueil plutôt qu'un rond qui tourne (ADR 0128). */
function HomeSkeleton() {
  const insets = useSafeAreaInsets();
  return (
    <View
      aria-busy
      role="progressbar"
      aria-label={fr.nav.loading}
      style={[styles.page, styles.content, { paddingTop: insets.top + spacing(2) }]}
    >
      <Skeleton width="45%" height={14} />
      <Skeleton width="65%" height={30} />
      <Skeleton height={64} />
      <View style={styles.figures}>
        <Skeleton height={60} style={styles.flex} />
        <Skeleton height={60} style={styles.flex} />
        <Skeleton height={60} style={styles.flex} />
      </View>
      <Skeleton height={260} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: GUTTER, paddingBottom: spacing(10), gap: spacing(3) },
  freshContent: { paddingBottom: spacing(10) },
  stackTight: { gap: spacing(1.5) },
  flex: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.8 },
  bell: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  bellLight: { borderWidth: 0, backgroundColor: "rgba(255, 255, 255, 0.16)" },
  bellBadge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: colors.danger,
    borderWidth: 2,
    borderColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  bellBadgeLight: { borderColor: CLIENT_HERO_GRADIENT.stops[1] },
  bellBadgeText: { fontFamily: font.bold, fontSize: 10, color: colors["primary-foreground"] },
  // Bandeau du nouveau particulier.
  hero: {
    gap: spacing(3),
    paddingHorizontal: GUTTER,
    paddingBottom: spacing(6.5),
  },
  heroOverscroll: {
    position: "absolute",
    top: -1000,
    left: 0,
    right: 0,
    height: 1000,
    backgroundColor: CLIENT_HERO_GRADIENT.stops[1],
  },
  heroTop: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  heroDate: {
    flex: 1,
    fontFamily: font.semibold,
    fontSize: 12.5,
    color: "rgba(255, 255, 255, 0.85)",
  },
  heroHead: { flexDirection: "row", alignItems: "flex-start", gap: spacing(2) },
  heroActive: { paddingBottom: spacing(5) },
  heroMark: { marginTop: -spacing(3), marginRight: -spacing(3), marginBottom: -spacing(4) },
  heroPill: {
    alignSelf: "flex-start",
    overflow: "hidden",
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(1),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.3)",
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    fontFamily: font.semibold,
    fontSize: 12.5,
    color: colors["primary-foreground"],
  },
  activeBody: { gap: spacing(3), paddingHorizontal: GUTTER, paddingTop: spacing(4.5) },
  heroTexts: { flex: 1, gap: spacing(3) },
  heroHello: {
    fontFamily: font.display,
    fontSize: 30,
    lineHeight: 32,
    letterSpacing: -0.9,
    color: colors["primary-foreground"],
  },
  heroQuestion: {
    fontFamily: font.regular,
    fontSize: 14.5,
    lineHeight: 20,
    color: "rgba(255, 255, 255, 0.92)",
  },
  freshBody: { gap: spacing(3), paddingHorizontal: GUTTER, paddingTop: spacing(4.5) },
  // Carte de saisie.
  describe: {
    gap: spacing(2.5),
    padding: spacing(3),
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  describeHero: { boxShadow: "0 10px 24px rgba(10, 20, 70, 0.25)" },
  describePlain: { borderWidth: 1, borderColor: colors.border },
  describeField: { minHeight: 28, justifyContent: "center" },
  describeText: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  describeTools: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  // Idées du mois.
  section: { gap: spacing(3) },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: spacing(1.5) },
  sectionTitle: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  bleed: { marginHorizontal: -GUTTER, flexGrow: 0 },
  bleedContent: { paddingHorizontal: GUTTER, gap: spacing(2.5) },
  idea: {
    width: 150,
    overflow: "hidden",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  ideaPhoto: { width: "100%", height: 96, backgroundColor: colors.border },
  ideaTitle: {
    minHeight: 50,
    paddingHorizontal: spacing(2.5),
    paddingVertical: spacing(2),
    fontFamily: font.bold,
    fontSize: 13,
    lineHeight: 17,
    color: colors.foreground,
  },
  // Mon logement.
  logement: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    padding: spacing(3.5),
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  logementIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  logementTexts: { flex: 1, gap: spacing(1.5) },
  logementTitle: { fontFamily: font.bold, fontSize: 14.5, color: colors.foreground },
  // Chose à faire.
  todo: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    padding: spacing(3.5),
    overflow: "hidden",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: CLIENT_TODO_COLORS.border,
    backgroundColor: CLIENT_TODO_COLORS.from,
  },
  todoIcon: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: CLIENT_TODO_COLORS.icon,
    alignItems: "center",
    justifyContent: "center",
  },
  todoTitle: { fontFamily: font.bold, fontSize: 14, color: colors.foreground },
  todoDetail: { fontFamily: font.regular, fontSize: 12.5, color: colors.label },
  more: {
    paddingHorizontal: spacing(1),
    fontFamily: font.regular,
    fontSize: 12.5,
    color: colors["muted-foreground"],
  },
  // Chiffres.
  figures: { flexDirection: "row", gap: spacing(2.5) },
  figure: {
    flex: 1,
    gap: 2,
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(2.5),
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  figureValue: {
    fontFamily: font.display,
    fontSize: 20,
    letterSpacing: -0.4,
    color: colors.foreground,
  },
  figureLabel: {
    fontFamily: font.semibold,
    fontSize: 11.5,
    color: colors["muted-foreground"],
  },
  heading: {
    marginTop: spacing(2),
    marginBottom: -spacing(1),
    fontFamily: font.display,
    fontSize: 18,
    letterSpacing: -0.4,
    color: colors.foreground,
  },
  // Rendez-vous proposés.
  slotsFrom: {
    fontFamily: font.semibold,
    fontSize: 15,
    color: colors["primary-strong"],
    marginBottom: spacing(2),
  },
  slotsChips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2), marginBottom: spacing(2) },
});
