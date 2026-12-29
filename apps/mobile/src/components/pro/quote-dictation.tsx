import {
  DICTATION_LANGUAGES,
  type DictationLanguage,
  MAX_DICTATION_SECONDS,
  type VoiceExistingLine,
  type VoiceLine,
  type VoicePriceSource,
  formatQuantity,
} from "@menao/core";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Globe,
  Mic,
  Pause,
  Save,
  Trash2,
} from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, { useAnimatedStyle, withTiming } from "react-native-reanimated";
import { AiProgress } from "@/components/ai-progress";
import { fr } from "@/i18n/fr";
import { allowAi } from "@/lib/ai-consent";
import { haptic } from "@/lib/haptics";
import { linesFromDictation, loadDictationLanguage, saveDictationLanguage } from "@/lib/pro-quotes";
import { useDictation } from "@/lib/use-dictation";
import { Button, Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proQuote.dictation;
const tl = t.language;
const tr = t.review;
/** D'où vient un prix qui n'a pas été dicté. */
const PRICE_SOURCES: Record<VoicePriceSource, string> = {
  bibliotheque: tr.libraryPrice,
  devis: tr.quotePrice,
  menao: tr.menaoPrice,
};
const { colors, font, radius, spacing } = theme;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);
const unitsShort = fr.proQuote.unitsShort as Record<string, string>;

/** Réponse de quote-from-voice, à vérifier avant d'appliquer (F-292). */
type Proposal = {
  lines: VoiceLine[];
  removes: number[];
  language: string | null;
  translation: string | null;
  transcript: string;
};

/**
 * Dictée intelligente (F-19), maquette « Dictez votre devis » et comme sur le site : enregistrement
 * par prises (2 minutes au total), chaque prise transcrite et ajoutée au texte (modifiable),
 * « Sauvegarder cet enregistrement » pour générer plus tard, puis lignes proposées par
 * quote-from-voice, à vérifier dans l'éditeur. Les lignes déjà au devis partent avec la dictée :
 * « Passer à 11,4 m² » modifie la ligne au lieu d'en ajouter une (F-265). Dictée multilingue
 * (F-292, maquette du lot 112) : langue réglée ou automatique, changements cochés à vérifier
 * avant d'appliquer, phrase d'origine et traduction. Mode avenant (F-295) : lignes du devis signé
 * envoyées, texte gardé avec le brouillon de l'avenant (pas de sauvegarde à part). F-377 : le micro
 * au centre, et « Générer les lignes » arrête la prise, la transcrit et propose les lignes d'un
 * seul geste. Le texte appartient à l'écran : la feuille se ferme, même en pleine prise, sans rien
 * perdre.
 */
