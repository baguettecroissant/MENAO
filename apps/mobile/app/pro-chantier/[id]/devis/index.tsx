import {
  allowedVatRates,
  applyVoiceLines,
  blockingDraftLines,
  changeQuoteVat,
  forgottenLines,
  insertQuoteLine,
  isBlockingDraftLine,
  isExampleId,
  lineCostCents,
  lineTotalHtCents,
  paymentSchedule,
  quoteMargin,
  quoteSections,
  quoteTotals,
  quoteVatBp,
  formatPercentBp,
  proposedLine,
  verifiedOrigin,
  type LibraryQuoteLine,
  type QuoteUnit,
  type VoiceLine,
} from "@menao/core";
import type { QuoteLineInput, ReusableQuoteLine } from "@menao/validation";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import {
  CircleAlert,
  ImageIcon,
  NotebookPen,
  Percent,
  Plus,
  ReceiptEuro,
  Save,
  ShieldCheck,
  StickyNote,
  Trash2,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Alert, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, { LinearTransition, ReduceMotion } from "react-native-reanimated";
import { BottomSheet, SHEET_CLOSED_MS } from "@/components/bottom-sheet";
import { ExampleLock } from "@/components/examples";
import {
  FicheButton,
  FicheLink,
  FicheRow,
  FicheScreen,
  FicheSkeleton,
} from "@/components/pro/fiche-kit";
import { Fold, FoldGroup, FoldRow } from "@/components/pro/fold";
import { QuoteAdd } from "@/components/pro/quote-add";
import { QuoteArrange } from "@/components/pro/quote-arrange";
import { type PickedLine, QuoteArticlesSheet } from "@/components/pro/quote-articles-sheet";
import { QuoteConversation } from "@/components/pro/quote-conversation";
import { QuoteDictation } from "@/components/pro/quote-dictation";
import { QuoteForgotten } from "@/components/pro/quote-forgotten";
import {
  QuoteHead,
  QuoteSteps,
  SavedState,
  TotalFooter,
  VatPill,
} from "@/components/pro/quote-kit";
import { LineRow } from "@/components/pro/quote-line-card";
import {
  type LineSheetTarget,
  type PrivateCost,
  QuoteLineSheet,
} from "@/components/pro/quote-line-sheet";
import {
  QuoteMargin,
  QuoteSectionSheet,
  type QuoteSetting,
  QuoteSettingSheets,
  QuoteVatSheet,
  quoteSettingValue,
} from "@/components/pro/quote-settings";
import { QuoteSourcesSheet } from "@/components/pro/quote-sources-sheet";
import { SheetCard } from "@/components/pro/sheet-kit";
import { withTeamPermission } from "@/components/team-gate";
import { fr } from "@/i18n/fr";
import { useAssistant } from "@/lib/assistant";
import { formatCents, formatDayAndTime, formatVatRate } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import type { LineCost } from "@/lib/library";
import { useQuoteShelf } from "@/lib/menao-catalogue";
import {
  deleteDictation,
  loadQuoteDraft,
  loadSavedDictation,
  quoteContent,
  saveDictation,
  saveQuoteDraft,
  settleVoiceQuoteDrafts,
  type QuoteDraft,
  type QuoteTerms,
} from "@/lib/pro-quotes";
import { settleQuoteDraft } from "@/lib/quote-draft";
import {
  NO_SOURCES,
  type QuoteTemplate,
  pastQuotes,
  saveQuoteTemplate,
  useQuoteSources,
} from "@/lib/quote-sources";
import { useTeamPosition } from "@/lib/team";
import { useEditorSave, useOnLeave } from "@/lib/use-editor-save";
import { useFocusData, useLastLoaded } from "@/lib/use-focus-data";
import { Notice, Tappable, toast } from "@/ui";
import { theme } from "@/ui/theme";

const t = fr.proQuote;
const td = fr.proQuoteDraft;
const tv = fr.proQuote.quoteVat;
const te = fr.proQuote.elite;
/** Les lignes se poussent en douceur à l'ajout, au rangement et à la suppression. */
const SLIDE = LinearTransition.duration(220).reduceMotion(ReduceMotion.System);
const NO_TERMS: QuoteTerms = {
  discountPercentBp: null,
  discountAmountCents: null,
  note: null,
  retention: null,
};
const termsPayload = (terms: QuoteTerms): QuoteTerms => ({
  discountPercentBp: terms.discountPercentBp,
  discountAmountCents: terms.discountAmountCents,
  note: terms.note?.trim() || null,
  retention: terms.retention ?? null,
});
const { colors, font, spacing } = theme;
const SETTINGS: readonly QuoteSetting[] = ["discount", "note", "retention"];
const SETTING_ICONS = { discount: Percent, note: StickyNote, retention: ShieldCheck } as const;
const SETTING_TITLES: Record<QuoteSetting, string> = {
  discount: te.discount,
  note: te.note,
  retention: te.retention.title,
};

/**
 * `generated` : ligne proposée par la dictée, à vérifier (non enregistrée). `unitCostCents` et
 * `workId` : coût privé de la ligne (bibliothèque d'ouvrages, ADR 0294), jamais montré au client.
 */
type Line = QuoteLineInput & { key: string; generated?: boolean } & Partial<LineCost>;

const newKey = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const withoutKey = ({
  key: _key,
  generated: _generated,
  unitCostCents: _cost,
  workId: _work,
  origin: _origin,
  ...line
}: Line): QuoteLineInput => line;
const lineCost = (l: Partial<LineCost>): LineCost => ({
  unitCostCents: l.unitCostCents ?? null,
  workId: l.workId ?? null,
  origin: l.origin ?? null,
});
const hasTerms = (terms: QuoteTerms) =>
  Boolean(terms.discountPercentBp || terms.discountAmountCents || terms.note?.trim());
/** « À vérifier » : proposée (dictée, Manon) ou préparée par MENAO et pas encore relue. */
const toReview = (l: Line) => Boolean(l.generated) || (l.origin ? !l.origin.verified : false);

/** Début de chaque lecture du devis : partie avant un enregistrement, elle montre les lignes d'avant. */
const readAt = new WeakMap<QuoteDraft, number>();

/** Création ou modification du devis (F-19), une fois le brouillon chargé. */
function QuoteEditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const load = useCallback(async () => {
    const startedAt = Date.now();
    const draft = await loadQuoteDraft(id);
    if (draft) readAt.set(draft, startedAt);
    return draft;
  }, [id]);
  const [loaded] = useFocusData(load);
  const draft = useLastLoaded(loaded);
  if (draft === undefined) return <FicheSkeleton />;
  if (draft === null) {
    return (
      <FicheScreen>
        <Notice tone="error">{fr.proChantiers.notFound}</Notice>
      </FicheScreen>
    );
  }
  return <FreshQuoteEditor chantierId={id} draft={draft} />;
}

