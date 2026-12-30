import {
  HOME_FILTER_LABELS,
  LOGEMENT_USAGE_TEXTS,
  findHomes,
  homeActivity,
  homeFilters,
  homeName,
  homePlaceLine,
  isLogementUsage,
  logementProgress,
  type ClientLogement,
  type HomeFilter,
  type HomeWork,
  type LogementUsage,
} from "@menao/core";
import { router } from "expo-router";
import {
  Building2,
  CalendarDays,
  ChevronRight,
  Flame,
  MapPin,
  Plus,
  ReceiptEuro,
  Ruler,
  Search,
  ShieldCheck,
  Tag,
  Trash2,
  type LucideIcon,
} from "lucide-react-native";
import { useState } from "react";
import { Alert, Image, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Animated from "react-native-reanimated";
import { HomeFacade } from "@/components/home-facade";
import { PageHead } from "@/components/pro/dossier-kit";
import { FicheButton, FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { EnamelPlate } from "@/components/scene/enamel-plate";
import { fr } from "@/i18n/fr";
import { formatCivilDay } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import { deleteHome, loadHomesView, type Home, type HomesView } from "@/lib/logement";
import { goBack } from "@/lib/navigation";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Tappable, toast, useReveal } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.clientSpace.logement;
const m = fr.clientSpace.homes;
const { colors, font, spacing } = theme;

/** Rubriques de « Mon logement », dans l'ordre de la maquette, chacune modifiable à part. */
export const LOGEMENT_ROWS = [
  "usage",
  "adresse",
  "type",
  "surface",
  "annee",
  "chauffage",
  "statut",
] as const;
export type LogementRow = (typeof LOGEMENT_ROWS)[number];

const ROW_ICONS: Record<LogementRow, LucideIcon> = {
  usage: Tag,
  adresse: MapPin,
  type: Building2,
  surface: Ruler,
  annee: CalendarDays,
  chauffage: Flame,
  statut: ReceiptEuro,
};

const join = (parts: readonly (string | null | undefined | false)[], separator: string) =>
  parts.filter(Boolean).join(separator) || null;

/** Valeur affichée d'une rubrique, null tant qu'elle n'est pas renseignée. */
export function logementValue(
  l: (ClientLogement & Partial<Pick<Home, "usage">>) | null,
  row: LogementRow,
): string | null {
  if (!l) return null;
  switch (row) {
    case "usage":
      return isLogementUsage(l.usage) ? LOGEMENT_USAGE_TEXTS[l.usage].choice : null;
    case "adresse":
      return join([l.adresse, join([l.code_postal, l.ville_nom], " ")], ", ");
    case "type": {
      if (!l.type) return null;
      const kind = t.types[l.type as keyof typeof t.types] ?? l.type;
      const floor =
        l.type === "appartement" && l.etage !== null
          ? join([t.floor(l.etage), l.ascenseur ? t.withLift : null], " ")
          : null;
      return join([kind, floor], " · ");
    }
    case "surface":
      return join(
        [
          l.surface_m2 !== null ? t.surface(l.surface_m2) : null,
          l.pieces !== null ? t.rooms(l.pieces) : null,
        ],
        " · ",
      );
    case "annee":
      return l.annee_construction !== null ? String(l.annee_construction) : null;
    case "chauffage":
      return l.chauffage ? (t.chauffages[l.chauffage] ?? null) : null;
    case "statut":
      return l.statut ? (t.statuts[l.statut] ?? null) : null;
  }
}

/**
 * « Mon logement » (F-237) et « Mes logements » (F-477, ADR 0638), comme sur le site. Un seul bien :
 * sa fiche, avec un lien pour en ajouter un. Plusieurs : la liste, puis la fiche de chacun (`bien`).
 */
export function LogementScreen({ homeId }: { homeId: string | null }) {
  const [view, reload] = useFocusData(loadHomesView);
  if (view === undefined) return <FicheSkeleton />;
  if (view === null) {
    return (
      <FicheScreen onRefresh={reload}>
        <Notice tone="error">{t.unavailable}</Notice>
      </FicheScreen>
    );
  }
  const chosen = view.homes.find((home) => home.id === homeId);
  if (view.homes.length > 1 && !chosen) return <HomesList view={view} reload={reload} />;
  return <HomeSheet view={view} home={chosen ?? view.homes[0] ?? null} reload={reload} />;
}

const openAdd = () => router.push("/mon-logement-ajouter");

// ---------- Mes logements ----------

const THUMBS = {
  maison: require("../../assets/home-front/villa-thumb.webp") as number,
  immeuble: require("../../assets/home-front/building-thumb.webp") as number,
};

const BADGE_TONES: Record<LogementUsage, { backgroundColor: string; color: string }> = {
  principale: { backgroundColor: colors["primary-soft"], color: colors["primary-strong"] },
  secondaire: { backgroundColor: "#fff1c7", color: "#7a5200" },
  location: { backgroundColor: colors["success-soft"], color: colors.success },
  client: { backgroundColor: "#efe6fb", color: "#5b2f9c" },
  autre: { backgroundColor: colors.background, color: colors.label },
};

function UsageBadge({ usage }: { usage: string }) {
  if (!isLogementUsage(usage)) return null;
  const { badge } = LOGEMENT_USAGE_TEXTS[usage];
  return badge ? <Text style={[styles.badge, BADGE_TONES[usage]]}>{badge}</Text> : null;
}

function HomesList({ view, reload }: { view: HomesView; reload: () => Promise<void> }) {
  const { homes } = view;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<HomeFilter>("tous");
  const reveal = useReveal(true);
  const filters = homeFilters(homes);
  // Un filtre vidé par une suppression revient à « Tous ».
  const active = filters.some((f) => f.key === filter) ? filter : "tous";
  const found = findHomes(homes, active, query);
  return (
    <FicheScreen onRefresh={reload} keyboard>
      <Animated.View entering={reveal} style={styles.homes}>
        <View style={styles.listHead}>
          <Text role="heading" aria-level={1} style={styles.listTitle}>
            {m.title}
          </Text>
          <FicheButton label={m.add} icon={Plus} onPress={openAdd} />
        </View>
        <View style={styles.search}>
          <Search size={19} color={colors["muted-foreground"]} />
          <TextInput
            aria-label={m.searchLabel}
            value={query}
            onChangeText={setQuery}
            placeholder={m.search}
            placeholderTextColor={colors["muted-foreground"]}
            returnKeyType="search"
            clearButtonMode="while-editing"
            autoCorrect={false}
            style={styles.searchInput}
          />
        </View>
        {filters.length > 1 ? (
          <View role="group" aria-label={m.filtersLabel} style={styles.filters}>
            {filters.map(({ key, count }) => (
              <Pressable
                key={key}
                role="button"
                aria-pressed={active === key}
                onPress={() => {
                  haptic.select();
                  setFilter(key);
                }}
                style={[styles.filter, active === key && styles.filterOn]}
              >
                <Text style={[styles.filterText, active === key && styles.filterTextOn]}>
                  {`${HOME_FILTER_LABELS[key]} · ${count}`}
                </Text>
              </Pressable>
            ))}
          </View>
        ) : null}
        {found.length > 0 ? (
          found.map((home) => <HomeRow key={home.id} home={home} view={view} />)
        ) : (
          <Text role="status" style={styles.none}>
            {m.none}
          </Text>
        )}
      </Animated.View>
    </FicheScreen>
  );
}

function HomeRow({ home, view }: { home: Home; view: HomesView }) {
  const activity = homeActivity(view.jobs.filter((job) => job.logementId === home.id));
  const place = homePlaceLine(home) ?? m.noAddress;
  return (
    <Tappable
      role="link"
      aria-label={[homeName(home), place, activity?.label].filter(Boolean).join(", ")}
      onPress={() => router.push({ pathname: "/mon-logement", params: { bien: home.id } })}
      scaleTo={0.985}
      style={styles.home}
    >
      <Image
        source={home.type === "maison" ? THUMBS.maison : THUMBS.immeuble}
        aria-hidden
        style={styles.thumb}
      />
      <View style={styles.homeTexts}>
        <View style={styles.homeNameRow}>
          <Text style={styles.homeName}>{homeName(home)}</Text>
          <UsageBadge usage={home.usage} />
        </View>
        <Text style={styles.homePlace} numberOfLines={1}>
          {place}
        </Text>
        {activity ? (
          <Text style={[styles.activity, activity.kind === "fini" && styles.activityOver]}>
            {activity.label}
          </Text>
        ) : null}
      </View>
      <ChevronRight size={18} color={colors["muted-foreground"]} />
    </Tappable>
  );
}

// ---------- La fiche d'un bien ----------

/**
 * La fiche d'un bien (F-353, F-444) : la façade du client, dont les fenêtres s'allument à mesure
 * qu'elle se remplit, sa plaque au numéro de la rue, puis une ligne par information ; toucher une
 * ligne ouvre sa modification.
 */
function HomeSheet({
  view,
  home,
  reload,
}: {
  view: HomesView;
  home: Home | null;
  reload: () => Promise<void>;
}) {
  const reveal = useReveal(true);
  const several = view.homes.length > 1;
  const own = !home || (home.usage === "principale" && !several);
  const title = own ? t.title : homeName(home);
  const progress = logementProgress(home);
  const number = houseNumber(home?.adresse);
  const jobs = several && home ? view.jobs.filter((job) => job.logementId === home.id) : [];
  const chantiers = new Set(jobs.map((job) => job.chantierId));
  const works = several ? view.works.filter((w) => chantiers.has(w.chantierId)) : view.works;
  const rows = LOGEMENT_ROWS.filter(
    (row) =>
      (row !== "usage" || !own) &&
      // Le statut (propriétaire, locataire) ne dit rien du bien d'un client.
      (row !== "statut" || home?.usage !== "client"),
  );
  return (
    <FicheScreen onRefresh={reload}>
      <Animated.View entering={reveal} style={styles.stack}>
        <View style={styles.card}>
          <View>
            <HomeFacade
              type={home?.type ?? null}
              floor={home?.etage ?? null}
              done={progress.done}
              total={progress.total}
              style={styles.facade}
            />
            {number ? <EnamelPlate text={number} width={72} style={styles.plate} /> : null}
          </View>
          <View style={styles.head}>
            {home && !own ? <UsageBadge usage={home.usage} /> : null}
            <PageHead title={title} lead={t.lead} />
            <View
              role="progressbar"
              aria-label={title}
              aria-valuemin={0}
              aria-valuemax={progress.total}
              aria-valuenow={progress.done}
              style={styles.bar}
            >
              <View
                style={[styles.barDone, { width: `${(progress.done / progress.total) * 100}%` }]}
              />
            </View>
            <Text style={styles.progress}>
              {progress.done === progress.total
                ? t.complete
                : t.progress(progress.done, progress.total)}
            </Text>
          </View>
          {rows.map((row) => (
            <InfoRow
              key={row}
              icon={ROW_ICONS[row]}
              label={t.rows[row]}
              value={logementValue(home, row)}
              onPress={() =>
                router.push({
                  pathname: "/mon-logement-modifier",
                  params: { rubrique: row, ...(home ? { bien: home.id } : {}) },
                })
              }
            />
          ))}
        </View>
        {several && home ? (
          <HomeJobs home={home} jobs={jobs} />
        ) : home ? (
          <Tappable role="link" onPress={openAdd} scaleTo={0.985} style={styles.link}>
            <Plus size={18} color={colors["primary-strong"]} />
            <Text style={styles.linkText}>{m.addAnother}</Text>
          </Tappable>
        ) : null}
        {works.length > 0 ? <HomeWorks works={works} /> : null}
        {several && home ? <DeleteHome home={home} /> : null}
      </Animated.View>
    </FicheScreen>
  );
}

/** Demandes, devis et chantiers du bien, et le bouton pour en commencer un ici. */
function HomeJobs({ home, jobs }: { home: Home; jobs: HomesView["jobs"] }) {
  return (
    <View style={styles.works}>
      <Text role="heading" style={styles.worksTitle}>
        {m.jobs}
      </Text>
      {jobs.length === 0 ? <Text style={styles.workMeta}>{m.noJob}</Text> : null}
      {jobs.map(({ id, chantierId, title, artisanName, statusLabel }) => {
        const texts = (
          <View style={styles.rowTexts}>
            <Text style={styles.rowValue}>{title}</Text>
            <Text style={styles.workMeta}>{join([artisanName, statusLabel], " · ")}</Text>
          </View>
        );
        return chantierId ? (
          <Tappable
            key={id}
            role="link"
            onPress={() => router.push(`/chantier/${chantierId}`)}
            scaleTo={0.985}
            style={styles.work}
          >
            {texts}
            <ChevronRight size={16} color={colors.foreground} />
          </Tappable>
        ) : (
          <View key={id} style={styles.work}>
            {texts}
          </View>
        );
      })}
      <FicheButton
        label={m.start}
        icon={Plus}
        tall
        onPress={() => router.push({ pathname: "/recherche", params: { bien: home.id } })}
      />
    </View>
  );
}

function DeleteHome({ home }: { home: Home }) {
  const [pending, setPending] = useState(false);
  async function remove() {
    setPending(true);
    const deleted = await deleteHome(home.id);
    setPending(false);
    if (!deleted) return toast.error(t.error);
    goBack();
  }
  return (
    <Tappable
      role="button"
      aria-disabled={pending}
      disabled={pending}
      onPress={() =>
        Alert.alert(m.deleteTitle(homeName(home)), m.deleteText, [
          { text: m.cancel, style: "cancel" },
          { text: m.delete, style: "destructive", onPress: () => void remove() },
        ])
      }
      scaleTo={0.985}
      style={[styles.link, styles.delete]}
    >
      <Trash2 size={17} color={colors["muted-foreground"]} />
      <Text style={[styles.linkText, styles.deleteText]}>{m.delete}</Text>
    </Tappable>
  );
}

/**
 * Travaux réalisés (F-269), comme sur le site : chantiers réceptionnés, artisan, adresse du
 * chantier et garanties en cours ; toucher un chantier ouvre son dossier.
 */
function HomeWorks({ works }: { works: HomeWork[] }) {
  const w = t.works;
  return (
    <View style={styles.works}>
      <Text role="heading" style={styles.worksTitle}>
        {w.title}
      </Text>
      {works.map((work) => (
        <Tappable
          key={work.chantierId}
          role="link"
          aria-label={`${work.title}. ${w.open}`}
          onPress={() => router.push(`/chantier/${work.chantierId}`)}
          scaleTo={0.985}
          style={styles.work}
        >
          <View style={styles.rowTexts}>
            <Text style={styles.rowValue}>{work.title}</Text>
            <Text style={styles.workMeta}>
              {join(
                [
                  w.receivedOn(formatCivilDay(work.receivedOn)),
                  work.artisanName && w.by(work.artisanName),
                  work.address,
                ],
                " · ",
              )}
            </Text>
            {work.warranties.length > 0 ? (
              work.warranties.map((g) => (
                <View key={g.kind} style={styles.warranty}>
                  <ShieldCheck size={14} color={colors.success} />
                  <Text style={styles.warrantyText}>
                    {w.warrantyUntil(fr.warranties.kinds[g.kind].label, formatCivilDay(g.until))}
                  </Text>
                </View>
              ))
            ) : (
              <Text style={styles.workMeta}>{w.noWarranty}</Text>
            )}
          </View>
          <ChevronRight size={16} color={colors.foreground} />
        </Tappable>
      ))}
    </View>
  );
}

/** Numéro de la rue, avec son « bis » ou sa lettre, pour la plaque ; null sans numéro. */
function houseNumber(address: string | null | undefined): string | null {
  const [, number, suffix = ""] =
    /^\s*(\d{1,4})\s*(bis|ter|quater|[a-d](?=[\s,]|$))?(?=[\s,]|$)/i.exec(address ?? "") ?? [];
  return number ? `${number}${suffix ? ` ${suffix.toLowerCase()}` : ""}` : null;
}

/** Ligne d'une information : icône bleue, libellé, valeur (ou « À compléter »), chevron. */
function InfoRow({
  icon: Icon,
  label,
  value,
  onPress,
}: {
  icon: LucideIcon;
  label: string;
  value: string | null;
  onPress: () => void;
}) {
  return (
    <Tappable
      role="button"
      aria-label={`${label}, ${value ?? t.empty}. ${t.edit(label)}`}
      onPress={onPress}
      scaleTo={0.985}
      style={styles.row}
    >
      <Icon size={20} color={colors["primary-strong"]} />
      <View style={styles.rowTexts}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={[styles.rowValue, !value && styles.rowEmpty]} numberOfLines={2}>
          {value ?? t.empty}
        </Text>
      </View>
      <ChevronRight size={16} color={colors.foreground} />
    </Tappable>
  );
}

const styles = StyleSheet.create({
  stack: { gap: spacing(3) },
  card: {
    overflow: "hidden",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  facade: { height: 256 },
  plate: { position: "absolute", left: spacing(4), bottom: spacing(4) },
  head: { gap: spacing(3), padding: spacing(5) },
  bar: {
    height: 8,
    marginTop: spacing(1),
    overflow: "hidden",
    borderRadius: 4,
    backgroundColor: colors.border,
  },
  barDone: { height: 8, borderRadius: 4, backgroundColor: "#eda21c" },
  progress: { fontFamily: font.semibold, fontSize: 14, color: colors.label },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3.5),
    marginHorizontal: spacing(5),
    paddingVertical: spacing(3.5),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  rowTexts: { flex: 1, minWidth: 0, gap: 1 },
  rowLabel: { fontFamily: font.regular, fontSize: 13, color: colors.label },
  rowValue: { fontFamily: font.semibold, fontSize: 16, lineHeight: 21, color: colors.foreground },
  rowEmpty: { fontFamily: font.regular, color: colors["muted-foreground"] },
  link: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    minHeight: 44,
    paddingHorizontal: spacing(1),
  },
  linkText: { fontFamily: font.semibold, fontSize: 15, color: colors["primary-strong"] },
  delete: { alignSelf: "center", marginTop: spacing(3) },
  deleteText: { color: colors["muted-foreground"] },
  homes: { gap: spacing(3) },
  listHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(3),
  },
  listTitle: {
    flexShrink: 1,
    fontFamily: font.display,
    fontSize: 31,
    lineHeight: 34,
    letterSpacing: -1,
    color: colors.foreground,
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    height: 50,
    paddingHorizontal: spacing(4),
    borderRadius: 25,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  searchInput: {
    flex: 1,
    height: "100%",
    fontFamily: font.regular,
    fontSize: 16,
    color: colors.foreground,
  },
  filters: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  filter: {
    minHeight: 40,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  filterOn: { borderColor: colors.foreground, backgroundColor: colors.foreground },
  filterText: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  filterTextOn: { color: colors.surface },
  none: {
    padding: spacing(5),
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 21,
    color: colors.label,
  },
  home: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    padding: spacing(3),
    paddingRight: spacing(4),
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  thumb: { width: 68, height: 68, borderRadius: 18 },
  homeTexts: { flex: 1, minWidth: 0, gap: 2 },
  homeNameRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  homeName: { fontFamily: font.semibold, fontSize: 16, lineHeight: 21, color: colors.foreground },
  homePlace: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  activity: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  activityOver: { color: colors.label },
  badge: {
    alignSelf: "flex-start",
    overflow: "hidden",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 11,
    fontFamily: font.bold,
    fontSize: 12,
  },
  works: { gap: spacing(2.5), marginTop: spacing(3) },
  worksTitle: { fontFamily: font.bold, fontSize: 17, color: colors.foreground },
  work: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingHorizontal: spacing(3.5),
    paddingVertical: spacing(3),
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  workMeta: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  warranty: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  warrantyText: { flex: 1, fontFamily: font.medium, fontSize: 13, color: colors.label },
});
