import {
  ARTISAN_STAGES,
  artisanStage,
  chantierNext,
  chantierTask,
  isExampleId,
  type ChantierStatus,
  type ChantierTask,
} from "@menao/core";
import { router } from "expo-router";
import { ChevronRight } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { ExampleBadge } from "@/components/examples";
import { StageDots, Thumb, stageOf } from "@/components/pro/live-kit";
import { fr } from "@/i18n/fr";
import { formatDayNear, formatDayRelative, formatTime, keepTogether } from "@/lib/format";
import { prefetchChantier } from "@/lib/prefetch";
import type { ArtisanChantierRow } from "@/lib/pro-chantiers";
import { Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proChantiers;
const tl = fr.proLiveChantiers;
const { colors, font, radius, spacing } = theme;

/** Ce qui se passe ensuite, en quelques mots : le geste attendu, la date, ou ce qu'on attend. */
function nextLine(r: ArtisanChantierRow, task: ChantierTask | null, now: Date): string {
  const status = r.status as ChantierStatus;
  const name = r.client_first_name ?? fr.proFollowUp.yourClientFallback;
  if (task === "faire_devis" && r.appointment_at === null) return t.quoteToSend;
  if (task) return tl.tasks[task].line(name);
  const next = chantierNext(
    {
      status,
      appointment_at: r.appointment_at,
      start_at: r.start_at,
      works_end_at: r.works_end_at,
    },
    now,
  );
  if (next.at) {
    const day = formatDayRelative(next.at, now);
    if (next.kind === "rdv") return tl.visit(day, formatTime(next.at));
    if (next.kind === "demarrage") return tl.starts(day);
    if (next.kind === "travaux") return tl.until(formatDayNear(next.at, now));
  }
  // Visite passée : le chef et l'ouvrier, qui ne font pas le devis, le savent aussi.
  if (next.kind === "devis_a_envoyer") return t.quoteToSend;
  if (status === "devis_envoye" && r.sentAt) return tl.sentOn(formatDayNear(r.sentAt, now));
  return t.next[status];
}

/**
 * Un chantier dans la liste (F-455, ADR 0616), comme sur le site au téléphone : photo ou outils du
 * métier, titre et client, étape en six traits, ce qui vient ensuite et, quand c'est à l'artisan de
 * jouer, le bouton qui y mène.
 */
export function ChantierListRow({
  row: r,
  now,
  can,
}: {
  row: ArtisanChantierRow;
  now: Date;
  /** Gestes permis par la place dans l'équipe. */
  can: (task: ChantierTask) => boolean;
}) {
  const status = r.status as ChantierStatus;
  const found = chantierTask({ ...r, status }, now);
  const task = found && can(found) ? found : null;
  const stage = artisanStage(status);
  const stageIndex = stage ? ARTISAN_STAGES.indexOf(stage) : null;
  // « Date fixée » serait faux tant que l'artisan doit la fixer.
  const name = stage
    ? ((found === "fixer_date" ? undefined : fr.proLive.stageNow[status]) ??
      fr.proLive.stages[stage])
    : t.status[status];
  const client = [r.client_first_name, r.client_last_name].filter(Boolean).join(" ");
  const place = [client, r.ville_nom || r.code_postal].filter(Boolean).join(" · ");
  const next = nextLine(r, task, now);
  const example = isExampleId(r.chantier_id);
  return (
    <View style={styles.row}>
      <Tappable
        role="link"
        aria-label={[
          r.title,
          place,
          stageIndex === null ? name : tl.rowSpoken(name, stageOf(stageIndex)),
          next,
        ]
          .filter(Boolean)
          .join(", ")}
        onPressIn={() => prefetchChantier(r.chantier_id, r.title, place)}
        onPress={() => router.push(`/pro-chantier/${r.chantier_id}`)}
        scaleTo={0.985}
        style={styles.line}
      >
        <Thumb url={r.photoUrl} code={r.trade_code} seed={r.chantier_id} size={54} radius={14} />
        <View style={styles.texts}>
          <Text style={styles.title} numberOfLines={3}>
            {keepTogether(r.title)}
          </Text>
          <View style={[styles.inline, styles.place]}>
            {place ? (
              <Text style={styles.meta} numberOfLines={2}>
                {place}
              </Text>
            ) : null}
            {r.origin === "client" ? <Text style={styles.chip}>{tl.fromClient}</Text> : null}
          </View>
          <View style={[styles.inline, styles.stage]}>
            {stageIndex !== null ? <StageDots index={stageIndex} done={stage === "clos"} /> : null}
            <Text style={styles.stageName}>{name}</Text>
          </View>
          <Text style={styles.meta}>{next}</Text>
          {example ? (
            <View style={styles.badge}>
              <ExampleBadge />
            </View>
          ) : null}
        </View>
        {task ? null : <ChevronRight size={20} color={colors["subtle-foreground"]} />}
      </Tappable>
      {task ? (
        <Tappable
          role="link"
          aria-label={`${tl.tasks[task].action} : ${r.title}`}
          onPress={() =>
            router.push(
              // Exemples : la fiche, le devis d'un exemple ne s'écrit pas.
              !example && (task === "faire_devis" || task === "revoir_devis")
                ? `/pro-chantier/${r.chantier_id}/devis`
                : `/pro-chantier/${r.chantier_id}`,
            )
          }
          scaleTo={0.985}
          style={styles.button}
        >
          <Text style={styles.buttonText}>{tl.tasks[task].action}</Text>
        </Tappable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing(3.5), padding: spacing(4) },
  line: { flexDirection: "row", alignItems: "center", gap: 14 },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontFamily: font.semibold, fontSize: 16, lineHeight: 21, color: colors.foreground },
  inline: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  meta: {
    flexShrink: 1,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 19,
    color: colors["muted-foreground"],
  },
  chip: {
    overflow: "hidden",
    borderRadius: radius.pill,
    backgroundColor: colors["primary-soft"],
    paddingHorizontal: 8,
    paddingVertical: 2,
    fontFamily: font.semibold,
    fontSize: 11,
    color: colors["primary-strong"],
  },
  // Le nom et la ville entiers : la pastille passe dessous sur un petit écran.
  place: { flexWrap: "wrap", rowGap: 3 },
  stage: { gap: 10, marginTop: 3, marginBottom: 1 },
  stageName: { flexShrink: 1, fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  badge: { marginTop: spacing(1), alignItems: "flex-start" },
  button: {
    minHeight: theme.touchTarget,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    paddingHorizontal: spacing(5),
  },
  buttonText: { fontFamily: font.semibold, fontSize: 16, color: colors.surface },
});
