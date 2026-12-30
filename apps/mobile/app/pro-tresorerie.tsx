import {
  CASH_COSTS_MAX,
  CASH_LABEL_MAX,
  CASH_RHYTHMS,
  CASH_SUGGESTED,
  type CashDraft,
  cashDrafts,
  type CashFacts,
  newCashDraft,
  parisToday,
  readCashDrafts,
} from "@menao/core";
import { router } from "expo-router";
import { Plus, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  CardHeading,
  FicheButton,
  FicheCard,
  FicheScreen,
  FicheSkeleton,
} from "@/components/pro/fiche-kit";
import { DateField, FieldPair, SelectField, ToolField } from "@/components/pro/tools-kit";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { loadCash, saveCash } from "@/lib/cash";
import { haptic } from "@/lib/haptics";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proCash.form;
const { colors, font, radius, spacing } = theme;

/** Solde du jour et charges (F-486, ADR 0647), comme le volet « Votre compte et vos charges » du site. */
function CashScreen() {
  const [facts, reload] = useFocusData(loadCash, undefined, "argent:tresorerie");
  if (facts === undefined) return <FicheSkeleton title={t.title} />;
  if (facts === null) {
    return (
      <FicheScreen title={t.title} onRefresh={reload}>
        <Notice tone="error">{t.loadError}</Notice>
      </FicheScreen>
    );
  }
  return <CashContent facts={facts} />;
}

function CashContent({ facts }: { facts: CashFacts }) {
  const today = parisToday();
  const [known, setKnown] = useState(() => ({ facts, ...cashDrafts(facts, today) }));
  const [balance, setBalance] = useState(known.balance);
  const [costs, setCosts] = useState(known.costs);
  // Des chiffres plus frais arrivent (Manon, un autre appareil) : ils prennent la place, sauf saisie.
  if (known.facts !== facts && balance === known.balance && costs === known.costs) {
    const fresh = { facts, ...cashDrafts(facts, today) };
    setKnown(fresh);
    setBalance(fresh.balance);
    setCosts(fresh.costs);
  }
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const change = (key: number, next: Partial<CashDraft>) =>
    setCosts((list) => list.map((c) => (c.key === key ? { ...c, ...next } : c)));
  const left = CASH_SUGGESTED.filter((s) => !costs.some((c) => c.label.trim() === s.label));

  async function save() {
    const read = readCashDrafts(balance, costs);
    if ("error" in read) {
      setError(t.errors[read.error] ?? t.failed);
      haptic.error();
      return;
    }
    setBusy(true);
    setError(null);
    const saved = await saveCash(read.balanceCents, read.costs);
    setBusy(false);
    if (!saved) {
      setError(t.failed);
      return;
    }
    haptic.success();
    toast.success(t.saved);
    router.back();
  }

  return (
    <FicheScreen
      title={t.title}
      footer={
        <View style={styles.footer}>
          {error ? <Notice tone="error">{error}</Notice> : null}
          <FicheButton
            label={busy ? t.saving : t.save}
            tall
            loading={busy}
            onPress={() => void save()}
          />
        </View>
      }
    >
      <FicheCard padding={4.5}>
        <ToolField
          label={t.balance}
          hint={t.balanceHint}
          placeholder={t.balancePlaceholder}
          keyboardType="numbers-and-punctuation"
          returnKeyType="done"
          value={balance}
          onChangeText={setBalance}
        />
      </FicheCard>
      <FicheCard padding={4.5}>
        <CardHeading title={t.costs} size={17} />
        <Text style={styles.hint}>{t.costsHint}</Text>
        {costs.map((c) => (
          <View key={c.key} style={styles.cost}>
            <View style={styles.costHead}>
              <ToolField
                label={t.label}
                labelHidden
                placeholder={t.label}
                maxLength={CASH_LABEL_MAX}
                value={c.label}
                onChangeText={(label) => change(c.key, { label })}
                style={styles.grow}
              />
              <Pressable
                role="button"
                aria-label={t.remove(c.label)}
                hitSlop={6}
                onPress={() => setCosts((list) => list.filter((x) => x.key !== c.key))}
                style={({ pressed }) => [styles.remove, pressed && styles.pressed]}
              >
                <X size={20} color={colors["muted-foreground"]} />
              </Pressable>
            </View>
            <FieldPair>
              <ToolField
                label={t.amount(c.label)}
                labelHidden
                placeholder={t.amountPlaceholder}
                keyboardType="decimal-pad"
                autoFocus={!c.amount}
                value={c.amount}
                onChangeText={(amount) => change(c.key, { amount })}
                style={styles.grow}
              />
              <SelectField
                label={t.rhythm(c.label)}
                labelHidden
                value={c.rhythm}
                options={CASH_RHYTHMS.map((value) => ({
                  value,
                  label: t.rhythms[value] ?? value,
                }))}
                onChange={(rhythm) => change(c.key, { rhythm })}
                style={styles.grow}
              />
            </FieldPair>
            <DateField
              label={t.next}
              date={c.on}
              minDate={c.on < today ? c.on : today}
              onDate={(on) => change(c.key, { on })}
            />
          </View>
        ))}
        {costs.length < CASH_COSTS_MAX ? (
          <View style={styles.chips}>
            {[...left, { label: "", rhythm: "mois" as const }].map((s) => (
              <Pressable
                key={s.label}
                role="button"
                onPress={() => {
                  haptic.select();
                  setCosts((list) => [...list, newCashDraft(list, today, s.label, s.rhythm)]);
                }}
                style={({ pressed }) => [styles.chip, pressed && styles.pressed]}
              >
                <Plus size={16} color={colors.foreground} />
                <Text style={styles.chipText}>{s.label || t.other}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </FicheCard>
    </FicheScreen>
  );
}

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("dossier", CashScreen);

const styles = StyleSheet.create({
  footer: { gap: spacing(3) },
  hint: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  cost: {
    gap: spacing(2.5),
    padding: spacing(3),
    borderRadius: 16,
    backgroundColor: colors.background,
  },
  costHead: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  grow: { flex: 1 },
  remove: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  pressed: { opacity: 0.6 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  chip: {
    minHeight: theme.touchTarget,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1.5),
    paddingHorizontal: spacing(3.5),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  chipText: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
});
