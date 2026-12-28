import {
  SECRETARY_CHECK,
  forwardingCodes,
  forwardingSteps,
  lineCheckOutcome,
  phoneToE164,
  secretaryVoice,
  secretaryWords,
  type ForwardMode,
  type SecretaryLine,
} from "@menao/core";
import * as Linking from "expo-linking";
import { router, useLocalSearchParams } from "expo-router";
import { Check, Copy, Phone } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, Share, StyleSheet, Text, View } from "react-native";
import { FicheButton, FicheScreen, FicheSkeleton } from "@/components/pro/fiche-kit";
import { ToolField } from "@/components/pro/tools-kit";
import { VoiceAvatar } from "@/components/pro/voice-avatar";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { haptic } from "@/lib/haptics";
import {
  disconnectSecretaryLine,
  loadSecretary,
  loadSecretaryLine,
  setupSecretaryLine,
  startSecretaryLineCheck,
} from "@/lib/secretary";
import { supabase } from "@/lib/supabase";
import { useFocusData } from "@/lib/use-focus-data";
import { Notice, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proSecretary;
const tl = t.line;
const { colors, font, spacing } = theme;

type Step = 1 | 2 | 3 | "fini" | "debrancher";
type Check_ = { phase: "idle" } | { phase: "running" } | { phase: "failed"; message: string };

/** « 0612345678 » ou « +33612345678 » → « 06 12 34 56 78 ». */
function spaced(value: string): string {
  const digits = value.replace(/^\+33/, "0").replace(/\D/g, "");
  return digits.length === 10 ? digits.replace(/(\d{2})(?=\d)/g, "$1 ") : value;
}

type Loaded =
  | { included: false }
  | { included: true; line: SecretaryLine; voice: string; phone: string | null };

async function load(): Promise<Loaded | null> {
  const secretary = await loadSecretary();
  if (!secretary) return null;
  if (!secretary.included) return { included: false };
  const line = secretary.line ?? (await loadSecretaryLine());
  if (!line) return null;
  const { data: auth } = await supabase.auth.getUser();
  const { data: profile } = await supabase
    .from("profiles")
    .select("phone")
    .eq("user_id", auth.user?.id ?? "")
    .maybeSingle();
  return { included: true, line, voice: secretary.settings.voice, phone: profile?.phone ?? null };
}

/**
 * « Brancher ma ligne » dans l'application (F-275, ADR 0471), comme sur le site (maquette
 * « Brancher ») : quand décrocher, la ligne, puis le code ouvert dans le clavier du téléphone et la
 * vérification ; « Débrancher » avec le code d'annulation. Aucun achat ici (règle 10) : hors
 * formule, une simple explication.
 */
function ConnectScreen() {
  const [data] = useFocusData(load);
  const params = useLocalSearchParams<{ verifier?: string; debrancher?: string }>();
  if (data === undefined) return <FicheSkeleton />;
  if (data === null || !data.included) {
    return (
      <FicheScreen title={tl.connect}>
        <Notice tone={data === null ? "error" : "info"}>
          {data === null ? fr.errors.generic : t.notIncluded.note}
        </Notice>
      </FicheScreen>
    );
  }
  return (
    <Wizard
      line={data.line}
      voiceKey={data.voice}
      phone={data.phone}
      start={params.debrancher === "1" ? "debrancher" : params.verifier === "1" ? "verifier" : null}
    />
  );
}

function Wizard({
  line,
  voiceKey,
  phone,
  start,
}: {
  line: SecretaryLine;
  voiceKey: string;
  phone: string | null;
  start: "verifier" | "debrancher" | null;
}) {
  const voice = secretaryVoice(voiceKey);
  const words = secretaryWords(voice.key);
  const connected = Boolean(line.line && line.mode && line.target);
  const [step, setStep] = useState<Step>(
    start === "debrancher" && connected ? "debrancher" : start === "verifier" && connected ? 3 : 1,
  );
  const [mode, setMode] = useState<ForwardMode>(line.mode ?? "sans_reponse");
  const [number, setNumber] = useState(line.line ? spaced(line.line) : phone ? spaced(phone) : "");
  const [target, setTarget] = useState(line.target);
  const [saved, setSaved] = useState(line.line);
  // Renvoi en place à l'ouverture : il ne s'efface pas tout seul (F-424).
  const [before] = useState(
    line.line && line.mode && line.target
      ? { line: line.line, mode: line.mode, target: line.target }
      : null,
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [check, setCheck] = useState<Check_>({ phase: "idle" });
  const timer = useRef<ReturnType<typeof setInterval> | undefined>(undefined);

  useEffect(() => () => clearInterval(timer.current), []);

  const codes = target ? forwardingCodes(target, mode) : null;
  const steps = target && saved ? forwardingSteps(before, { line: saved, mode }, target) : null;
  const offCodes = saved && target ? forwardingCodes(target, mode) : null;
  const stepNumber = typeof step === "number" ? step : 3;

  async function saveLine() {
    setError(null);
    if (!phoneToE164(number)) return setError(tl.lineInvalid);
    setBusy(true);
    const result = await setupSecretaryLine(number, mode);
    setBusy(false);
    if ("error" in result) return setError(result.error);
    haptic.select();
    setTarget(result.target);
    setSaved(phoneToE164(number));
    setCheck({ phase: "idle" });
    setStep(3);
  }

  async function runCheck() {
    setCheck({ phase: "running" });
    const started = await startSecretaryLineCheck();
    if ("error" in started) return setCheck({ phase: "failed", message: started.error });
    const startedAt = new Date(started.startedAt);
    const localStart = Date.now();
    clearInterval(timer.current);
    timer.current = setInterval(async () => {
      const current = await loadSecretaryLine();
      const now = new Date(startedAt.getTime() + (Date.now() - localStart));
      const outcome = current ? lineCheckOutcome(current, startedAt, now) : "attente";
      if (outcome === "branchee") {
        clearInterval(timer.current);
        haptic.select();
        setCheck({ phase: "idle" });
        setStep("fini");
      } else if (outcome === "echec" || Date.now() - localStart >= SECRETARY_CHECK.timeoutMs) {
        clearInterval(timer.current);
        setCheck({ phase: "failed", message: tl.checkFailed });
      }
    }, SECRETARY_CHECK.pollMs);
  }

  async function disconnect() {
    setBusy(true);
    const ok = await disconnectSecretaryLine();
    setBusy(false);
    if (!ok) return toast.info(fr.errors.generic);
    router.back();
  }

  return (
    <FicheScreen
      // Chaque étape s'ouvre en haut de l'écran.
      key={step}
      title={step === "debrancher" ? tl.offTitle : tl.connect}
      keyboard={step === 2}
      right={
        step !== "debrancher" ? <Text style={styles.stepText}>{tl.step(stepNumber)}</Text> : null
      }
    >
      {step !== "debrancher" ? (
        <View style={styles.bars}>
          {[1, 2, 3].map((n) => (
            <View key={n} style={[styles.bar, stepNumber >= n && styles.barOn]} />
          ))}
        </View>
      ) : null}

      {step === 1 ? (
        <View style={styles.block}>
          <View style={styles.voice}>
            <VoiceAvatar voice={voice} size={88} />
          </View>
          <Text role="heading" aria-level={2} style={[styles.title, styles.center]}>
            {tl.modeTitle(voice.name, words.il)}
          </Text>
          <Text style={[styles.lead, styles.center]}>{tl.modeLead}</Text>
          <View role="radiogroup" style={styles.block}>
            <ModeCard
              selected={mode === "sans_reponse"}
              onPress={() => setMode("sans_reponse")}
              title={tl.missTitle}
              badge={tl.recommended}
              text={tl.missText(voice.name)}
            />
            <ModeCard
              selected={mode === "toujours"}
              onPress={() => setMode("toujours")}
              title={tl.allTitle}
              text={tl.allText(voice.name)}
            />
          </View>
          <FicheButton label={tl.next} tall onPress={() => setStep(2)} />
        </View>
      ) : null}

      {step === 2 ? (
        <View style={styles.block}>
          <Text role="heading" aria-level={2} style={styles.title}>
            {tl.lineTitle}
          </Text>
          <Text style={styles.lead}>{tl.lineLead}</Text>
          <ToolField
            label={tl.lineLabel}
            value={number}
            onChangeText={setNumber}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            hint={tl.lineHint}
            error={error ?? undefined}
          />
          <FicheButton label={tl.next} tall loading={busy} onPress={() => void saveLine()} />
        </View>
      ) : null}

      {step === 3 && codes ? (
        <View style={styles.block}>
          <Text role="heading" aria-level={2} style={styles.title}>
            {tl.codeTitle}
          </Text>
          <Text style={styles.lead}>{IPHONE ? tl.codeLeadIphone : tl.codeLead}</Text>
          {steps?.cancel && before ? (
            <>
              <View style={styles.cancelCard}>
                <Text style={styles.helpTitle}>{tl.cancelTitle}</Text>
                <Text style={styles.soft}>
                  {steps.sameLine
                    ? tl.cancelText(before.mode)
                    : tl.cancelOtherLine(spaced(before.line).replaceAll(" ", "\u00a0"))}
                </Text>
                <DialCode
                  code={steps.cancel}
                  href={
                    // L'ancienne ligne est un autre téléphone : le code s'y tape, pas ici.
                    steps.sameLine
                      ? (forwardingCodes(before.target, before.mode)?.deactivationHref ?? null)
                      : null
                  }
                  label={tl.offCall}
                />
              </View>
              <Text role="heading" aria-level={3} style={styles.helpTitle}>
                {tl.thenTitle}
              </Text>
            </>
          ) : null}
          <DialCode
            code={codes.activation}
            href={codes.activationHref}
            label={tl.activate}
            operators
          />
          {IPHONE ? <IphoneSteps /> : null}
          <View style={styles.helpCard}>
            <Text style={styles.helpTitle}>{tl.helpTitle}</Text>
            <Text style={styles.soft}>{tl.helpText}</Text>
            <Pressable role="link" onPress={() => router.push("/contact")}>
              <Text style={styles.link}>{tl.helpLink}</Text>
            </Pressable>
          </View>
          <View style={styles.checkCard} aria-live="polite">
            <Text style={styles.helpTitle}>{tl.checkTitle}</Text>
            <Text style={styles.soft}>{tl.checkLead(mode)}</Text>
            {check.phase === "failed" ? <Notice tone="error">{check.message}</Notice> : null}
            <FicheButton
              label={check.phase === "running" ? tl.checking : tl.checkNow}
              variant="secondary"
              loading={check.phase === "running"}
              onPress={() => void runCheck()}
            />
            <FicheButton label={tl.later} variant="secondary" onPress={() => router.back()} />
          </View>
        </View>
      ) : null}

      {step === "fini" ? (
        <View style={[styles.block, styles.centerBlock]}>
          <View style={styles.doneIcon}>
            <Check size={44} strokeWidth={2.6} color={colors.success} />
          </View>
          <Text role="heading" aria-level={2} style={[styles.title, styles.center]}>
            {tl.doneTitle}
          </Text>
          <Text style={[styles.lead, styles.center]}>{tl.doneText(voice.name)}</Text>
          <View style={styles.summary}>
            <View style={styles.summaryRow}>
              <Text style={styles.soft}>{tl.doneLine}</Text>
              <Text style={styles.strong}>{saved ? spaced(saved) : ""}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.soft}>{tl.doneWhen(voice.name)}</Text>
              <Text style={styles.strong}>{tl.doneModeShort(mode)}</Text>
            </View>
            <View style={styles.summaryRow}>
              <Text style={styles.soft}>{tl.doneOff}</Text>
              <Pressable role="button" onPress={() => setStep("debrancher")}>
                <Text style={styles.strong}>{tl.doneOffValue}</Text>
              </Pressable>
            </View>
          </View>
          <FicheButton
            label={tl.customize(voice.name)}
            tall
            onPress={() => router.dismissTo("/pro-secretaire-reglages")}
          />
          <FicheButton label={tl.restart} variant="secondary" onPress={() => setStep(1)} />
        </View>
      ) : null}

      {step === "debrancher" ? (
        <View style={styles.block}>
          <Text style={styles.lead}>{tl.offLead}</Text>
          {offCodes ? (
            <>
              <DialCode
                code={offCodes.deactivation}
                href={offCodes.deactivationHref}
                label={tl.offCall}
              />
              {IPHONE ? <IphoneSteps /> : null}
            </>
          ) : null}
          <Text style={styles.soft}>{tl.pausedHint(words.il)}</Text>
          <FicheButton
            label={tl.offConfirm}
            variant="secondary"
            loading={busy}
            onPress={() => void disconnect()}
          />
          <FicheButton label={tl.offCancel} variant="secondary" onPress={() => router.back()} />
        </View>
      ) : null}
    </FicheScreen>
  );
}

const IPHONE = Platform.OS === "ios";

/**
 * Code à composer. Android ouvre le clavier avec le code déjà tapé ; iOS ignore tout lien d'appel
 * qui contient « * » ou « # » : le code s'y copie (feuille de partage du téléphone). Sans lien, le
 * code se tape depuis un autre téléphone.
 */
function DialCode({
  code,
  href,
  label,
  operators = false,
}: {
  code: string;
  href: string | null;
  label: string;
  operators?: boolean;
}) {
  return (
    <>
      <View style={styles.codeCard}>
        <Text style={styles.codeLabel}>{tl.codeLabel}</Text>
        <Text style={styles.code} selectable>
          {code}
        </Text>
        {operators ? <Text style={styles.codeLabel}>{tl.codeOperators}</Text> : null}
      </View>
      {href === null ? null : IPHONE ? (
        <FicheButton
          label={tl.copyCode}
          icon={Copy}
          tall
          onPress={() => {
            Share.share({ message: code }).catch(() => undefined);
          }}
        />
      ) : (
        <FicheButton label={label} icon={Phone} tall onPress={() => void Linking.openURL(href)} />
      )}
    </>
  );
}

function IphoneSteps() {
  return (
    <View style={styles.helpCard}>
      {tl.iphoneSteps.map((step, index) => (
        <View key={step} style={styles.phoneStep}>
          <Text style={styles.phoneStepNumber}>{index + 1}</Text>
          <Text style={styles.phoneStepText}>{step}</Text>
        </View>
      ))}
    </View>
  );
}

function ModeCard({
  selected,
  onPress,
  title,
  badge,
  text,
}: {
  selected: boolean;
  onPress: () => void;
  title: string;
  badge?: string;
  text: string;
}) {
  return (
    <Pressable
      role="radio"
      aria-checked={selected}
      onPress={() => {
        haptic.select();
        onPress();
      }}
      style={[styles.mode, selected && styles.modeOn]}
    >
      <View style={styles.modeHead}>
        <Text style={styles.modeTitle}>{title}</Text>
        {badge ? <Text style={styles.badge}>{badge}</Text> : null}
      </View>
      <Text style={styles.soft}>{text}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stepText: { fontFamily: font.semibold, fontSize: 13, color: colors["muted-foreground"] },
  bars: { flexDirection: "row", gap: 6 },
  bar: { flex: 1, height: 5, borderRadius: 9999, backgroundColor: colors["border-strong"] },
  barOn: { backgroundColor: colors.primary },
  block: { gap: spacing(4) },
  centerBlock: { alignItems: "stretch" },
  center: { textAlign: "center" },
  voice: { alignItems: "center" },
  title: {
    fontFamily: font.display,
    fontSize: 28,
    lineHeight: 31,
    letterSpacing: -0.6,
    color: colors.foreground,
  },
  lead: {
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors["muted-foreground"],
  },
  soft: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
    flexShrink: 1,
  },
  strong: { fontFamily: font.bold, fontSize: 14, color: colors.foreground },
  mode: {
    gap: 4,
    padding: 16,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  modeOn: { borderColor: colors.primary },
  modeHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  modeTitle: { fontFamily: font.bold, fontSize: 16, color: colors.foreground },
  badge: {
    fontFamily: font.bold,
    fontSize: 11,
    color: colors["primary-strong"],
    backgroundColor: colors["primary-soft"],
    borderRadius: 9999,
    paddingHorizontal: 8,
    paddingVertical: 3,
    overflow: "hidden",
  },
  codeCard: {
    alignItems: "center",
    gap: 10,
    padding: 22,
    borderRadius: 24,
    backgroundColor: colors.ink,
  },
  codeLabel: { fontFamily: font.semibold, fontSize: 13, color: colors["primary-soft"] },
  code: {
    fontFamily: font.bold,
    fontSize: 22,
    letterSpacing: 0.4,
    color: colors["primary-foreground"],
    textAlign: "center",
  },
  cancelCard: {
    gap: 10,
    padding: 16,
    borderRadius: 20,
    backgroundColor: colors["warning-soft"],
  },
  phoneStep: { flexDirection: "row", gap: 10 },
  phoneStepNumber: {
    width: 24,
    height: 24,
    lineHeight: 24,
    borderRadius: 12,
    overflow: "hidden",
    textAlign: "center",
    fontFamily: font.bold,
    fontSize: 12,
    color: colors["primary-strong"],
    backgroundColor: colors["primary-soft"],
  },
  phoneStepText: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 21,
    color: colors.foreground,
  },
  helpCard: { gap: 10, padding: 16, borderRadius: 20, backgroundColor: colors.surface },
  checkCard: {
    gap: 10,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  helpTitle: { fontFamily: font.bold, fontSize: 14, color: colors.foreground },
  link: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  doneIcon: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 12,
    backgroundColor: colors["success-soft"],
  },
  summary: { gap: 12, padding: 16, borderRadius: 20, backgroundColor: colors.surface },
  summaryRow: { flexDirection: "row", justifyContent: "space-between", gap: 12 },
});

// Patron et chef d'équipe (ADR 0241), comme la rubrique Secrétaire.
export default withTeamPermission("secretary", ConnectScreen);
