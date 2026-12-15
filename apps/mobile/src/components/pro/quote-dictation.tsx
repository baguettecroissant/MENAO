import {
  DICTATION_LANGUAGES,
  type DictationLanguage,
  MAX_DICTATION_SECONDS,
  type VoiceExistingLine,
  type VoiceLine,
  formatQuantity,
} from "@menao/core";
import { Check, Globe, Mic, Pause, Save, Sparkles, X } from "lucide-react-native";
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
import { LevelBars } from "@/components/dictation-button";
import { fr } from "@/i18n/fr";
import { AiProgress } from "@/components/ai-progress";
import {
  linesFromDictation,
  loadDictationLanguage,
  loadSavedDictation,
  saveDictation,
  saveDictationLanguage,
} from "@/lib/pro-quotes";
import { useDictation } from "@/lib/use-dictation";
import { Button, Notice } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proQuote.dictation;
const tl = t.language;
const tr = t.review;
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
 * envoyées, texte gardé avec le brouillon de l'avenant (pas de sauvegarde à part).
 */
export function QuoteDictation({
  chantierId,
  defaultVatBp,
  existing,
  onLines,
  mode = "devis",
  initialTranscript = "",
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
  /** Avenant : dernière dictée enregistrée avec le brouillon. */
  initialTranscript?: string;
}) {
  const amendment = mode === "avenant";
  const [transcript, setTranscript] = useState(initialTranscript);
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
      setTranscript((current) => [current.trim(), text].filter(Boolean).join(" ").slice(0, 5000));
      addTaken();
    },
    onError: (failure) => {
      // Prise terminée sans texte (silence, échec) : sa durée compte. La limite atteinte est suivie
      // de la transcription, comptée à ce moment-là.
      if (failure && failure !== "limit" && failure !== "denied") addTaken();
      setError(failure ? t.errors[failure] : null);
    },
  });
  const elapsed = Math.min(MAX_DICTATION_SECONDS, before + dictation.seconds);

  function addTaken() {
    taken.current = Math.min(MAX_DICTATION_SECONDS, taken.current + dictation.seconds);
    setBefore(taken.current);
  }

  // Dictée sauvegardée auparavant pour ce chantier : reprise dans le texte.
  useEffect(() => {
    if (amendment) return;
    let active = true;
    loadSavedDictation(chantierId).then((saved) => {
      if (active && saved) setTranscript((current) => current || saved);
    });
    return () => {
      active = false;
    };
  }, [chantierId, amendment]);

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
    setTranscript("");
    taken.current = 0;
    setBefore(0);
    setError(null);
    setInfo(null);
  }

  async function save() {
    setError(null);
    setInfo(null);
    setSaving(true);
    const failed = await saveDictation(chantierId, transcript);
    setSaving(false);
    if (failed) setError(failed);
    else setInfo(t.saved);
  }

  async function generate() {
    setError(null);
    setInfo(null);
    setGenerating(true);
    const result = await linesFromDictation(chantierId, transcript, defaultVatBp, existing, mode);
    setGenerating(false);
    if ("error" in result) return setError(result.error);
    setSkipped(new Set());
    setProposal({ ...result, transcript });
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
      <View style={styles.panel}>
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
            const price =
              line.priceSource === "bibliotheque"
                ? tr.libraryPrice
                : line.priceSource === "devis"
                  ? tr.quotePrice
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
                  line.keepPrice ? "" : ` × ${money(line.unitPriceHtCents)}`
                }`}
                price={price}
                priceTone={
                  line.priceSource
                    ? "taken"
                    : line.unitPriceHtCents === 0 && !line.keepPrice
                      ? "missing"
                      : "plain"
                }
                amount={
                  line.keepPrice
                    ? null
                    : money(Math.round((line.quantityMilli * line.unitPriceHtCents) / 1000))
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
      </View>
    );
  }

  return (
    <View style={styles.panel}>
      <View style={styles.example}>
        <Sparkles size={14} color={colors["primary-strong"]} />
        <Text style={styles.exampleText}>
          {amendment ? fr.proAmendment.dictationExample : t.example}
        </Text>
      </View>
      <View style={styles.language}>
        <View style={styles.languageHead}>
          <Globe size={16} color={colors["primary-strong"]} />
          <View style={styles.grow}>
            <Text style={styles.languageLabel}>{tl.label}</Text>
            <Text style={styles.small}>{tl.hint}</Text>
          </View>
        </View>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          {[null, ...DICTATION_LANGUAGES].map((code) => {
            const active = code === language;
            return (
              <Pressable
                key={code ?? "auto"}
                role="radio"
                aria-checked={active}
                disabled={busy}
                onPress={() => void chooseLanguage(code)}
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
        </ScrollView>
      </View>
      <View style={styles.timer}>
        <View
          role="progressbar"
          aria-label={t.timer(elapsed, MAX_DICTATION_SECONDS)}
          aria-valuemin={0}
          aria-valuemax={MAX_DICTATION_SECONDS}
          aria-valuenow={elapsed}
          style={styles.track}
        >
          <View style={[styles.fill, { width: `${(elapsed / MAX_DICTATION_SECONDS) * 100}%` }]} />
        </View>
        <Text style={styles.small}>{t.timer(elapsed, MAX_DICTATION_SECONDS)}</Text>
      </View>
      <TextInput
        aria-label={t.transcriptLabel}
        value={transcript}
        onChangeText={(value) => {
          setTranscript(value);
          setInfo(null);
        }}
        placeholder={t.placeholder}
        placeholderTextColor={colors["subtle-foreground"]}
        maxLength={5000}
        multiline
        style={styles.input}
      />
      <View style={styles.controls}>
        <Pressable
          role="button"
          aria-label={t.discard}
          disabled={!hasText && !listening && elapsed === 0}
          onPress={discard}
          style={({ pressed }) => [
            styles.discard,
            !hasText && !listening && elapsed === 0 && styles.off,
            pressed && styles.pressed,
          ]}
        >
          <X size={18} color={colors["primary-foreground"]} />
        </Pressable>
        <Pressable
          role="button"
          aria-label={listening ? t.pause : elapsed > 0 ? t.resume : t.record}
          aria-pressed={listening}
          aria-busy={transcribing}
          disabled={transcribing || generating}
          onPress={listening ? dictation.stop : dictation.start}
          style={({ pressed }) => [styles.record, pressed && styles.pressed]}
        >
          {transcribing ? (
            <ActivityIndicator color={colors["primary-foreground"]} />
          ) : listening ? (
            <Pause size={24} color={colors["primary-foreground"]} />
          ) : (
            <Mic size={24} color={colors["primary-foreground"]} />
          )}
        </Pressable>
      </View>
      <View aria-live="polite" style={styles.status}>
        {listening ? <LevelBars level={dictation.level} /> : null}
        <Text style={[styles.small, listening && dictation.quiet && styles.quiet]}>
          {transcribing
            ? t.transcribing
            : listening
              ? dictation.quiet
                ? t.quiet
                : t.recording
              : ""}
        </Text>
      </View>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {info ? <Notice tone="success">{info}</Notice> : null}
      {amendment ? null : (
        <View style={styles.saveBlock}>
          <Pressable
            role="button"
            disabled={!hasText || busy || saving}
            onPress={save}
            style={({ pressed }) => [styles.saveRow, pressed && styles.pressed]}
          >
            <Text style={[styles.saveText, (!hasText || busy || saving) && styles.saveOff]}>
              {t.save}
            </Text>
            <Save
              size={15}
              color={
                !hasText || busy || saving ? colors["subtle-foreground"] : colors["primary-strong"]
              }
            />
          </Pressable>
          <Text style={[styles.small, styles.center]}>{t.saveHint}</Text>
        </View>
      )}
      {generating ? <AiProgress steps={fr.aiProgress.quote} /> : null}
      <Button
        label={generating ? t.generating : t.generate}
        onPress={generate}
        loading={generating}
        disabled={!hasText || busy}
      />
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
      </View>
      {amount ? <Text style={styles.amount}>{amount}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  panel: { gap: spacing(3) },
  grow: { flex: 1, minWidth: 0 },
  language: {
    gap: spacing(2),
    padding: spacing(3),
    borderRadius: radius.input,
    backgroundColor: colors["primary-soft"],
  },
  languageHead: { flexDirection: "row", alignItems: "center", gap: spacing(2) },
  languageLabel: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  chips: { gap: spacing(2) },
  chip: {
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: spacing(3),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.foreground, borderColor: colors.foreground },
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
  rowTitle: { fontFamily: font.semibold, fontSize: 14, lineHeight: 19, color: colors.foreground },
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
  amount: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  reviewActions: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  example: { flexDirection: "row", alignItems: "flex-start", gap: spacing(2) },
  exampleText: {
    flex: 1,
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["primary-strong"],
  },
  timer: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  track: {
    flex: 1,
    height: 6,
    overflow: "hidden",
    borderRadius: radius.pill,
    backgroundColor: colors.border,
  },
  fill: { height: 6, borderRadius: radius.pill, backgroundColor: colors.primary },
  small: { fontFamily: font.regular, fontSize: 12, color: colors["muted-foreground"] },
  center: { textAlign: "center" },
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
  controls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(6),
  },
  discard: {
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.danger,
    alignItems: "center",
    justifyContent: "center",
  },
  off: { backgroundColor: colors["border-strong"] },
  record: {
    width: 56,
    height: 56,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.85 },
  status: {
    minHeight: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(2),
  },
  quiet: { fontFamily: font.medium, color: colors.warning },
  saveBlock: { alignItems: "center", gap: spacing(1) },
  saveRow: { flexDirection: "row", alignItems: "center", gap: spacing(1.5), padding: spacing(1) },
  saveText: { fontFamily: font.medium, fontSize: 14, color: colors["primary-strong"] },
  saveOff: { color: colors["subtle-foreground"] },
});
