import type { ClientLogement, HomeWork, LogementKind } from "@menao/core";
import { LOGEMENT_COLORS } from "@menao/ui-tokens";
import { router } from "expo-router";
import {
  Building2,
  CalendarDays,
  ChevronRight,
  Flame,
  House,
  MapPin,
  Receipt,
  Ruler,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { LinearFill } from "@/components/client-space-kit";
import { HouseIllustration } from "@/components/house-illustration";
import { PageHead } from "@/components/pro/dossier-kit";
import { FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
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
  statut: Receipt,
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
 * « Mon logement » (F-237, lot 96, ADR 0435) : grand titre, carte violette pâle avec la maison au
 * trait, puis une ligne par information (adresse, type, surface, année, chauffage, statut) ;
 * toucher une ligne ouvre sa modification. La résidence principale propose d'ajouter une
 * résidence secondaire, présentée de la même façon.
 */
export function LogementScreen({ kind }: { kind: LogementKind }) {
  const [logements] = useFocusData(loadLogements);
  const [works] = useFocusData(loadHomeWorks);
  const reveal = useReveal(logements !== undefined);
  const title = kind === "principale" ? t.title : t.secondaryTitle;
  if (logements === undefined) return <FicheSkeleton />;
  const logement = logements?.[kind] ?? null;
  const secondary = logements?.secondaire ?? null;
  return (
    <FicheScreen>
      <PageHead title={title} />
      <Animated.View entering={reveal} style={styles.stack}>
        <View style={styles.intro}>
          <LinearFill
            horizontal
            stops={[
              [0, "#f3efff"],
              [1, colors.surface],
            ]}
          />
          {/* Dans une vue : sur le web, un <svg> seul passait sous le dégradé (positionné). */}
          <View>
            <HouseIllustration
              width={96}
              stroke={LOGEMENT_COLORS.fg}
              fill="rgba(124, 58, 237, 0.08)"
            />
          </View>
          <Text style={styles.introText}>{kind === "principale" ? t.lead : t.secondaryLead}</Text>
        </View>
        {logements === null ? <Notice tone="error">{t.unavailable}</Notice> : null}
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
        {kind === "principale" ? (
          secondary ? (
            <InfoRow
              icon={House}
              label={t.editSecondary}
              value={logementValue(secondary, "adresse") ?? logementValue(secondary, "type")}
              onPress={() =>
                router.push({ pathname: "/mon-logement", params: { logement: "secondaire" } })
              }
            />
          ) : (
            <Tappable
              role="link"
              onPress={() =>
                router.push({ pathname: "/mon-logement", params: { logement: "secondaire" } })
              }
              scaleTo={0.985}
              style={styles.secondary}
            >
              <House size={17} color={LOGEMENT_COLORS.fg} />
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

/** Ligne d'une information : icône violette, libellé, valeur (ou « À compléter »), chevron. */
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
      <Icon size={18} color={LOGEMENT_COLORS.fg} />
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
  intro: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    padding: spacing(3.5),
    overflow: "hidden",
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: "#f3efff",
  },
  introText: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: colors.label,
  },
  row: {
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
  rowTexts: { flex: 1, minWidth: 0 },
  rowLabel: { fontFamily: font.semibold, fontSize: 12, color: colors["muted-foreground"] },
  rowValue: { fontFamily: font.bold, fontSize: 14, color: colors.foreground },
  rowEmpty: { fontFamily: font.medium, color: colors["muted-foreground"] },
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