export function QuoteDictation({
  chantierId,
  defaultVatBp,
  existing,
  transcript,
  onTranscript,
  onSave,
  onLines,
  mode = "devis",
}: {
  chantierId: string;
  defaultVatBp: number;
  /** Lignes du devis, dans l'ordre : `replaces` des lignes reçues y renvoie. */
  existing: readonly VoiceExistingLine[];
  /** Lignes cochées, lignes du devis à retirer (index à partir de 0), texte et langue dictés. */
  onLines: (
    lines: VoiceLine[],
    removes: number[],
    said: { transcript: string; language: string | null },
  ) => void;
  mode?: "devis" | "avenant";
  /** Texte dicté ou tapé, tenu par l'écran. */
  transcript: string;
  onTranscript: (text: string) => void;
  /** « Sauvegarder cet enregistrement » (devis) : rend le message d'erreur, ou null. */
  onSave?: (text: string) => Promise<string | null>;
}) {
  const amendment = mode === "avenant";
  /** Texte à jour pour la prise qui se termine (la transcription arrive plus tard). */
  const said = useRef(transcript);
  useEffect(() => {
    said.current = transcript;
  }, [transcript]);
  function write(text: string) {
    said.current = text;
    onTranscript(text);
  }
  /** « Générer » touché pendant la prise : les lignes suivent la transcription. */
  const chained = useRef(false);
  const [choosing, setChoosing] = useState(false);
  const [language, setLanguage] = useState<DictationLanguage | null>(null);
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  const [saving, setSaving] = useState(false);
  // Durée des prises déjà transcrites : la limite de 2 minutes vaut pour l'ensemble.
  const [before, setBefore] = useState(0);
  const taken = useRef(0);
  const dictation = useDictation({
    maxSeconds: MAX_DICTATION_SECONDS - before,
    extra: { context: "devis", language: language ?? "auto" },
    onText: (text) => {
      const next = [said.current.trim(), text].filter(Boolean).join(" ").slice(0, 5000);
      write(next);
      addTaken();
      if (chained.current) void generate(next);
      chained.current = false;
    },
    onError: (failure) => {
      // Prise terminée sans texte (silence, échec) : sa durée compte. La limite atteinte est suivie
      // de la transcription, comptée à ce moment-là.
      if (failure && failure !== "limit" && failure !== "denied") addTaken();
      if (failure && failure !== "limit") chained.current = false;
      setError(failure ? t.errors[failure] : null);
    },
  });
  const elapsed = Math.min(MAX_DICTATION_SECONDS, before + dictation.seconds);

  function addTaken() {
    taken.current = Math.min(MAX_DICTATION_SECONDS, taken.current + dictation.seconds);
    setBefore(taken.current);
  }

  // Feuille fermée en pleine prise : elle s'arrête, et ce qui a été dit rejoint le texte.
  const open = useRef({ listening: false, stop: dictation.stop });
  useEffect(() => {
    open.current = { listening: dictation.state === "listening", stop: dictation.stop };
  });
  useEffect(
    () => () => {
      chained.current = false;
      if (open.current.listening) void open.current.stop();
    },
    [],
  );

  useEffect(() => {
    let active = true;
    loadDictationLanguage().then((saved) => {
      if (active) setLanguage(saved);
    });
    return () => {
      active = false;
    };
  }, []);

  async function chooseLanguage(next: DictationLanguage | null) {
    const previous = language;
    setLanguage(next);
    if (!(await saveDictationLanguage(next))) {
      setLanguage(previous);
      setError(tl.saveFailed);
    }
  }

  function discard() {
    dictation.discard();
    chained.current = false;
    write("");
    taken.current = 0;
    setBefore(0);
    setError(null);
    setInfo(null);
  }

  async function save() {
    if (!onSave) return;
    setError(null);
    setInfo(null);
    setSaving(true);
    const failed = await onSave(transcript);
    setSaving(false);
    if (failed) setError(failed);
    else setInfo(t.saved);
  }

  async function generate(text: string) {
    setError(null);
    setInfo(null);
    if (!(await allowAi())) return setError(fr.aiConsent.needed);
    setGenerating(true);
    const result = await linesFromDictation(chantierId, text, defaultVatBp, existing, mode);
    setGenerating(false);
    if ("error" in result) {
      haptic.error();
      return setError(result.error);
    }
    haptic.success();
    setSkipped(new Set());
    setProposal({ ...result, transcript: text });
  }

  /** Pendant la prise : elle s'arrête, se transcrit, puis les lignes arrivent. */
  function finish() {
    if (!listening) return void generate(transcript);
    chained.current = true;
    void dictation.stop();
  }

  const listening = dictation.state === "listening";
  const transcribing = dictation.state === "transcribing";
  const busy = dictation.state !== "idle" || generating;
  const hasText = transcript.trim().length > 0;

  if (proposal) {
    const chosen = proposal.lines.filter((_, i) => !skipped.has(`l${i}`));
    const removing = proposal.removes.filter((i) => !skipped.has(`r${i}`));
    const count = chosen.length + removing.length;
    const toggle = (key: string) =>
      setSkipped((current) => {
        const next = new Set(current);
        if (next.has(key)) next.delete(key);
        else next.add(key);
        return next;
      });
    const spoken = proposal.language ? (tl.detected[proposal.language] ?? null) : null;
    return (
      <>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.panel}
          showsVerticalScrollIndicator={false}
        >
          {proposal.translation ? (
            <View style={styles.said}>
              <Text style={styles.overline}>{tr.said(spoken)}</Text>
              <Text style={styles.original}>« {proposal.transcript.trim()} »</Text>
              <Text style={styles.overline}>{tr.understood}</Text>
              <Text style={styles.translation}>{proposal.translation}</Text>
            </View>
          ) : null}
          <Text style={styles.reviewTitle}>
            {tr.title(proposal.lines.length + proposal.removes.length)}
          </Text>
          <View style={styles.card}>
            {proposal.lines.map((line, i) => {
              const key = `l${i}`;
              // Sans prix dicté ni repris : « Prix à compléter », pas « 0,00 € ».
              const priced = !line.keepPrice && line.unitPriceHtCents > 0;
              const price = line.priceSource
                ? PRICE_SOURCES[line.priceSource]
                : line.keepPrice
                  ? tr.keepPrice
                  : line.unitPriceHtCents === 0
                    ? tr.toPrice
                    : null;
              return (
                <ReviewRow
                  key={key}
                  first={i === 0}
                  checked={!skipped.has(key)}
                  onToggle={() => toggle(key)}
                  designation={line.designation}
                  tag={line.replaces === undefined ? tr.added : tr.updated}
                  tone={line.replaces === undefined ? "added" : "updated"}
                  detail={`${formatQuantity(line.quantityMilli)} ${unitsShort[line.unit] ?? line.unit}${
                    priced ? ` × ${money(line.unitPriceHtCents)}` : ""
                  }`}
                  price={price}
                  from={line.priceFrom ? tr.menaoWork(line.priceFrom) : null}
                  priceTone={
                    line.priceSource
                      ? "taken"
                      : line.unitPriceHtCents === 0 && !line.keepPrice
                        ? "missing"
                        : "plain"
                  }
                  amount={
                    priced
                      ? money(Math.round((line.quantityMilli * line.unitPriceHtCents) / 1000))
                      : null
                  }
                />
              );
            })}
            {proposal.removes.map((index, i) => {
              const key = `r${index}`;
              const line = existing[index];
              if (!line) return null;
              return (
                <ReviewRow
                  key={key}
                  first={proposal.lines.length === 0 && i === 0}
                  checked={!skipped.has(key)}
                  onToggle={() => toggle(key)}
                  designation={line.designation}
                  tag={tr.removed}
                  tone="removed"
                  detail={`${formatQuantity(line.quantityMilli)} ${unitsShort[line.unit] ?? line.unit}`}
                  price={null}
                  priceTone="plain"
                  amount={null}
                />
              );
            })}
          </View>
        </ScrollView>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <View style={styles.reviewActions}>
          <Button
            label={tr.redo}
            variant="secondary"
            onPress={() => {
              setError(null);
              setProposal(null);
            }}
          />
          <View style={styles.grow}>
            <Button
              label={tr.apply(count)}
              onPress={() =>
                count
                  ? onLines(chosen, removing, {
                      transcript: proposal.transcript,
                      language: proposal.language,
                    })
                  : setError(tr.none)
              }
            />
          </View>
        </View>
      </>
    );
  }

  const used = elapsed > 0 || hasText || listening;
  return (
    <>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.panel}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.example}>
          {amendment ? fr.proAmendment.dictationExample : t.example}
        </Text>
        <TextInput
          aria-label={t.transcriptLabel}
          value={transcript}
          onChangeText={(value) => {
            write(value);
            setInfo(null);
          }}
          placeholder={t.placeholder}
          placeholderTextColor={colors["subtle-foreground"]}
          maxLength={5000}
          multiline
          editable={!generating}
          style={styles.input}
        />
        <View style={styles.controls}>
          <View style={styles.side}>
            {used ? (
              <Pressable
                role="button"
                aria-label={t.discard}
                hitSlop={6}
                disabled={transcribing || generating}
                onPress={discard}
                style={({ pressed }) => [styles.discard, pressed && styles.pressed]}
              >
                <Trash2 size={20} color={colors["muted-foreground"]} />
              </Pressable>
            ) : null}
          </View>
          <RecordButton
            label={listening ? t.pause : elapsed > 0 ? t.resume : t.record}
            listening={listening}
            transcribing={transcribing}
            level={dictation.level}
            disabled={transcribing || generating}
            onPress={() => {
              haptic.tap();
              void (listening ? dictation.stop() : dictation.start());
            }}
          />
          <View style={styles.side}>
            <Text style={[styles.timer, listening && styles.timerOn]}>
              {t.timer(elapsed, MAX_DICTATION_SECONDS)}
            </Text>
          </View>
        </View>
        <Text
          aria-live="polite"
          style={[styles.status, listening && dictation.quiet && styles.quiet]}
        >
          {transcribing
            ? t.transcribing
            : listening
              ? dictation.quiet
                ? t.quiet
                : t.recording
              : elapsed > 0
                ? t.resume
                : t.record}
        </Text>
        {error ? <Notice tone="error">{error}</Notice> : null}
        {info ? <Notice tone="success">{info}</Notice> : null}
        {generating ? <AiProgress steps={fr.aiProgress.quote} /> : null}
        <View style={styles.language}>
          <Pressable
            role="button"
            aria-expanded={choosing}
            disabled={busy}
            onPress={() => {
              haptic.select();
              setChoosing(!choosing);
            }}
            style={styles.languageHead}
          >
            <Globe size={16} color={colors["muted-foreground"]} />
            <Text style={styles.languageLabel}>{tl.label}</Text>
            <Text style={styles.languageValue}>{language ? tl.names[language] : tl.auto}</Text>
            {choosing ? (
              <ChevronUp size={16} color={colors["muted-foreground"]} />
            ) : (
              <ChevronDown size={16} color={colors["muted-foreground"]} />
            )}
          </Pressable>
          {choosing ? (
            <>
              <Text style={styles.small}>{tl.hint}</Text>
              <View role="radiogroup" aria-label={tl.label} style={styles.chips}>
                {[null, ...DICTATION_LANGUAGES].map((code) => {
                  const active = code === language;
                  return (
                    <Pressable
                      key={code ?? "auto"}
                      role="radio"
                      aria-checked={active}
                      disabled={busy}
                      onPress={() => {
                        haptic.select();
                        setChoosing(false);
                        void chooseLanguage(code);
                      }}
                      style={({ pressed }) => [
                        styles.chip,
                        active && styles.chipOn,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextOn]}>
                        {code ? tl.names[code] : tl.auto}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          ) : null}
        </View>
        {!onSave || !hasText || listening ? null : (
          <Pressable
            role="button"
            disabled={busy || saving}
            onPress={save}
            style={({ pressed }) => [styles.save, pressed && styles.pressed]}
          >
            <Save size={16} color={colors["primary-strong"]} />
            <Text style={styles.saveText}>{t.save}</Text>
          </Pressable>
        )}
      </ScrollView>
      <Button
        label={generating ? t.generating : t.generate}
        onPress={finish}
        loading={generating || (transcribing && !hasText)}
        disabled={generating || transcribing || (!hasText && !listening)}
      />
    </>
  );
}

/** Micro : un anneau suit la voix, pour voir d'un coup d'œil que le téléphone entend. */
function RecordButton({
  label,
  listening,
  transcribing,
  level,
  disabled,
  onPress,
}: {
  label: string;
  listening: boolean;
  transcribing: boolean;
  /** Force de la voix, de 0 à 1. */
  level: number;
  disabled: boolean;
  onPress: () => void;
}) {
  const ring = useAnimatedStyle(
    () => ({
      opacity: withTiming(listening ? 1 : 0, { duration: 160 }),
      transform: [{ scale: withTiming(listening ? 1.12 + level * 0.3 : 0.9, { duration: 110 }) }],
    }),
    [listening, level],
  );
  return (
    <View style={styles.recordBox}>
      <Animated.View style={[styles.ring, ring]} />
      <Pressable
        role="button"
        aria-label={label}
        aria-pressed={listening}
        aria-busy={transcribing}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [styles.record, pressed && styles.pressed]}
      >
        {transcribing ? (
          <ActivityIndicator color={colors["primary-foreground"]} />
        ) : listening ? (
          <Pause size={30} color={colors["primary-foreground"]} />
        ) : (
          <Mic size={32} color={colors["primary-foreground"]} />
        )}
      </Pressable>
    </View>
  );
}

const TONES = {
  added: { backgroundColor: colors["success-soft"], color: colors.success },
  updated: { backgroundColor: colors["primary-soft"], color: colors["primary-strong"] },
  removed: { backgroundColor: colors["danger-soft"], color: colors.danger },
} as const;

/** Changement proposé par la dictée, coché par défaut. */
function ReviewRow({
  first,
  checked,
  onToggle,
  designation,
  tag,
  tone,
  detail,
  price,
  from = null,
  priceTone,
  amount,
}: {
  first: boolean;
  checked: boolean;
  onToggle: () => void;
  designation: string;
  tag: string;
  tone: keyof typeof TONES;
  detail: string;
  price: string | null;
  /** Ouvrage de la bibliothèque MENAO dont vient le prix. */
  from?: string | null;
  priceTone: "taken" | "missing" | "plain";
  amount: string | null;
}) {
  return (
    <Pressable
      role="checkbox"
      aria-checked={checked}
      aria-label={tr.pick(designation)}
      onPress={onToggle}
      style={({ pressed }) => [styles.row, !first && styles.rowLine, pressed && styles.pressed]}
    >
      <View style={[styles.box, checked && styles.boxOn]}>
        {checked ? <Check size={14} color={colors["primary-foreground"]} strokeWidth={3} /> : null}
      </View>
      <View style={styles.grow}>
        <Text style={[styles.rowTitle, tone === "removed" && styles.struck]}>{designation}</Text>
        <View style={styles.rowMeta}>
          <Text
            style={[
              styles.tag,
              { backgroundColor: TONES[tone].backgroundColor, color: TONES[tone].color },
            ]}
          >
            {tag}
          </Text>
          <Text style={styles.small}>{detail}</Text>
        </View>
        {price ? (
          <Text
            style={[
              styles.small,
              priceTone === "taken" && styles.taken,
              priceTone === "missing" && styles.missing,
            ]}
          >
            {price}
          </Text>
        ) : null}
        {from ? <Text style={styles.small}>{from}</Text> : null}
      </View>
      {amount ? <Text style={styles.amount}>{amount}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  scroll: { flexShrink: 1 },
  panel: { gap: spacing(3), paddingBottom: spacing(1) },
  side: { flex: 1, alignItems: "center" },
  recordBox: { width: 116, height: 108, alignItems: "center", justifyContent: "center" },
  ring: {
    position: "absolute",
    width: 80,
    height: 80,
    borderRadius: radius.pill,
    backgroundColor: colors["primary-soft"],
  },
  timerOn: { fontFamily: font.semibold, color: colors["primary-strong"] },
  languageValue: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  save: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(2),
    minHeight: theme.touchTarget,
  },
  grow: { flex: 1, minWidth: 0 },
  language: { gap: spacing(2.5) },
  languageHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    minHeight: theme.touchTarget,
  },
  languageLabel: { flex: 1, fontFamily: font.medium, fontSize: 14, color: colors.label },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  chip: {
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: spacing(3),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontFamily: font.semibold, fontSize: 13, color: colors.foreground },
  chipTextOn: { color: colors.surface },
  said: { gap: spacing(1.5) },
  overline: {
    fontFamily: font.semibold,
    fontSize: 11,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: colors["muted-foreground"],
  },
  original: {
    padding: spacing(3),
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
    fontFamily: font.regular,
    fontStyle: "italic",
    fontSize: 14,
    lineHeight: 20,
    color: colors.foreground,
  },
  translation: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  reviewTitle: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  card: {
    paddingHorizontal: spacing(3),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  row: { flexDirection: "row", alignItems: "center", gap: spacing(3), paddingVertical: spacing(3) },
  rowLine: { borderTopWidth: 1, borderTopColor: colors.border },
  box: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors["border-strong"],
    alignItems: "center",
    justifyContent: "center",
  },
  boxOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  rowTitle: { fontFamily: font.semibold, fontSize: 15, lineHeight: 20, color: colors.foreground },
  struck: { textDecorationLine: "line-through", color: colors["muted-foreground"] },
  rowMeta: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: spacing(1.5),
    marginTop: 3,
  },
  tag: {
    overflow: "hidden",
    paddingHorizontal: spacing(2),
    paddingVertical: 2,
    borderRadius: radius.pill,
    fontFamily: font.semibold,
    fontSize: 11,
  },
  taken: { fontFamily: font.semibold, color: colors.warning },
  missing: { fontFamily: font.semibold, color: colors.danger },
  amount: {
    fontFamily: font.semibold,
    fontSize: 15,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  reviewActions: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  example: {
    fontFamily: font.regular,
    fontSize: 14,
    lineHeight: 20,
    color: colors["muted-foreground"],
  },
  timer: {
    fontFamily: font.medium,
    fontSize: 13,
    fontVariant: ["tabular-nums"],
    color: colors["muted-foreground"],
  },
  small: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  input: {
    minHeight: 120,
    maxHeight: 220,
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    padding: spacing(3),
    fontFamily: font.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.foreground,
    textAlignVertical: "top",
  },
  controls: { flexDirection: "row", alignItems: "center", paddingTop: spacing(1) },
  discard: {
    width: theme.touchTarget,
    height: theme.touchTarget,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.background,
  },
  record: {
    width: 80,
    height: 80,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  pressed: { opacity: 0.85 },
  status: {
    minHeight: 20,
    textAlign: "center",
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 20,
    color: colors.label,
  },
  quiet: { color: colors.warning },
  saveText: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
});
