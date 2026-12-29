import {
  secretaryLineState,
  secretaryVoice,
  secretaryWords,
  type SecretaryLine,
} from "@menao/core";
import { Redirect, router } from "expo-router";
import { Check, Phone, Play } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { ExampleNote } from "@/components/examples";
import { FicheButton, FicheCard, FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { SecretarySettingsLines, useSecretaryAutosave } from "@/components/pro/secretary-settings";
import { SecretaryTestCall } from "@/components/pro/secretary-test-call";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { useAssistant } from "@/lib/assistant";
import { useExamplesActive } from "@/lib/examples";
import { formatDayMonth, formatPhone } from "@/lib/format";
import { loadSecretary, saveSecretarySettings, type Secretary } from "@/lib/secretary";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, Tappable } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proSecretary;
const tl = t.line;
const { colors, font, spacing } = theme;

type Included = Extract<Secretary, { included: true }>;

/**
 * Réglages de la secrétaire (F-455, ADR 0616), sur leur propre écran, comme sur le site : la ligne
 * branchée, l'essai, puis cinq lignes à ouvrir. Tout s'enregistre aussitôt. Patron et chef
 * d'équipe ; aucun achat (règle 10).
 */
function SecretarySettingsScreen() {
  const [secretary, reload] = useFocusData(loadSecretary);
  const title = fr.proSecretaryCalls.settingsLabel(useAssistant().name);
  if (secretary === undefined) return <FicheSkeleton title={title} />;
  // Hors formule : la page Secrétaire, où la personne se choisit quand même.
  if (secretary && !secretary.included) return <Redirect href="/pro-secretaire" />;
  if (secretary === null) {
    return (
      <FicheScreen title={title} onRefresh={reload}>
        <Notice tone="error">{fr.errors.generic}</Notice>
      </FicheScreen>
    );
  }
  return <Settings secretary={secretary} reload={reload} />;
}

function Settings({ secretary, reload }: { secretary: Included; reload: () => Promise<void> }) {
  const examples = useExamplesActive();
  const auto = useSecretaryAutosave(secretary.settings, (values) =>
    saveSecretarySettings(values, secretary.company),
  );
  const words = secretaryWords(auto.values.voice);
  const { name } = secretaryVoice(auto.values.voice);
  return (
    <FicheScreen
      title={fr.proSecretaryCalls.settingsLabel(name)}
      keyboard
      onRefresh={reload}
      footer={
        auto.error ? (
          <View style={styles.failed}>
            <Notice tone="error">{`${t.settings.quick.notSaved}. ${auto.error}`}</Notice>
            <FicheButton
              label={t.settings.quick.retry}
              tall
              loading={auto.saving}
              onPress={auto.retry}
            />
          </View>
        ) : undefined
      }
    >
      <LineCard line={secretary.line} Il={words.Il} />
      <TestCard secretary={secretary} name={name} la={words.le} />
      {examples ? <ExampleNote /> : <Text style={styles.lead}>{t.settings.quick.lead}</Text>}
      <SecretarySettingsLines
        secretary={secretary}
        values={auto.values}
        change={auto.change}
        commit={auto.commit}
        onNoticeSaved={reload}
        locked={examples}
      />
    </FicheScreen>
  );
}

/** « Entendre Manon » : l'appeler comme le ferait un client. */
function TestCard({ secretary, name, la }: { secretary: Included; name: string; la: string }) {
  const [calling, setCalling] = useState(false);
  const examples = useExamplesActive();
  const exhausted = secretary.gauge.level === "epuise";
  if (calling) {
    return (
      <FicheCard padding={4}>
        <SecretaryTestCall onClose={() => setCalling(false)} />
      </FicheCard>
    );
  }
  return (
    <View style={styles.test}>
      <View style={styles.testTexts}>
        <Text style={styles.testTitle}>{t.test.title(name)}</Text>
        <Text style={styles.soft}>{exhausted ? t.test.noMinutes : t.test.hint(la)}</Text>
      </View>
      <View>
        <FicheButton
          label={t.test.start}
          icon={Play}
          variant="secondary"
          disabled={exhausted || examples}
          onPress={() => setCalling(true)}
        />
      </View>
    </View>
  );
}

