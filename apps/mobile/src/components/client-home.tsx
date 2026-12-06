import {
  parisToday,
  seasonIdeas,
  type ClientHomeSummary,
  type LogementProgress,
} from "@menao/core";
import { CLIENT_NAV_COLORS, CLIENT_TODO_COLORS, LOGEMENT_COLORS } from "@menao/ui-tokens";
import { router } from "expo-router";
import {
  Building2,
  ChevronRight,
  ClipboardCheck,
  Clock,
  CreditCard,
  FilePen,
  FileSearch,
  Flower2,
  Leaf,
  MessageCircle,
  ShieldCheck,
  Snowflake,
  Star,
  Sun,
  type LucideIcon,
} from "lucide-react-native";
import { useCallback, useState } from "react";
import { Image, ScrollView, StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import {
  ClientChantierCard,
  openTodo,
  todoAmount,
  type HomeTodo,
} from "@/components/client-chantier-card";
import { LinearFill } from "@/components/client-space-kit";
import {
  HOME_GUTTER,
  HomeFrame,
  HomeHello,
  InviteCard,
  NeedEntry,
  Steps,
  TradeRow,
} from "@/components/home-kit";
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
} from "@/lib/format";
import { openTab } from "@/lib/navigation";
import { chooseSlot } from "@/lib/requests";
import { useUnread } from "@/lib/unread";
import { useFocusData } from "@/lib/use-focus-data";
import {
  Body,
  Chip,
  LinkText,
  Notice,
  Skeleton,
  Tappable,
  celebrate,
  useCountUp,
  useReveal,
} from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.clientSpace;
const d = fr.home.dashboard;
const { colors, font, radius, spacing } = theme;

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

/** Question sous « Bonjour » : ce qui attend le particulier, sinon « Un nouveau projet ? ». */
const summaryText = (summary: ClientHomeSummary) => {
  switch (summary.kind) {
    case "actions":
      return d.summary.actions(summary.count);
    case "a_jour":
      return d.summary.a_jour;
    case "demandes":
      return d.summary.demandes(summary.count);
    default:
      return d.newProjectTitle;
  }
};

/**
 * Accueil du particulier connecté, « ancienne + bleu » (F-239, lot 98, ADR 0437) : la structure
 * de l'accueil d'avant le lot 96 (marque, cloche et photo du compte, « Bonjour {prénom} ! », la
 * saisie avec Photo, Dicter et Urgent, les exemples) avec un lavis bleu en haut, le petit logo en
 * verre (lot 97), la saisie cerclée de bleu, l'invitation d'un artisan en dégradé MENAO et les
 * métiers sur fond bleu clair. Puis, s'il y en a, la chose à faire, les chiffres et les chantiers
 * en cours (demandes en attente et chantiers terminés : onglet « Chantiers ») ; plus bas, les idées
 * du mois et « Mon logement ». Fondu court à l'ouverture, chiffres qui défilent : rien d'autre.
 */
