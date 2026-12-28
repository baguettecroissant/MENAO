import {
  logementProgress,
  type ClientLogement,
  type HomeWork,
  type LogementKind,
} from "@menao/core";
import { router } from "expo-router";
import {
  Building2,
  CalendarDays,
  ChevronRight,
  Flame,
  House,
  MapPin,
  ReceiptEuro,
  Ruler,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { HomeFacade } from "@/components/home-facade";
import { PageHead } from "@/components/pro/dossier-kit";
import { FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { EnamelPlate } from "@/components/scene/enamel-plate";
import { fr } from "@/i18n/fr";
import { formatCivilDay } from "@/lib/format";
import { loadHomeWorks, loadLogements } from "@/lib/logement";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Tappable, useReveal } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.clientSpace.logement;
const { colors, font, spacing } = theme;

/** Rubriques de « Mon logement », dans l'ordre de la maquette, chacune modifiable à part. */
export const LOGEMENT_ROWS = [
  "adresse",
  "type",
  "surface",
  "annee",
  "chauffage",
  "statut",
] as const;
export type LogementRow = (typeof LOGEMENT_ROWS)[number];

const ROW_ICONS: Record<LogementRow, LucideIcon> = {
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
export function logementValue(l: ClientLogement | null, row: LogementRow): string | null {
  if (!l) return null;
  switch (row) {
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
 * « Mon logement » (F-237, ADR 0435), la même carte que sur le site (F-353, F-444) : la façade du
 * client, dont les fenêtres s'allument à mesure que la fiche se remplit, sa plaque au numéro de la
 * rue, puis une ligne par information (adresse, type, surface, année, chauffage, statut) ; toucher
 * une ligne ouvre sa modification. La résidence principale propose d'ajouter une résidence
 * secondaire, présentée de la même façon.
 */
export function LogementScreen({ kind }: { kind: LogementKind }) {
  const [logements] = useFocusData(loadLogements);
  const [works] = useFocusData(loadHomeWorks);
  const reveal = useReveal(logements !== undefined);
  const title = kind === "principale" ? t.title : t.secondaryTitle;
  if (logements === undefined) return <FicheSkeleton />;
  const logement = logements?.[kind] ?? null;
  const secondary = logements?.secondaire ?? null;
  const progress = logementProgress(logement);
  const number = houseNumber(logement?.adresse);
  return (
    <FicheScreen>
      <Animated.View entering={reveal} style={styles.stack}>
        {logements === null ? <Notice tone="error">{t.unavailable}</Notice> : null}
        <View style={styles.card}>
          <View>
            <HomeFacade
              type={logement?.type ?? null}
              floor={logement?.etage ?? null}
              done={progress.done}
              total={progress.total}
              style={styles.facade}
            />
            {number ? <EnamelPlate text={number} width={72} style={styles.plate} /> : null}
          </View>
          <View style={styles.head}>
            <PageHead title={title} lead={kind === "principale" ? t.lead : t.secondaryLead} />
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
          {LOGEMENT_ROWS.map((row) => (
            <InfoRow
              key={row}
              icon={ROW_ICONS[row]}
              label={t.rows[row]}
              value={logementValue(logement, row)}
              onPress={() =>
                router.push({ pathname: "/mon-logement-modifier", params: { kind, rubrique: row } })
              }
            />
          ))}
        </View>
        {kind === "principale" ? (
          secondary ? (
            <View style={styles.card}>
              <InfoRow
                icon={House}
                label={t.editSecondary}
                value={logementValue(secondary, "adresse") ?? logementValue(secondary, "type")}
                onPress={() =>
                  router.push({ pathname: "/mon-logement", params: { logement: "secondaire" } })
                }
                first
              />
            </View>
          ) : (
            <Tappable
              role="link"
              onPress={() =>
                router.push({ pathname: "/mon-logement", params: { logement: "secondaire" } })
              }
              scaleTo={0.985}
              style={styles.secondary}
            >
              <House size={17} color={colors["primary-strong"]} />
              <Text style={styles.secondaryText}>{t.addSecondary}</Text>
            </Tappable>
          )
        ) : null}
        {kind === "principale" && works && works.length > 0 ? <HomeWorks works={works} /> : null}
      </Animated.View>
    </FicheScreen>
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
  first = false,
}: {
  icon: LucideIcon;
  label: string;
  value: string | null;
  onPress: () => void;
  /** Première ligne de sa carte : pas de filet au-dessus. */
  first?: boolean;
}) {
  return (
    <Tappable
      role="button"
      aria-label={`${label}, ${value ?? t.empty}. ${t.edit(label)}`}
      onPress={onPress}
      scaleTo={0.985}
      style={[styles.row, !first && styles.rowLine]}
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
  },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.border },
  rowTexts: { flex: 1, minWidth: 0, gap: 1 },
  rowLabel: { fontFamily: font.regular, fontSize: 13, color: colors.label },
  rowValue: { fontFamily: font.semibold, fontSize: 16, lineHeight: 21, color: colors.foreground },
  rowEmpty: { fontFamily: font.regular, color: colors["muted-foreground"] },
  secondary: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2.5),
    paddingHorizontal: spacing(1),
    paddingVertical: spacing(2),
  },
  secondaryText: { flex: 1, fontFamily: font.medium, fontSize: 13.5, color: colors.label },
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