/** Ce que l'éditeur montre, `busy` : quelque chose y est en train d'être saisi ou envoyé. */
type EditorState = { busy: boolean; content: string; storedAt: number };

/**
 * Devis complété entre-temps sur l'ordinateur ou par un collègue (F-377) : l'éditeur resté ouvert
 * repart de ces lignes-là dès qu'il est libre, au lieu de les réécrire avec les siennes. Rien de
 * saisi n'est effacé.
 */
function FreshQuoteEditor({ chantierId, draft }: { chantierId: string; draft: QuoteDraft }) {
  const [shown, setShown] = useState({ draft, version: 0 });
  const [editor, setEditor] = useState<EditorState>(() => ({
    busy: false,
    content: quoteContent(draft.lines, draft.terms),
    storedAt: 0,
  }));
  if (draft !== shown.draft && !editor.busy) {
    const content = quoteContent(draft.lines, draft.terms);
    const restart =
      content !== editor.content &&
      (readAt.get(draft) ?? 0) > editor.storedAt &&
      // Brouillon de MENAO déjà proposé ici : gardé ou effacé, il ne revient pas.
      !(draft.fromAutoDraft && shown.draft.fromAutoDraft);
    setShown({ draft, version: shown.version + (restart ? 1 : 0) });
    if (restart) setEditor({ ...editor, content });
  }
  return (
    <QuoteEditor
      key={shown.version}
      chantierId={chantierId}
      draft={draft}
      onStateChange={setEditor}
    />
  );
}

/** Feuille ouverte sur l'éditeur : une seule à la fois. */
type Sheet =
  | { kind: "new"; id: string; section?: string; isOption?: boolean }
  | { kind: "edit"; key: string }
  /** Relecture une par une : les lignes à vérifier à l'ouverture, et où l'on en est. */
  | { kind: "review"; keys: string[]; at: number }
  | { kind: "articles" }
  | { kind: "sources" }
  | { kind: "vat" }
  /** « Partie » : son nom d'abord, sa première ligne ensuite. */
  | { kind: "section" }
  | { kind: "setting"; setting: QuoteSetting };

/**
 * Éditeur de devis (F-19 ; F-377 ; en simple depuis F-455, comme sur le site) : les lignes d'abord,
 * qui s'ouvrent d'un toucher dans une feuille, puis trois façons d'en ajouter et le reste derrière
 * « Partie, option, remise, note… ». Totaux, réglages posés et marge tiennent chacun en une ligne ;
 * le total TTC reste en bas (calculs de @menao/core). Tout s'enregistre tout seul ; une suppression
 * se rattrape avec « Annuler ». La base recalcule les totaux et fait foi.
 */