/**
 * Carte bleu nuit « Votre ligne » (F-275, ADR 0471) : la ligne renvoyée, son état, le mode, puis
 * les liens vers « Brancher ma ligne ».
 */
function LineCard({ line, Il }: { line: SecretaryLine | null; Il: string }) {
  const examples = useExamplesActive();
  const state = line ? secretaryLineState(line) : "non_branchee";
  const open = (params: Record<string, string> = {}) =>
    router.push({ pathname: "/pro-secretaire-brancher", params });
  return (
    <View style={styles.lineCard}>
      <Text role="heading" style={styles.lineTitle}>
        {tl.cardTitle}
      </Text>
      {line?.line && state !== "non_branchee" ? (
        <>
          <Text style={styles.lineNumber}>{formatPhone(line.line)}</Text>
          <View style={styles.lineRow}>
            {state === "verifiee" && line.verifiedAt ? (
              <Check size={16} strokeWidth={3} color="#22c55e" />
            ) : (
              <View style={styles.lineWaitingDot} />
            )}
            <Text style={styles.lineSoft}>
              {state === "verifiee" && line.verifiedAt
                ? tl.verifiedOn(formatDayMonth(line.verifiedAt))
                : tl.waiting}
            </Text>
          </View>
          {line.mode ? <Text style={styles.lineSoft}>{tl.modeText(line.mode, Il)}</Text> : null}
          {examples ? null : (
            <View style={styles.lineLinks}>
              {state === "attente" ? (
                <Tappable onPress={() => open({ verifier: "1" })} role="link">
                  <Text style={styles.lineLink}>{tl.verify}</Text>
                </Tappable>
              ) : null}
              <Tappable onPress={() => open()} role="link">
                <Text style={styles.lineLink}>{tl.change}</Text>
              </Tappable>
              <Tappable onPress={() => open({ debrancher: "1" })} role="link">
                <Text style={styles.lineLink}>{tl.disconnect}</Text>
              </Tappable>
            </View>
          )}
        </>
      ) : (
        <>
          <Text style={styles.lineNumber}>{tl.notConnected}</Text>
          <Text style={styles.lineSoft}>{tl.offText(Il)}</Text>
          {line?.target && !examples ? (
            // Posé sur le bleu nuit : bouton blanc.
            <Tappable role="button" onPress={() => open()} style={styles.lineButton}>
              <Phone size={17} color={colors.ink} />
              <Text style={styles.lineButtonText}>{tl.connect}</Text>
            </Tappable>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  lead: { paddingHorizontal: 2, fontFamily: font.regular, fontSize: 14, color: colors.label },
  failed: { gap: spacing(2.5) },
  soft: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  test: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    padding: spacing(4),
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: theme.cardShadow,
  },
  testTexts: { flex: 1, minWidth: 0, gap: 2 },
  testTitle: { fontFamily: font.semibold, fontSize: 16, color: colors.foreground },
  lineCard: { gap: spacing(3), padding: 20, borderRadius: 20, backgroundColor: colors.ink },
  lineTitle: { fontFamily: font.display, fontSize: 18, color: colors["primary-foreground"] },
  lineNumber: {
    fontFamily: font.bold,
    fontSize: 22,
    letterSpacing: 0.3,
    color: colors["primary-foreground"],
  },
  lineRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  lineWaitingDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors["warning-soft"] },
  lineSoft: {
    flexShrink: 1,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 21,
    color: colors["primary-soft"],
  },
  lineLinks: { flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 8 },
  lineLink: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-foreground"] },
  lineButton: {
    alignSelf: "flex-start",
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: spacing(4.5),
    borderRadius: theme.radius.pill,
    backgroundColor: colors.surface,
  },
  lineButtonText: { fontFamily: font.semibold, fontSize: 15, color: colors.ink },
});

// Patron et chef d'équipe (ADR 0241), comme sur le site.
export default withTeamPermission("secretary", SecretarySettingsScreen);
