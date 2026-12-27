import {
  SITUATION_MAX_PERCENT,
  situationAmounts,
  situationCatchUp,
  situationGroups,
} from "@menao/core";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Lock } from "lucide-react-native";
import { StyleSheet, Text, View } from "react-native";
import { CompactDatePicker } from "@/components/date-time-fields";
import { FicheButton, FicheCard, FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { fr } from "@/i18n/fr";
import { toIsoDate } from "@/lib/dates";
import { formatCents, formatSignedCents } from "@/lib/format";
import {
  amendmentsWorkHtCents,
  issueSituation,
  loadSituationSetup,
  type SituationSetup,
} from "@/lib/pro-settlements";
import { situationRetentionPreview } from "@/lib/retention-view";
import { uploadId } from "@/lib/uploads";
import { useFocusData } from "@/lib/use-focus-data";
import { Chip, Notice, TextField, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proSituation;
const { colors, font, spacing } = theme;
const dayIn = (days: number) => toIsoDate(new Date(Date.now() + days * 86_400_000));
const rate = (bp: number) => `${(bp / 100).toLocaleString("fr-FR")} %`;
const STEPS = [25, 50, 75, 100];

/**
 * Facture de situation (lot 111 C2b, ADR 0483), comme sur le site : avancement cumulé par partie
 * du devis signé, aperçu des montants (@menao/core) ; la base refait le calcul et numérote.
 * Avenants signés (lot 112 F2, maquette P112F2Situations) : une partie par avenant avec son
 * avancement (jamais en baisse), ses moins-values « Retiré : déduit en entier », sans curseur.
 * Retenue de garantie du devis signé (lot 114, F-308) : sous le total, la retenue de cette
 * situation puis le net à payer, calculés comme la base ; une caution bancaire est mentionnée.
 * Chantier commencé poste par poste sur le site (F-416) : une partie avancée ici fait rattraper ses
 * postes en retard, comme dans la base.
 */
export default function SituationScreen() {
  const { chantier } = useLocalSearchParams<{ chantier: string }>();
  const [setup] = useFocusData(
    () => loadSituationSetup(chantier ?? ""),
    undefined,
    `situation-${chantier}`,
  );
  if (setup === undefined) {
    return (
      <FicheScreen title={t.open}>
        <FicheSkeleton />
      </FicheScreen>
    );
  }
  if (setup === null || !chantier) {
    return (
      <FicheScreen title={t.open}>
        <Notice tone="error">{fr.errors.generic}</Notice>
      </FicheScreen>
    );
  }
  if (!setup.allowed) {
    return (
      <FicheScreen title={t.open}>
        <Notice tone="info">{t.locked}</Notice>
      </FicheScreen>
    );
  }
  return <SituationForm chantierId={chantier} setup={setup} />;
}

function SituationForm({ chantierId, setup }: { chantierId: string; setup: SituationSetup }) {
  const groups = situationGroups(setup.lines);
  const [id] = useState(() => uploadId());
  // Parties : celles du devis, puis une par avenant signé avec des plus-values (lot 112 F2).
  const parts = [
    ...groups,
    ...setup.amendments
      .filter((a) => a.plusHtCents > 0)
      .map((a) => ({ key: a.key, title: a.label, htCents: a.plusHtCents })),
  ];
  const [filled, setFilled] = useState<Record<string, number>>(() =>
    Object.fromEntries(parts.map((g) => [g.key, setup.previousProgress[g.key] ?? 0])),
  );
  const progress = situationCatchUp(setup.lines, setup.previousProgress, filled);
  const [dueOn, setDueOn] = useState(dayIn(30));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const amounts = situationAmounts({
    lines: setup.lines,
    quoteVat: setup.quoteVat,
    quoteTotalTtcCents: setup.quoteTotalTtcCents,
    depositsTtcCents: setup.depositsTtcCents,
    progress,
    previous: setup.previousVat,
    amendments: setup.amendments,
  });
  // Retenue : mêmes entrées que le calcul de la situation, sans les acomptes (@menao/core).
  const retention = situationRetentionPreview({
    retention: setup.retention,
    work: {
      lines: setup.lines,
      quoteVat: setup.quoteVat,
      quoteTotalTtcCents: setup.quoteTotalTtcCents,
      progress,
      amendments: setup.amendments,
    },
    creditsCents: setup.creditsCents,
    previousCents: setup.previousRetentionCents,
    invoiceTtcCents: amounts.totalTtcCents,
  });
  const raised = parts.some((g) => (filled[g.key] ?? 0) > (setup.previousProgress[g.key] ?? 0));
  const amendmentDeposits = setup.amendments.reduce((sum, a) => sum + a.depositsTtcCents, 0);

  async function submit() {
    if (amounts.complete) return setError(t.complete);
    if (!raised || amounts.totalTtcCents <= 0) return setError(t.nothing);
    setError(null);
    setBusy(true);
    const r = await issueSituation({ id, chantierId, progress, dueOn });
    setBusy(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    toast.success(t.done(r.numero ?? ""));
    router.back();
  }

  return (
    <FicheScreen
      title={t.title(setup.number)}
      footer={
        <FicheButton
          label={t.submit}
          tall
          loading={busy}
          disabled={amounts.complete || !raised}
          onPress={() => void submit()}
        />
      }
    >
      <Text style={styles.muted}>{t.intro}</Text>
      {groups.map((g) => (
        <PartCard
          key={g.key}
          title={g.title ?? t.noSection}
          htCents={g.htCents}
          before={setup.previousProgress[g.key] ?? 0}
          value={filled[g.key] ?? setup.previousProgress[g.key] ?? 0}
          onChange={(next) => setFilled((p) => ({ ...p, [g.key]: next }))}
        />
      ))}
      {setup.amendments.length > 0 ? (
        <Text role="heading" style={styles.overline}>
          {t.amendmentsTitle}
        </Text>
      ) : null}
      {setup.amendments.map((a) => (
        <View key={a.key} style={styles.amendment}>
          {a.plusHtCents > 0 ? (
            <PartCard
              title={a.label}
              htCents={a.plusHtCents}
              before={setup.previousProgress[a.key] ?? 0}
              value={filled[a.key] ?? setup.previousProgress[a.key] ?? 0}
              onChange={(next) => setFilled((p) => ({ ...p, [a.key]: next }))}
            />
          ) : null}
          {a.moinsHtCents > 0 ? (
            <FicheCard>
              <View style={styles.head}>
                <Text style={[styles.label, styles.flex]} numberOfLines={2}>
                  {t.amendmentMoins(a.label)}
                </Text>
                <Text style={styles.negative}>{formatSignedCents(-a.moinsHtCents)} HT</Text>
              </View>
              <View style={styles.removed}>
                <Lock size={14} color={colors["muted-foreground"]} />
                <Text style={styles.small}>{t.removed}</Text>
              </View>
            </FicheCard>
          ) : null}
        </View>
      ))}

      <FicheCard>
        {setup.amendments.length > 0 ? (
          <>
            <View style={styles.total}>
              <Text style={styles.muted}>{t.workQuote}</Text>
              <Text style={styles.muted}>
                {formatCents(amounts.workHtCents - amendmentsWorkHtCents(amounts))}
              </Text>
            </View>
            <View style={styles.total}>
              <Text style={styles.muted}>{t.workAmendments}</Text>
              <Text style={styles.muted}>{formatSignedCents(amendmentsWorkHtCents(amounts))}</Text>
            </View>
          </>
        ) : (
          <Text style={styles.small}>
            {t.work(formatCents(amounts.workHtCents), amounts.workPercent)}
          </Text>
        )}
        {setup.depositsTtcCents + amendmentDeposits > 0 ? (
          <Text style={styles.small}>
            {t.deposits(formatCents(setup.depositsTtcCents + amendmentDeposits))}
          </Text>
        ) : null}
        <View style={styles.total}>
          <Text style={styles.muted}>{t.totalHt}</Text>
          <Text style={styles.muted}>{formatCents(amounts.totalHtCents)}</Text>
        </View>
        {amounts.vat.map((v) => (
          <View key={v.rateBp} style={styles.total}>
            <Text style={styles.muted}>{t.vat(rate(v.rateBp))}</Text>
            <Text style={styles.muted}>{formatCents(v.tvaCents)}</Text>
          </View>
        ))}
        <View style={styles.total}>
          <Text style={styles.strong}>{t.totalTtc}</Text>
          <Text style={styles.strong}>{formatCents(amounts.totalTtcCents)}</Text>
        </View>
        {retention?.mode === "retenue" && amounts.totalTtcCents > 0 ? (
          <>
            <View style={styles.total}>
              <Text style={styles.muted}>{t.retention(retention.percent)}</Text>
              <Text style={styles.muted}>
                {retention.cents > 0 ? formatSignedCents(-retention.cents) : formatCents(0)}
              </Text>
            </View>
            <View style={styles.total}>
              <Text style={styles.strong}>{t.netToPay}</Text>
              <Text style={styles.strong}>{formatCents(retention.netCents)}</Text>
            </View>
          </>
        ) : null}
        {retention?.mode === "caution" ? (
          <Text style={styles.small}>{t.retentionCaution}</Text>
        ) : null}
      </FicheCard>
      {amounts.complete ? <Notice tone="info">{t.complete}</Notice> : null}

      <FicheCard>
        <View style={styles.total}>
          <Text style={styles.label}>{t.dueOn}</Text>
          <CompactDatePicker
            label={t.dueOn}
            date={dueOn}
            minDate={dayIn(0)}
            maxDate={dayIn(365)}
            onDate={setDueOn}
          />
        </View>
      </FicheCard>
      <Text style={styles.muted}>{t.notice}</Text>
      {error ? <Notice tone="error">{error}</Notice> : null}
    </FicheScreen>
  );
}

/** Partie à faire avancer (devis ou avenant) : pastilles 25/50/75/100 %, champ, déjà facturé. */
function PartCard({
  title,
  htCents,
  before,
  value,
  onChange,
}: {
  title: string;
  htCents: number;
  /** Avancement de la situation précédente : jamais en dessous. */
  before: number;
  value: number;
  onChange: (next: number) => void;
}) {
  const set = (next: number) =>
    onChange(Math.min(SITUATION_MAX_PERCENT, Math.max(before, Math.round(next) || 0)));
  return (
    <FicheCard>
      <View style={styles.head}>
        <Text style={[styles.label, styles.flex]} numberOfLines={2}>
          {title}
        </Text>
        <Text style={styles.muted}>{formatCents(htCents)} HT</Text>
      </View>
      <View style={styles.chips}>
        {STEPS.filter((step) => step >= before).map((step) => (
          <Chip
            key={step}
            label={`${step} %`}
            selected={value === step}
            onPress={() => set(step)}
          />
        ))}
      </View>
      <TextField
        label={`${t.percent} · ${title}`}
        keyboardType="number-pad"
        value={String(value)}
        maxLength={3}
        onChangeText={(text) => set(Number(text.replace(/\D/g, "")))}
      />
      {before > 0 ? <Text style={styles.small}>{t.already(before)}</Text> : null}
    </FicheCard>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  amendment: { gap: spacing(3) },
  overline: {
    fontFamily: font.semibold,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors["muted-foreground"],
  },
  negative: { fontFamily: font.semibold, fontSize: 14, color: colors.danger },
  removed: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  head: { flexDirection: "row", alignItems: "baseline", gap: spacing(3) },
  label: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  small: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  muted: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  strong: { fontFamily: font.display, fontSize: 18, color: colors.foreground },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  total: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing(3),
  },
});