function QuoteEditor({
  chantierId,
  draft,
  onStateChange,
}: {
  chantierId: string;
  draft: QuoteDraft;
  onStateChange: (state: EditorState) => void;
}) {
  const assistant = useAssistant();
  const navigation = useNavigation();
  const [lines, setLines] = useState<Line[]>(() =>
    draft.lines.map((line, i) => ({ ...line, ...(draft.costs?.[i] ?? {}), key: newKey() })),
  );
  const [terms, setTerms] = useState<QuoteTerms>(draft.terms ?? NO_TERMS);
  const [hasSaved, setHasSaved] = useState(draft.saved);
  const [sheet, setSheet] = useState<Sheet | null>(null);
  /** « Ranger » : l'ordre des lignes se change sur un écran à part. */
  const [arranging, setArranging] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);
  // Devis avec Manon (ADR 0235) : lignes de l'appel en cours, remplacées à chaque proposition ;
  // brouillon à clore dès que le devis est enregistré. Pas sur la version web de l'application.
  const [calling, setCalling] = useState(false);
  const camille = useRef<Set<string>>(new Set());
  const voiceUsed = useRef(false);
  const [pendingDraft, setPendingDraft] = useState(draft.voiceDraft);
  // Brouillon préparé par MENAO (ADR 0433) : repris à l'enregistrement, ou écarté.
  const autoUsed = useRef(Boolean(draft.fromAutoDraft));
  const [autoBanner, setAutoBanner] = useState(Boolean(draft.fromAutoDraft));
  const [pendingAuto, setPendingAuto] = useState(draft.autoDraft ?? null);
  // Brouillon ouvert tel quel : pas encore enregistré, il doit pouvoir l'être sans retouche. Ce
  // n'est pas une modification à perdre (il reste prêt en base), d'où un état à part de `dirty`.
  const [autoToSave, setAutoToSave] = useState(Boolean(draft.fromAutoDraft));
  // « TVA du devis » (F-236, lot 95) : taux de tout le devis, choisi dans une feuille.
  const [quoteVat, setQuoteVat] = useState(() =>
    quoteVatBp(draft.lines, allowedVatRates(draft.assujettiTva), draft.proposedVatBp ?? null),
  );
  // Dictée pas encore devenue des lignes : tenue par l'écran, gardée avec le chantier quand la
  // feuille ou l'écran se ferme, et reprise à la prochaine ouverture (F-377).
  const [dictated, setDictated] = useState("");
  const keptDictation = useRef("");
  const left = useRef(false);
  /** « Oublis possibles » déjà ajoutés : ils ne reviennent pas si la ligne est renommée. */
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());
  // Exemple (ADR 0184) : le devis se lit, rien ne se modifie ni ne s'envoie.
  const example = isExampleId(chantierId);
  const patron = useTeamPosition() === "patron";
  // Bibliothèque, anciens devis et modèles : lus une fois, les propositions n'attendent plus rien.
  const [loaded, reloadSources] = useQuoteSources(!example);
  const sources = loaded ?? NO_SOURCES;
  const past = useMemo(() => pastQuotes(sources, chantierId), [sources, chantierId]);
  const menao = useQuoteShelf(sources.menao, reloadSources);

  const plain = lines.map(withoutKey);
  const costs = lines.map(lineCost);
  // Tout s'enregistre tout seul (lot 111), et avant de quitter l'écran (F-377).
  const { dirty, saving, failed, persist } = useEditorSave({
    content: JSON.stringify([plain, costs, termsPayload(terms)]),
    save: send,
    ready: lines.length > 0 || hasSaved,
    paused: generating || example,
    leaveText: t.leaveText,
    onBack: arranging ? () => setArranging(false) : undefined,
  });
  const unsaved = dirty || autoToSave;
  // Rien en cours : l'éditeur peut repartir d'un devis complété ailleurs.
  const [storedAt, setStoredAt] = useState(0);
  const busy = dirty || saving || generating || calling || arranging || dictating || sheet !== null;
  const shownContent = quoteContent(plain, terms);
  useEffect(() => {
    onStateChange({ busy, content: shownContent, storedAt });
  }, [busy, shownContent, storedAt, onStateChange]);
  // Marge (ADR 0294) : sur les lignes dont le coût est connu ; écran réservé au droit « money ».
  const discount = {
    percentBp: terms.discountPercentBp ?? undefined,
    amountCents: terms.discountAmountCents ?? undefined,
  };
  const totals = quoteTotals(plain, discount);
  const withOptions = plain.some((l) => l.isOption)
    ? quoteTotals(
        plain.map((l) => ({ ...l, isOption: false })),
        discount,
      )
    : null;
  const sections = quoteSections(plain);
  const sectionNames = [...new Set(plain.map((l) => l.section).filter((v): v is string => !!v))];
  const margin = quoteMargin(
    lines.map((l) => ({
      totalHtCents: lineTotalHtCents(l.quantityMilli, l.unitPriceHtCents),
      costCents: lineCostCents(l.unitCostCents ?? null, l.quantityMilli),
      isOption: l.isOption,
    })),
    totals.discountHtCents,
  );
  const alertBp = draft.marginAlertBp ?? null;
  const costless = lines.filter((l) => !l.isOption && (l.unitCostCents ?? null) === null);
  const forgotten = example
    ? []
    : forgottenLines(plain, past).filter((f) => !dismissed.has(f.line.designation));
  const blocking = blockingDraftLines(lines);
  const reviewing = lines.filter(toReview);
  // Lignes de MENAO encore là : « Tout effacer » reste possible, même une fois validées.
  const canClear = !example && autoBanner && lines.some((l) => l.origin);
  const visit = draft.appointmentAt ? formatDayAndTime(draft.appointmentAt) : null;
  const rates = allowedVatRates(draft.assujettiTva);
  // Taux d'une nouvelle ligne : la TVA du devis (ou 0 % en franchise).
  const defaultVat = rates.includes(quoteVat) ? quoteVat : (rates.at(-1) ?? 0);

  /** Confirmation montrée une fois la feuille redescendue ; `undo` : « Annuler » la reprend. */
  function tell(text: string, undo?: () => void) {
    setTimeout(
      () => (undo ? toast.undo(text, t.undo, undo) : toast.success(text)),
      SHEET_CLOSED_MS,
    );
  }

  /** Les lignes au taux du devis suivent ; celles changées à la main gardent le leur. */
  function applyVat(rate: number) {
    setSheet(null);
    if (rate === quoteVat) return;
    const result = changeQuoteVat(lines, quoteVat, rate);
    setLines(result.lines);
    setQuoteVat(rate);
    if (result.changed > 0) {
      tell(
        [
          tv.changed(result.changed, formatVatRate(rate)),
          result.kept > 0 ? tv.kept(result.kept) : null,
        ]
          .filter(Boolean)
          .join(" "),
      );
    }
  }
  useEffect(() => {
    let active = true;
    left.current = false;
    void loadSavedDictation(chantierId).then((kept) => {
      if (!active || !kept) return;
      keptDictation.current = kept;
      setDictated((current) => current || kept);
    });
    return () => {
      active = false;
      left.current = true;
    };
  }, [chantierId]);
  useOnLeave(() => void keepDictation(dictated));

  // Acompte prévu : échéancier par défaut de l'artisan (modifiable à l'étape « Envoi »).
  const deposit = paymentSchedule(totals.totalTtcCents, draft.defaultDeposit).find(
    (tranche) => tranche.trigger === "signature",
  );
  const conversation = draft.conversation && Platform.OS !== "web";

  /** Envoi du devis affiché ; la base recalcule les totaux. */
  async function send(): Promise<boolean> {
    const failure = await saveQuoteDraft(chantierId, plain, costs, termsPayload(terms));
    setError(failure);
    if (failure) return false;
    setStoredAt(Date.now());
    setHasSaved(true);
    setAutoToSave(false);
    if (voiceUsed.current) {
      voiceUsed.current = false;
      void settleVoiceQuoteDrafts(chantierId);
    }
    if (autoUsed.current && draft.requestId) {
      autoUsed.current = false;
      void settleQuoteDraft(draft.requestId);
    }
    return true;
  }

  /** « Tout effacer » : les lignes préparées par MENAO sont retirées, le brouillon écarté. */
  function clearAutoDraft() {
    const clear = () => {
      setLines((current) => current.filter((l) => !l.origin));
      setAutoBanner(false);
      setAutoToSave(false);
      autoUsed.current = false;
      if (draft.requestId) void settleQuoteDraft(draft.requestId);
    };
    if (Platform.OS === "web") {
      clear();
      return;
    }
    Alert.alert(td.clearTitle, td.clearText, [
      { text: td.cancel, style: "cancel" },
      { text: td.clear, style: "destructive", onPress: clear },
    ]);
  }

  /** Brouillon de MENAO arrivé après un devis enregistré : ajouté au devis, ou écarté. */
  function resumeAutoDraft(add: boolean) {
    if (add && pendingAuto) {
      setLines((current) => [
        ...current,
        ...pendingAuto.lines.map((line, i) => ({
          ...line,
          ...lineCost(pendingAuto.costs[i] ?? {}),
          key: newKey(),
        })),
      ]);
      autoUsed.current = true;
    } else if (draft.requestId) {
      void settleQuoteDraft(draft.requestId);
    }
    setPendingAuto(null);
  }

  /** « Voir le devis » : enregistre les modifications, puis ouvre l'aperçu (F-20). */
  async function generate() {
    setError(null);
    setGenerating(true);
    const ok = unsaved ? await persist(true) : true;
    setGenerating(false);
    // Écran quitté pendant l'enregistrement : l'aperçu ne s'ouvre pas par-dessus un autre.
    if (ok && navigation.isFocused()) router.push(`/pro-chantier/${chantierId}/devis/apercu`);
  }

  /** Lignes neuves à la fin du devis ; « Annuler » les retire, et défait `undo`. */
  function append(added: Omit<Line, "key">[], text: (n: number) => string, undo?: () => void) {
    const next = added.map((line): Line => ({ ...line, key: newKey() }));
    const keys = new Set(next.map((l) => l.key));
    setLines((current) => [...current, ...next]);
    setSheet(null);
    haptic.success();
    tell(text(next.length), () => {
      setLines((current) => current.filter((l) => !keys.has(l.key)));
      undo?.();
    });
  }

  function addLine(line: QuoteLineInput, cost: PrivateCost, next: boolean) {
    setLines((current) => insertQuoteLine(current, { ...line, ...cost, key: newKey() }));
    if (!next) {
      haptic.success();
      setSheet(null);
    }
  }

  /** Ouvrage « détaillé » de la bibliothèque : ses lignes ajoutées d'un coup (ADR 0294). */
  function addMany(added: readonly LibraryQuoteLine[]) {
    setLines((current) => [
      ...current,
      ...added.map((l) => ({
        type: l.type,
        designation: l.designation,
        description: l.description,
        quantityMilli: 1000,
        unit: l.unit as QuoteUnit,
        unitPriceHtCents: l.unitPriceHtCents,
        // Taux du devis, pas celui de l'ouvrage (F-265, P2-22).
        vatRateBp: defaultVat,
        unitCostCents: l.unitCostCents,
        workId: l.workId,
        key: newKey(),
      })),
    ]);
  }

  /** Ligne modifiée : relue par l'artisan, son origine reste (ADR 0433). */
  function updateLine(key: string, line: QuoteLineInput, cost: PrivateCost) {
    setLines((current) =>
      current.map((l) =>
        l.key === key ? { ...line, ...cost, origin: verifiedOrigin(l.origin), key } : l,
      ),
    );
  }

  function duplicateLine(key: string) {
    setLines((current) => {
      const index = current.findIndex((l) => l.key === key);
      const line = current[index];
      if (!line) return current;
      return [
        ...current.slice(0, index + 1),
        { ...line, key: newKey() },
        ...current.slice(index + 1),
      ];
    });
    setSheet(null);
    haptic.success();
    tell(t.duplicated);
  }

  /** « Mes ouvrages » : choisis par l'artisan, au taux du devis, rien à relire. */
  function addArticles(picked: PickedLine[]) {
    append(
      picked.map(({ line, cost }) => ({
        ...line,
        ...cost,
        section: undefined,
        isOption: undefined,
        vatRateBp: defaultVat,
      })),
      t.articles.added,
    );
  }

  /** Lignes d'un modèle ou d'un ancien devis : à relire, au taux du devis (F-265, P2-22). */
  function reuse(added: ReusableQuoteLine[], template?: QuoteTemplate) {
    // Remise et note du modèle, si le devis n'en a pas : « Annuler » les retire aussi.
    const next: QuoteTerms | null =
      template && !hasTerms(terms)
        ? {
            ...terms,
            discountPercentBp: template.discountPercentBp,
            discountAmountCents: null,
            note: template.note,
          }
        : null;
    if (next) setTerms(next);
    append(
      // Sans prix, une ligne reprise est « À chiffrer » : elle retient l'envoi.
      added.map((line) => proposedLine({ ...line, vatRateBp: defaultVat }, false)),
      te.reused,
      () => setTerms((current) => (current === next ? terms : current)),
    );
  }

  /** Lignes proposées par Manon : la liste de l'appel en cours remplace la précédente. */
  function setCamilleLines(next: (VoiceLine | QuoteLineInput)[]) {
    const previous = camille.current;
    const added = next.map((line) => ({ ...proposedLine(line, false), key: newKey() }));
    camille.current = new Set(added.map((line) => line.key));
    voiceUsed.current = true;
    setLines((current) => [...current.filter((l) => !previous.has(l.key)), ...added]);
    toast.success(t.conversation.updated(assistant.name, added.length));
  }

  /** Brouillon d'un appel précédent : ajouté au devis, ou écarté. */
  function resumeDraft(add: boolean) {
    if (add && pendingDraft) {
      addGenerated(pendingDraft);
      voiceUsed.current = true;
    } else {
      void settleVoiceQuoteDrafts(chantierId);
    }
    setPendingDraft(null);
  }

  /**
   * Lignes de la dictée (F-265) : celles qui modifient une ligne du devis la remplacent à sa
   * place, les autres s'ajoutent à la fin. Cochées avant « Appliquer », elles sont relues : il ne
   * reste qu'à compléter les prix manquants (F-377).
   */
  function applyDictation(voice: VoiceLine[], removes: number[] = []) {
    const { updates, added, removed } = applyVoiceLines(lines, voice, removes);
    const changed = new Map(updates.map((u) => [u.index, u.line]));
    const dropped = new Set(removed);
    setLines((current) => [
      ...current
        .map((l, i) => {
          const next = changed.get(i);
          return next ? { ...proposedLine(next, true), key: l.key } : l;
        })
        .filter((_, i) => !dropped.has(i)),
      ...added.map((line) => ({ ...proposedLine(line, true), key: newKey() })),
    ]);
    setDictating(false);
    setDictated("");
    void keepDictation("");
    const toPrice = [...added, ...updates.map((u) => u.line)].filter(
      (l) => l.unitPriceHtCents === 0,
    );
    tell(
      added.length + updates.length
        ? t.dictation.applied(added.length, updates.length, toPrice.length)
        : t.dictation.removedNotice(removed.length),
    );
  }

  /** Garde la dictée avec le chantier ; vide, elle s'efface. Rend le message d'erreur, ou null. */
  async function keepDictation(text: string): Promise<string | null> {
    const before = keptDictation.current;
    if (example || text.trim() === before.trim()) return null;
    keptDictation.current = text;
    const failure = text.trim()
      ? await saveDictation(chantierId, text)
      : await deleteDictation(chantierId);
    if (failure) keptDictation.current = before;
    return failure;
  }

  /** Suppression sans question, « Annuler » la remet à sa place (F-377). */
  function removeLine(line: Line) {
    const index = lines.findIndex((l) => l.key === line.key);
    if (index < 0) return;
    setLines((current) => current.filter((l) => l.key !== line.key));
    haptic.tap();
    const restore = () =>
      setLines((current) => [...current.slice(0, index), line, ...current.slice(index)]);
    // Balayée dans la liste : la confirmation n'attend aucune feuille.
    if (sheet) tell(t.removed(line.designation), restore);
    else toast.undo(t.removed(line.designation), t.undo, restore);
  }

  /**
   * « Tout valider » (F-265, point 37) : les lignes relues ne sont plus « À vérifier » ; une ligne
   * « À chiffrer » encore à 0 € attend son prix.
   */
  function validateAll() {
    setLines((current) =>
      current.map((l) =>
        toReview(l) && !isBlockingDraftLine(l)
          ? { ...l, generated: false, origin: verifiedOrigin(l.origin) }
          : l,
      ),
    );
  }

  function addGenerated(generated: (VoiceLine | QuoteLineInput)[]) {
    setLines((current) => [
      ...current,
      ...generated.map((line) => ({ ...proposedLine(line, false), key: newKey() })),
    ]);
    setDictating(false);
    tell(t.dictation.generated(generated.length));
  }

  /** Relecture une par une : la ligne suivante, ou la fin. */
  function reviewNext() {
    if (sheet?.kind !== "review") return setSheet(null);
    const at = sheet.at + 1;
    if (at < sheet.keys.length) return setSheet({ ...sheet, at });
    haptic.success();
    setSheet(null);
  }

  // Ligne ouverte dans la feuille : neuve, touchée dans la liste, ou en cours de relecture.
  const openedKey =
    sheet?.kind === "edit" ? sheet.key : sheet?.kind === "review" ? sheet.keys[sheet.at] : null;
  const opened = openedKey ? lines.find((l) => l.key === openedKey) : undefined;
  const target: LineSheetTarget | null =
    sheet?.kind === "new"
      ? { key: sheet.id, initial: null, section: sheet.section, isOption: sheet.isOption }
      : opened
        ? {
            key: opened.key,
            initial: withoutKey(opened),
            initialCost: lineCost(opened),
            review:
              sheet?.kind === "review"
                ? {
                    position: sheet.at + 1,
                    total: sheet.keys.length,
                    origin: opened.origin ?? null,
                  }
                : opened.origin && toReview(opened)
                  ? { position: 1, total: 1, origin: opened.origin }
                  : undefined,
          }
        : null;

  if (arranging) {
    return <QuoteArrange lines={lines} onChange={setLines} onDone={() => setArranging(false)} />;
  }

  // État d'enregistrement à droite de la barre du haut. « Enregistrer » n'apparaît que s'il faut
  // vraiment toucher : brouillon de MENAO ouvert tel quel, ou enregistrement automatique en échec.
  const saveState = example ? null : (autoToSave && !dirty) || failed ? (
    <Pressable
      role="button"
      aria-disabled={saving}
      disabled={saving}
      onPress={() => void persist(true)}
      hitSlop={12}
      style={styles.save}
    >
      <Save size={16} color={colors["primary-strong"]} />
      <Text style={styles.saveText}>{t.save}</Text>
    </Pressable>
  ) : saving || (dirty && (lines.length > 0 || hasSaved)) ? (
    <Text style={styles.saving}>{te.autosaving}</Text>
  ) : hasSaved ? (
    <SavedState />
  ) : null;

  const newLine = (preset?: { section?: string; isOption?: boolean }) =>
    setSheet({ kind: "new", id: newKey(), ...preset });
  const firstBlocking = lines.find(isBlockingDraftLine);
  const vatCents = totals.vat.reduce((sum, v) => sum + v.tvaCents, 0);
  const vatLabel = formatVatRate(quoteVat);
  const missingLogo = draft.logoMissing && patron;

  return (
    <FicheScreen
      right={saveState}
      footer={
        <View style={styles.footer}>
          {error ? <Notice tone="error">{error}</Notice> : null}
          {blocking > 0 && firstBlocking ? (
            <Tappable
              role="button"
              aria-label={td.blocked(blocking)}
              onPress={() => setSheet({ kind: "edit", key: firstBlocking.key })}
              scaleTo={0.985}
              style={styles.blocked}
            >
              <CircleAlert size={18} color={colors.danger} />
              <Text style={styles.blockedText}>{td.blocked(blocking)}</Text>
            </Tappable>
          ) : null}
          <TotalFooter
            label={draft.assujettiTva ? t.totalTtc : t.totalHt}
            amount={lines.length ? formatCents(totals.totalTtcCents) : t.none}
          >
            <ExampleLock locked={example}>
              <FicheButton
                label={t.generate}
                tall
                onPress={generate}
                loading={generating}
                disabled={lines.length === 0 || blocking > 0 || saving}
              />
            </ExampleLock>
          </TotalFooter>
        </View>
      }
    >
      <QuoteHead
        title={draft.chantierTitle ?? t.title}
        who={[draft.clientLine, visit ? t.visit(visit.day, visit.time) : null]
          .filter(Boolean)
          .join(" · ")}
      />
      <QuoteSteps current="lines" />
      {pendingAuto && !example ? (
        <Pending
          text={td.pending(pendingAuto.lines.length)}
          add={td.pendingAdd}
          discard={td.pendingDiscard}
          onAnswer={resumeAutoDraft}
        />
      ) : null}
      {pendingDraft && !example ? (
        <Pending
          text={t.conversation.draft(assistant.name, pendingDraft.length)}
          add={t.conversation.draftAdd}
          discard={t.conversation.draftDiscard}
          onAnswer={resumeDraft}
        />
      ) : null}

      <SheetCard style={styles.lines}>
        <View style={styles.linesHead}>
          <Text role="heading" style={styles.linesTitle}>
            {t.lines}
          </Text>
          {rates.length > 1 ? (
            <VatPill
              rate={vatLabel}
              label={example ? t.vatLine(vatLabel) : tv.open(vatLabel)}
              onPress={example ? undefined : () => setSheet({ kind: "vat" })}
            />
          ) : null}
        </View>
        {reviewing.length > 0 && !example ? (
          // Brouillon de MENAO, ou lignes proposées : une seule bande dit quoi en faire.
          <View style={[styles.review, !autoBanner && styles.reviewOther]}>
            <Text style={styles.reviewText}>
              {autoBanner ? td.banner : td.reviewHint(reviewing.length)}
            </Text>
            <View style={styles.actions}>
              <FicheButton
                label={td.oneByOne}
                grow="fit"
                onPress={() =>
                  setSheet({ kind: "review", keys: reviewing.map((l) => l.key), at: 0 })
                }
              />
              <FicheButton
                label={td.validateAll}
                variant="secondary"
                grow="fit"
                onPress={validateAll}
              />
            </View>
            {canClear ? (
              <FicheLink icon={Trash2} label={td.clear} onPress={clearAutoDraft} />
            ) : null}
          </View>
        ) : canClear ? (
          <FicheLink icon={Trash2} label={td.clear} onPress={clearAutoDraft} />
        ) : null}
        {lines.length === 0 ? <Text style={styles.empty}>{t.emptyLines}</Text> : null}
        {lines.map((line, index) => {
          const section = sections.find((s) => s.indexes[0] === index && s.title);
          return (
            <Animated.View key={line.key} layout={SLIDE} style={styles.separator}>
              {section?.title ? (
                <View style={styles.sectionHead}>
                  <Text style={styles.sectionTitle} numberOfLines={1}>
                    {section.title}
                  </Text>
                  <Text
                    style={styles.sectionTotal}
                    aria-label={`${te.sectionSubtotal(section.title)} : ${formatCents(section.subtotalHtCents)}`}
                  >
                    {formatCents(section.subtotalHtCents)} {t.ht}
                  </Text>
                  {example ? null : (
                    <Pressable
                      role="button"
                      hitSlop={8}
                      aria-label={t.add.addToSection(section.title)}
                      onPress={() => newLine({ section: section.title ?? undefined })}
                      style={({ pressed }) => [styles.sectionAdd, pressed && styles.dim]}
                    >
                      <Plus size={18} color={colors["primary-strong"]} strokeWidth={2.4} />
                    </Pressable>
                  )}
                </View>
              ) : null}
              <LineRow
                line={line}
                generated={toReview(line)}
                source={line.origin && toReview(line) ? td.sources[line.origin.source] : null}
                sourceMissing={line.origin?.source === "a_chiffrer"}
                estimated={line.origin?.estimated ?? false}
                assujettiTva={draft.assujettiTva}
                otherVat={rates.length > 1 && line.vatRateBp !== quoteVat}
                costCents={
                  example
                    ? undefined
                    : lineCostCents(line.unitCostCents ?? null, line.quantityMilli)
                }
                alertBp={alertBp}
                readOnly={example}
                onPress={() => setSheet({ kind: "edit", key: line.key })}
                onDuplicate={() => duplicateLine(line.key)}
                onDelete={() => removeLine(line)}
              />
            </Animated.View>
          );
        })}
      </SheetCard>

      <ExampleLock locked={example} note>
        <QuoteAdd
          onDictate={() => setDictating(true)}
          onWorks={() => setSheet({ kind: "articles" })}
          onLine={() => newLine()}
          onSection={() => setSheet({ kind: "section" })}
          onOption={() => newLine({ isOption: true })}
          extras={
            lines.length > 0
              ? SETTINGS.filter((setting) => quoteSettingValue(setting, terms) === null)
              : []
          }
          onExtra={(setting) => setSheet({ kind: "setting", setting })}
          onTemplates={() => setSheet({ kind: "sources" })}
          onCall={conversation && !calling ? () => setCalling(true) : undefined}
          onArrange={
            lines.length > 1
              ? () => {
                  haptic.select();
                  setArranging(true);
                }
              : undefined
          }
        />
      </ExampleLock>
      {conversation && calling ? (
        <QuoteConversation
          chantierId={chantierId}
          assujettiTva={draft.assujettiTva}
          onStart={() => {
            camille.current = new Set();
          }}
          onLines={setCamilleLines}
          onClose={() => setCalling(false)}
        />
      ) : null}

      {forgotten.length > 0 ? (
        <QuoteForgotten
          lines={forgotten}
          onAdd={({ line }) => {
            setDismissed((current) => new Set(current).add(line.designation));
            append(
              [
                proposedLine(
                  { ...line, section: undefined, isOption: undefined, vatRateBp: defaultVat },
                  false,
                ),
              ],
              () => te.forgottenAdded(line.designation),
            );
          }}
        />
      ) : null}

      {lines.length > 0 ? (
        <FoldGroup>
          <Fold
            icon={ReceiptEuro}
            title={t.totalsTitle}
            detail={
              draft.assujettiTva
                ? t.totalDetail(formatCents(totals.totalHtCents), formatCents(vatCents))
                : t.vatExempt
            }
          >
            <View>
              {totals.discountHtCents > 0 ? (
                <>
                  <FicheRow label={te.linesTotal} value={formatCents(totals.grossHtCents)} />
                  <FicheRow
                    label={te.discountLine(
                      terms.discountPercentBp ? formatPercentBp(terms.discountPercentBp) : null,
                    )}
                    value={formatCents(-totals.discountHtCents)}
                  />
                </>
              ) : null}
              <FicheRow label={t.totalHt} value={formatCents(totals.totalHtCents)} />
              {draft.assujettiTva
                ? totals.vat.map((v) => (
                    <FicheRow
                      key={v.rateBp}
                      label={t.vatLine(formatVatRate(v.rateBp))}
                      value={formatCents(v.tvaCents)}
                    />
                  ))
                : null}
              {deposit ? (
                <FicheRow
                  label={t.depositLine(deposit.percent)}
                  value={formatCents(deposit.amountCents)}
                />
              ) : null}
              {withOptions ? (
                <FicheRow label={te.withOptions} value={formatCents(withOptions.totalTtcCents)} />
              ) : null}
            </View>
          </Fold>
          {example
            ? null
            : SETTINGS.map((setting) => {
                const value = quoteSettingValue(setting, terms);
                return value === null ? null : (
                  <FoldRow
                    key={setting}
                    icon={SETTING_ICONS[setting]}
                    title={SETTING_TITLES[setting]}
                    detail={value}
                    onPress={() => setSheet({ kind: "setting", setting })}
                  />
                );
              })}
          {example ? null : (
            <QuoteMargin
              margin={margin}
              alertBp={alertBp}
              missing={costless}
              onCosts={(costs) =>
                setLines((current) =>
                  current.map((l) => {
                    const cost = costs[l.key];
                    return cost === undefined ? l : { ...l, unitCostCents: cost, workId: null };
                  }),
                )
              }
            />
          )}
          {example ? null : (
            <FoldRow
              icon={NotebookPen}
              title={fr.proNote.title}
              detail={fr.proNote.row}
              href={`/pro-chantier/${chantierId}/note`}
            />
          )}
          {missingLogo ? (
            <FoldRow
              icon={ImageIcon}
              title={t.logo.title}
              detail={t.logo.missing}
              href="/pro-logo"
            />
          ) : null}
        </FoldGroup>
      ) : null}

      <QuoteLineSheet
        target={target}
        onClose={() => setSheet(null)}
        rates={rates}
        defaultVat={defaultVat}
        sections={sectionNames}
        works={sources.works}
        past={past}
        menao={menao}
        showCost
        onSubmit={(line, cost, next) => {
          if (!opened) return addLine(line, cost, next);
          updateLine(opened.key, line, cost);
          reviewNext();
        }}
        onAddMany={addMany}
        onDuplicate={opened && sheet?.kind === "edit" ? () => duplicateLine(opened.key) : undefined}
        onDelete={
          opened
            ? () => {
                removeLine(opened);
                reviewNext();
              }
            : undefined
        }
        onSkip={sheet?.kind === "review" ? reviewNext : undefined}
      />
      <QuoteArticlesSheet
        visible={sheet?.kind === "articles"}
        onClose={() => setSheet(null)}
        works={sources.works}
        past={past}
        menao={menao}
        onAdd={addArticles}
      />
      <QuoteSourcesSheet
        visible={sheet?.kind === "sources"}
        onClose={() => setSheet(null)}
        sources={sources}
        patron={patron}
        onReuse={reuse}
        onSaveTemplate={
          lines.length > 0
            ? async (name) => {
                const failed = await saveQuoteTemplate({
                  name,
                  lines: lines.map((l) => ({ ...withoutKey(l), ...lineCost(l) })),
                  discountPercentBp: terms.discountPercentBp,
                  note: terms.note,
                });
                if (!failed) await reloadSources();
                return failed;
              }
            : undefined
        }
        onChanged={reloadSources}
      />
      <QuoteVatSheet
        visible={sheet?.kind === "vat"}
        onClose={() => setSheet(null)}
        rates={rates}
        value={quoteVat}
        onApply={applyVat}
      />

      <QuoteSectionSheet
        visible={sheet?.kind === "section"}
        onClose={() => setSheet(null)}
        onCreate={(section) => {
          setSheet(null);
          // La feuille de la ligne monte une fois celle du nom redescendue.
          setTimeout(() => newLine({ section }), SHEET_CLOSED_MS);
        }}
      />
      <QuoteSettingSheets
        open={sheet?.kind === "setting" ? sheet.setting : null}
        onClose={() => setSheet(null)}
        terms={terms}
        onTerms={setTerms}
        totalTtcCents={totals.totalTtcCents}
        totalsWith={(trial) => quoteTotals(plain, trial)}
      />

      {/* Maquette « Dictez votre devis » : feuille au-dessus de l'éditeur. */}
      <BottomSheet
        visible={dictating}
        onClose={() => {
          setDictating(false);
          void keepDictation(dictated);
        }}
        title={t.dictation.title}
        closeLabel={t.dictation.close}
      >
        <QuoteDictation
          chantierId={chantierId}
          defaultVatBp={defaultVat}
          existing={lines}
          transcript={dictated}
          onTranscript={(text) => {
            setDictated(text);
            // Écran déjà quitté : la fin de la prise rejoint la dictée gardée.
            if (left.current) void keepDictation(text);
          }}
          onSave={keepDictation}
          onLines={applyDictation}
        />
      </BottomSheet>
    </FicheScreen>
  );
}