export function ClientHomeScreen() {
  const [home, reload] = useFocusData(loadClientHome);
  const { messages } = useUnread();
  const onRefresh = useCallback(async () => {
    await reload();
  }, [reload]);
  const reveal = useReveal(home !== undefined);
  const fresh = !!home && home.summary.kind === "accueil" && !home.draft;
  const busy =
    !!home &&
    (home.mine.chantiers.length > 0 || home.mine.requests.length > 0 || home.proposals.length > 0);
  const counters: { icon: LucideIcon; label: string; onPress: () => void }[] = [
    ...(home && home.awaitingRequests > 0
      ? [
          {
            icon: Clock,
            label: d.counts.requests(home.awaitingRequests),
            onPress: () => openTab("/chantiers"),
          },
        ]
      : []),
    ...(messages > 0
      ? [
          {
            icon: MessageCircle,
            label: fr.messages.unread(messages),
            onPress: () => openTab("/messages"),
          },
        ]
      : []),
  ];

  return (
    <HomeFrame wash onRefresh={onRefresh}>
      <HomeHello
        title={d.hello(home?.firstName ?? null)}
        subtitle={home ? summaryText(home.summary) : d.newProjectTitle}
        mood={home?.heroMood ?? "accueil"}
      >
        {counters.length > 0 ? (
          <View style={styles.counters}>
            {counters.map(({ icon: Icon, label, onPress }) => (
              <Tappable key={label} role="link" onPress={onPress} style={styles.counter}>
                <Icon size={14} color={colors["primary-strong"]} />
                <Text style={styles.counterText}>{label}</Text>
              </Tappable>
            ))}
          </View>
        ) : null}
      </HomeHello>
      <NeedEntry blue compact={busy} />
      <PushPrompt />
      {home === undefined ? (
        // Premier chargement : la forme de l'accueil plutôt qu'un rond qui tourne (ADR 0128).
        <View aria-busy role="progressbar" aria-label={fr.nav.loading} style={styles.skeleton}>
          <Skeleton height={64} />
          <Skeleton width="55%" height={20} />
          <Skeleton height={150} />
        </View>
      ) : home === null ? (
        <Notice tone="error">{t.error}</Notice>
      ) : (
        <Animated.View entering={reveal} style={styles.stack}>
          {busy ? <ActiveContent home={home} /> : null}
          <InviteCard />
          <TradeRow tint />
          {fresh ? <Steps /> : null}
          <Ideas />
          {fresh || home.logement.done < home.logement.total ? (
            <LogementCard progress={home.logement} />
          ) : null}
          <DraftRow home={home} />
        </Animated.View>
      )}
    </HomeFrame>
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
        <Icon size={18} color="#0284c7" />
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
      <Text role="heading" style={styles.sectionTitle}>
        {d.draftTitle}
      </Text>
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
 * chiffres, les rendez-vous proposés à accepter en un toucher et les chantiers en cours.
 */
function ActiveContent({ home }: { home: ClientHome }) {
  const { mine } = home;
  const [slotError, setSlotError] = useState<string | null>(null);
  const todoByChantier = new Map(home.todos.map((todo) => [todo.row.c.chantier_id, todo]));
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
    <View style={styles.active}>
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

      {home.active.length > 0 ? (
        <>
          <GroupTitle title={d.chantiersTitle} count={home.activeCount} />
          {home.active.map((c) => (
            <ClientChantierCard
              key={c.chantier_id}
              c={c}
              photoUrl={photoOf(c.photo_path)}
              tradeCode={home.tradeCodes[c.project_id] ?? null}
              todo={todoByChantier.get(c.chantier_id) ?? null}
            />
          ))}
        </>
      ) : null}
      {/* Demandes en attente et chantiers terminés : l'onglet « Chantiers ». */}
      <LinkText label={d.allChantiers} onPress={() => openTab("/chantiers")} />
    </View>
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

const styles = StyleSheet.create({
  stack: { gap: spacing(4.5) },
  active: { gap: spacing(3) },
  skeleton: { gap: spacing(3) },
  counters: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2), marginTop: spacing(1) },
  counter: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    borderRadius: radius.pill,
    backgroundColor: colors["primary-soft"],
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(1.5),
  },
  counterText: { fontFamily: font.semibold, fontSize: 13, color: colors["primary-strong"] },
  stackTight: { gap: spacing(1.5) },
  flex: { flex: 1, minWidth: 0 },
  section: { gap: spacing(3) },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: spacing(1.5) },
  sectionTitle: {
    fontFamily: font.display,
    fontSize: 20,
    letterSpacing: -0.4,
    color: colors.foreground,
  },
  bleed: { marginHorizontal: -HOME_GUTTER, flexGrow: 0 },
  bleedContent: { paddingHorizontal: HOME_GUTTER, gap: spacing(2.5) },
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
  slotsFrom: {
    fontFamily: font.semibold,
    fontSize: 15,
    color: colors["primary-strong"],
    marginBottom: spacing(2),
  },
  slotsChips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2), marginBottom: spacing(2) },
});