/** Lignes préparées ailleurs (Manon, brouillon de MENAO) : les ajouter au devis, ou les écarter. */
function Pending({
  text,
  add,
  discard,
  onAnswer,
}: {
  text: string;
  add: string;
  discard: string;
  onAnswer: (add: boolean) => void;
}) {
  return (
    <View style={styles.pending}>
      <Text style={styles.reviewText}>{text}</Text>
      <View style={styles.actions}>
        <FicheButton label={add} grow="fit" onPress={() => onAnswer(true)} />
        <FicheButton
          label={discard}
          variant="secondary"
          grow="fit"
          onPress={() => onAnswer(false)}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { opacity: 0.6 },
  footer: { gap: spacing(3) },
  blocked: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing(2),
    paddingHorizontal: spacing(3),
    paddingVertical: spacing(2.5),
    borderRadius: 14,
    backgroundColor: colors["danger-soft"],
  },
  blockedText: {
    flex: 1,
    fontFamily: font.medium,
    fontSize: 14,
    lineHeight: 19,
    color: colors.danger,
  },
  pending: {
    gap: spacing(3),
    padding: spacing(4),
    borderRadius: 20,
    backgroundColor: colors["primary-softer"],
  },
  review: {
    gap: spacing(3),
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3.5),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors["primary-softer"],
  },
  reviewOther: { backgroundColor: "#fdf8ef" },
  reviewText: { fontFamily: font.regular, fontSize: 15, lineHeight: 21, color: colors.label },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  lines: { padding: 0, gap: 0, overflow: "hidden" },
  linesHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing(3),
    minHeight: 64,
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(2.5),
  },
  linesTitle: {
    flexShrink: 1,
    fontFamily: font.display,
    fontSize: 21,
    lineHeight: 26,
    letterSpacing: -0.5,
    color: colors.foreground,
  },
  empty: {
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(5),
    borderTopWidth: 1,
    borderTopColor: colors.border,
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 22,
    color: colors["muted-foreground"],
  },
  separator: { borderTopWidth: 1, borderTopColor: colors.border },
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    minHeight: 44,
    paddingHorizontal: spacing(4),
    backgroundColor: colors.background,
  },
  sectionTitle: { flex: 1, fontFamily: font.bold, fontSize: 15, color: colors.foreground },
  sectionTotal: {
    fontFamily: font.semibold,
    fontSize: 14.5,
    color: colors.label,
    fontVariant: ["tabular-nums"],
  },
  sectionAdd: { padding: spacing(1), marginRight: -spacing(1) },
  save: { flexDirection: "row", alignItems: "center", gap: spacing(1.5) },
  saving: { fontFamily: font.medium, fontSize: 14, color: colors["muted-foreground"] },
  saveText: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
});

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("money", QuoteEditorScreen);
