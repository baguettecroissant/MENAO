import {
  allowedVatRates,
  applyVoiceLines,
  belowMarginAlert,
  blockingDraftLines,
  changeQuoteVat,
  isBlockingDraftLine,
  quoteVatBp,
  verifiedOrigin,
  formatRateBp,
  type LibraryQuoteLine,
  lineCostCents,
  lineTotalHtCents,
  paymentSchedule,
  quoteMargin,
  quoteTotals,
  formatPercentBp,
  moveItem,
  parseEuros,
  parsePercentBp,
  quoteSections,
  QUOTE_OWN_NOTE_MAX_LENGTH,
  type QuoteUnit,
  type VoiceLine,
  isExampleId,
} from "@menao/core";
import type { QuoteLineInput } from "@menao/validation";
import { router, useLocalSearchParams, usePreventRemove } from "expo-router";
import { ChevronRight, FileText, Headset, Plus, Save, Sparkles } from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { BottomSheet } from "@/components/bottom-sheet";
import {
  CardHeading,
  FicheButton,
  FicheCard,
  FicheHead,
  FicheRow,
  FicheScreen,
  FicheSkeleton,
  FicheTag,
} from "@/components/pro/fiche-kit";
import { QuoteConversation } from "@/components/pro/quote-conversation";
import { QuoteDictation } from "@/components/pro/quote-dictation";
import { QuickCard, QuickStack, QuoteSteps, SavedState } from "@/components/pro/quote-kit";
import { QuoteRetentionCard } from "@/components/pro/quote-retention";
import { LineCard } from "@/components/pro/quote-line-card";
import { LineForm } from "@/components/pro/quote-line-form";
import { fr } from "@/i18n/fr";
import { formatCents, formatDayAndTime } from "@/lib/format";
import type { LineCost } from "@/lib/library";
import {
  loadQuoteDraft,
  saveQuoteDraft,
  settleVoiceQuoteDrafts,
  type QuoteDraft,
  type QuoteTerms,
} from "@/lib/pro-quotes";
import { settleQuoteDraft } from "@/lib/quote-draft";
import { useFocusData } from "@/lib/use-focus-data";
import { Button, Notice, TextField } from "@/ui";
import { Segmented } from "@/components/segmented";
import { theme } from "@/ui/theme";
import { ExampleLock } from "@/components/examples";
import { withTeamPermission } from "@/components/team-gate";

const t = fr.proQuote;
const td = fr.proQuoteDraft;
const tv = fr.proQuote.quoteVat;
const te = fr.proQuote.elite;
/** Enregistrement automatique après une seconde sans modification (lot 111). */
const AUTOSAVE_MS = 1000;
const NO_TERMS: QuoteTerms = {
  discountPercentBp: null,
  discountAmountCents: null,
  note: null,
  retention: null,
};
const priceInput = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, useGrouping: false });
const termsPayload = (terms: QuoteTerms): QuoteTerms => ({
  discountPercentBp: terms.discountPercentBp,
  discountAmountCents: terms.discountAmountCents,
  note: terms.note?.trim() || null,
  retention: terms.retention ?? null,
});
const { colors, font, radius, spacing } = theme;
const vatLabel = (bp: number) => `${(bp / 100).toLocaleString("fr-FR")} %`;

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
/** « À vérifier » : proposée (dictée, Manon) ou préparée par MENAO et pas encore relue. */
const toReview = (l: Line) => Boolean(l.generated) || (l.origin ? !l.origin.verified : false);

/** Création ou modification du devis (F-19), une fois le brouillon chargé. */
function QuoteEditorScreen() {
  const { id, dicter } = useLocalSearchParams<{ id: string; dicter?: string }>();
  const load = useCallback(() => loadQuoteDraft(id), [id]);
  const [draft] = useFocusData(load);
  if (draft === undefined) return <FicheSkeleton title={t.barTitle} />;
  if (draft === null) {
    return (
      <FicheScreen title={t.barTitle}>
        <Notice tone="error">{fr.proChantiers.notFound}</Notice>
      </FicheScreen>
    );
  }
  return <QuoteEditor chantierId={id} draft={draft} dictate={dicter === "1"} />;
}

/**
 * Éditeur de devis (F-19), refonte « Nette » (maquette « DevisApp ») : en-tête du chantier, étapes
 * Lignes · Aperçu · Envoi, cartes « créer vite » (dictée intelligente, Manon, articles déjà
 * chiffrés), lignes typées modifiées dans l'écran, totaux en direct (calculs de @menao/core) et
 * barre du bas avec le total TTC. La base recalcule les totaux à l'enregistrement.
 */
function QuoteEditor({
  chantierId,
  draft,
  dictate = false,
}: {
  chantierId: string;
  draft: QuoteDraft;
  /** « Dicter un devis » du bouton central (lot 101) : la dictée s'ouvre d'emblée. */
  dictate?: boolean;
}) {
  const [lines, setLines] = useState<Line[]>(() =>
    draft.lines.map((line, i) => ({ ...line, ...(draft.costs?.[i] ?? {}), key: newKey() })),
  );
  const [terms, setTerms] = useState<QuoteTerms>(draft.terms ?? NO_TERMS);
  const [snapshot, setSnapshot] = useState(() =>
    JSON.stringify([
      draft.lines,
      draft.lines.map((_, i) => lineCost(draft.costs?.[i] ?? {})),
      termsPayload(draft.terms ?? NO_TERMS),
    ]),
  );
  // Remise (lot 111) : saisie en % ou en €, appliquée dès qu'elle est valide.
  const [discountMode, setDiscountMode] = useState<"percent" | "amount">(
    draft.terms?.discountAmountCents ? "amount" : "percent",
  );
  const [discountInput, setDiscountInput] = useState(() =>
    draft.terms?.discountAmountCents
      ? priceInput(draft.terms.discountAmountCents)
      : draft.terms?.discountPercentBp
        ? formatPercentBp(draft.terms.discountPercentBp)
        : "",
  );
  const [discountInvalid, setDiscountInvalid] = useState(false);
  const [failedContent, setFailedContent] = useState<string | null>(null);
  const [hasSaved, setHasSaved] = useState(draft.saved);
  // Ligne en cours de modification ; « new » : nouvelle ligne, ouverte depuis « Ajouter une
  // ligne » (sous les lignes) ou depuis « Mes articles » (sous les cartes, recherche ouverte).
  const [editing, setEditing] = useState<string | null>(null);
  const [fromArticles, setFromArticles] = useState(false);
  const [dictating, setDictating] = useState(dictate);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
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
  const [vatSheet, setVatSheet] = useState(false);
  const [vatChoice, setVatChoice] = useState(quoteVat);

  const plain = lines.map(withoutKey);
  const costs = lines.map(lineCost);
  const content = JSON.stringify([plain, costs, termsPayload(terms)]);
  const dirty = content !== snapshot;
  const unsaved = dirty || autoToSave;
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
  const lowMargin = belowMarginAlert(margin.markupBp, alertBp);
  const blocking = blockingDraftLines(lines);
  const reviewing = lines.filter(toReview).length;
  const rates = allowedVatRates(draft.assujettiTva);
  // Taux d'une nouvelle ligne : la TVA du devis (ou 0 % en franchise).
  const defaultVat = rates.includes(quoteVat) ? quoteVat : (rates.at(-1) ?? 0);

  /** Les lignes au taux du devis suivent ; celles changées à la main gardent le leur. */
  function applyVat() {
    setVatSheet(false);
    if (vatChoice === quoteVat) return;
    const result = changeQuoteVat(lines, quoteVat, vatChoice);
    setLines(result.lines);
    setQuoteVat(vatChoice);
    if (result.changed > 0) {
      setNotice(
        [
          tv.changed(result.changed, vatLabel(vatChoice)),
          result.kept > 0 ? tv.kept(result.kept) : null,
        ]
          .filter(Boolean)
          .join(" "),
      );
    }
  }
  // Acompte prévu : échéancier par défaut de l'artisan (modifiable à l'étape « Envoi »).
  const deposit = paymentSchedule(totals.totalTtcCents, draft.defaultDeposit).find(
    (tranche) => tranche.trigger === "signature",
  );
  // Exemple (ADR 0184) : le devis se lit, rien ne se modifie ni ne s'envoie.
  const example = isExampleId(chantierId);
  const conversation = draft.conversation && Platform.OS !== "web";
  const visit = draft.appointmentAt ? formatDayAndTime(draft.appointmentAt) : null;
  const meta = [draft.clientLine, visit ? t.visit(visit.day, visit.time) : null]
    .filter(Boolean)
    .join(" · ");

  // Modifications non enregistrées : confirmation avant de quitter l'éditeur (pas sur le web).
  const [leaving, setLeaving] = useState(false);
  usePreventRemove(Platform.OS !== "web" && dirty && !leaving, ({ repeat }) => {
    Alert.alert(t.leaveTitle, t.leaveText, [
      { text: t.stay, style: "cancel" },
      {
        text: t.leave,
        style: "destructive",
        onPress: () => {
          setLeaving(true);
          repeat();
        },
      },
    ]);
  });

  async function persist(auto = false): Promise<boolean> {
    const toSave = plain;
    const toSaveCosts = costs;
    const toSaveTerms = termsPayload(terms);
    const saved = JSON.stringify([toSave, toSaveCosts, toSaveTerms]);
    const failed = await saveQuoteDraft(chantierId, toSave, toSaveCosts, toSaveTerms);
    if (failed) {
      setError(failed);
      if (auto) setFailedContent(saved);
      return false;
    }
    if (auto) setError(null);
    setFailedContent(null);
    setSnapshot(saved);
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

  async function save() {
    setError(null);
    setSaving(true);
    await persist();
    setSaving(false);
  }

  /** « Suivant : aperçu » : enregistre les modifications, puis ouvre l'aperçu (F-20). */
  async function generate() {
    setError(null);
    setGenerating(true);
    const ok = unsaved ? await persist() : true;
    setGenerating(false);
    if (ok) router.push(`/pro-chantier/${chantierId}/devis/apercu`);
  }

  function upsert(key: string | null, line: QuoteLineInput, cost?: LineCost) {
    setLines((current) =>
      key === null
        ? insertInSection(current, { ...line, ...cost, key: newKey() })
        : current.map((l) =>
            l.key === key
              ? // Ligne modifiée : relue par l'artisan, son origine reste (ADR 0433).
                { ...line, ...(cost ?? lineCost(l)), origin: verifiedOrigin(l.origin), key }
              : l,
          ),
    );
    setEditing(null);
  }

  /** Ouvrage « détaillé » de la bibliothèque : ses lignes ajoutées d'un coup (ADR 0294). */
  function addMany(added: LibraryQuoteLine[]) {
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
    setEditing(null);
  }

  function addLine(articles: boolean) {
    setFromArticles(articles);
    setEditing("new");
  }

  /** Lignes proposées par Manon : la liste de l'appel en cours remplace la précédente. */
  function setCamilleLines(next: (VoiceLine | QuoteLineInput)[]) {
    const previous = camille.current;
    const added = next.map((line) => ({ ...line, key: newKey(), generated: true }));
    camille.current = new Set(added.map((line) => line.key));
    voiceUsed.current = true;
    setLines((current) => [...current.filter((l) => !previous.has(l.key)), ...added]);
    setNotice(t.conversation.updated(added.length));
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
   * place (« À vérifier »), les autres s'ajoutent à la fin.
   */
  function applyDictation(voice: VoiceLine[], removes: number[] = []) {
    const { updates, added, removed } = applyVoiceLines(lines, voice, removes);
    const changed = new Map(updates.map((u) => [u.index, u.line]));
    const dropped = new Set(removed);
    setLines((current) => [
      ...current
        .map((l, i) => {
          const next = changed.get(i);
          return next ? { ...next, key: l.key, generated: true } : l;
        })
        .filter((_, i) => !dropped.has(i)),
      ...added.map((line) => ({ ...line, key: newKey(), generated: true })),
    ]);
    setDictating(false);
    setNotice(
      added.length + updates.length
        ? t.dictation.applied(added.length, updates.length)
        : t.dictation.removedNotice(removed.length),
    );
  }

  /** Suppression d'une ligne, après confirmation (F-265, point 36). */
  function removeLine(line: Line) {
    const remove = () => setLines((current) => current.filter((l) => l.key !== line.key));
    if (Platform.OS === "web") {
      remove();
      return;
    }
    Alert.alert(t.removeTitle, t.removeText(line.designation), [
      { text: td.cancel, style: "cancel" },
      { text: t.removeConfirm, style: "destructive", onPress: remove },
    ]);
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
      ...generated.map((line) => ({ ...line, key: newKey(), generated: true })),
    ]);
    setDictating(false);
    setNotice(t.dictation.generated(generated.length));
  }

  // Enregistrement automatique (lot 111) : une seconde après la dernière modification.
  const persistRef = useRef<() => void>(() => {});
  useEffect(() => {
    persistRef.current = () => {
      if (failedContent !== content) {
        setSaving(true);
        void persist(true).finally(() => setSaving(false));
      }
    };
  });
  useEffect(() => {
    if (!dirty || saving || generating || example) return;
    if (lines.length === 0 && !hasSaved) return;
    const timer = setTimeout(() => persistRef.current(), AUTOSAVE_MS);
    return () => clearTimeout(timer);
  }, [content, dirty, saving, generating, example, lines.length, hasSaved]);

  /** Range une ligne ; à la limite d'une partie, elle entre d'abord dans la partie voisine. */
  function moveLine(key: string, direction: -1 | 1) {
    const index = lines.findIndex((l) => l.key === key);
    const line = lines[index];
    const neighbour = lines[index + direction];
    if (!line || !neighbour) return;
    const here = line.section?.trim() || undefined;
    const there = neighbour.section?.trim() || undefined;
    if (here !== there) setLines(lines.map((l) => (l.key === key ? { ...l, section: there } : l)));
    else setLines(moveItem(lines, index, index + direction));
  }

  /** Remise saisie : appliquée dès qu'elle est valide, vide = pas de remise. */
  function changeDiscount(value: string, mode: "percent" | "amount") {
    setDiscountInput(value);
    if (!value.trim()) {
      setDiscountInvalid(false);
      setTerms({ ...terms, discountPercentBp: null, discountAmountCents: null });
      return;
    }
    const parsed = mode === "percent" ? parsePercentBp(value) : parseEuros(value);
    if (parsed === null || parsed <= 0) {
      setDiscountInvalid(true);
      return;
    }
    setDiscountInvalid(false);
    setTerms({
      ...terms,
      discountPercentBp: mode === "percent" ? parsed : null,
      discountAmountCents: mode === "amount" ? parsed : null,
    });
  }

  const newLineForm = (
    <LineForm
      title={t.addLine}
      initial={null}
      sections={sectionNames}
      rates={rates}
      defaultVat={defaultVat}
      library={!example}
      startSearching={fromArticles}
      onSubmit={(next, cost) => upsert(null, next, cost)}
      onSubmitMany={addMany}
      onCancel={() => setEditing(null)}
    />
  );

  // État d'enregistrement à droite de la barre du haut.
  const saveState = unsaved ? (
    <Pressable
      role="button"
      aria-disabled={saving || example}
      disabled={saving || example}
      onPress={save}
      hitSlop={8}
      style={styles.save}
    >
      {saving ? (
        <ActivityIndicator size="small" color={colors.primary} />
      ) : (
        <Save size={16} color={colors["primary-strong"]} />
      )}
      <Text style={styles.saveText}>{t.save}</Text>
    </Pressable>
  ) : hasSaved ? (
    <SavedState />
  ) : null;

  return (
    <FicheScreen
      title={t.barTitle}
      right={saveState}
      footer={
        <View style={styles.footer}>
          <View style={styles.footerTotal}>
            <Text style={styles.footerLabel}>{t.totalTtc}</Text>
            <Text style={styles.footerAmount}>
              {lines.length ? formatCents(totals.totalTtcCents) : t.none}
            </Text>
          </View>
          <ExampleLock locked={example}>
            <FicheButton
              label={t.generate}
              tall
              onPress={generate}
              loading={generating}
              disabled={lines.length === 0 || blocking > 0 || saving}
            />
          </ExampleLock>
        </View>
      }
    >
      <FicheHead
        tags={
          <>
            <FicheTag text={t.statusDraft} tone="neutral" dot />
            {dirty ? <FicheTag text={t.statusDirty} tone="warning" /> : null}
          </>
        }
        title={draft.chantierTitle ?? t.title}
        meta={meta || null}
      />
      <QuoteSteps current="lines" />
      {error ? <Notice tone="error">{error}</Notice> : null}
      {notice ? <Notice tone="success">{notice}</Notice> : null}
      {autoBanner && lines.some((l) => l.origin) ? (
        <View style={styles.draft}>
          <Text style={styles.draftText}>{td.banner}</Text>
          <View style={styles.draftActions}>
            <Button label={td.clear} variant="secondary" onPress={clearAutoDraft} />
          </View>
        </View>
      ) : null}
      {pendingAuto && !example ? (
        <View style={styles.draft}>
          <Text style={styles.draftText}>{td.pending(pendingAuto.lines.length)}</Text>
          <View style={styles.draftActions}>
            <Button label={td.pendingAdd} onPress={() => resumeAutoDraft(true)} />
            <Button
              label={td.pendingDiscard}
              variant="secondary"
              onPress={() => resumeAutoDraft(false)}
            />
          </View>
        </View>
      ) : null}
      {blocking > 0 ? <Notice tone="info">{td.blocked(blocking)}</Notice> : null}
      {reviewing > 0 && !example ? (
        <View style={styles.draft}>
          <Text style={styles.draftText}>
            {td.reviewHint(reviewing)}
            {margin.counted < margin.lines ? ` ${td.costHint}` : ""}
          </Text>
          <View style={styles.draftActions}>
            <Button label={td.validateAll} variant="secondary" onPress={validateAll} />
          </View>
        </View>
      ) : null}
      {pendingDraft && !example ? (
        <View style={styles.draft}>
          <Text style={styles.draftText}>{t.conversation.draft(pendingDraft.length)}</Text>
          <View style={styles.draftActions}>
            <Button label={t.conversation.draftAdd} onPress={() => resumeDraft(true)} />
            <Button
              label={t.conversation.draftDiscard}
              variant="secondary"
              onPress={() => resumeDraft(false)}
            />
          </View>
        </View>
      ) : null}

      <ExampleLock locked={example} note>
        <QuickStack>
          <QuickCard
            icon={Sparkles}
            title={t.dictation.open}
            hint={t.quick.dictationHint}
            onPress={() => setDictating(true)}
          />
          {conversation ? (
            calling ? (
              <QuoteConversation
                chantierId={chantierId}
                assujettiTva={draft.assujettiTva}
                onStart={() => {
                  camille.current = new Set();
                }}
                onLines={setCamilleLines}
                onClose={() => setCalling(false)}
              />
            ) : (
              // Comprise dans les formules Premium et Ultimate : pastille d'information seule.
              <QuickCard
                icon={Headset}
                title={t.conversation.open}
                hint={t.quick.conversationHint}
                badge={t.quick.premium}
                onPress={() => setCalling(true)}
              />
            )
          ) : null}
          <QuickCard
            icon={FileText}
            title={t.quick.articles}
            hint={t.quick.articlesHint}
            tone="neutral"
            onPress={() => addLine(true)}
          />
        </QuickStack>
      </ExampleLock>
      {editing === "new" && fromArticles ? newLineForm : null}

      <ExampleLock locked={example}>
        <FicheCard padding={0} gap={0}>
          {rates.length > 1 ? (
            <Pressable
              role="button"
              aria-label={tv.open(vatLabel(quoteVat))}
              onPress={() => {
                setVatChoice(quoteVat);
                setVatSheet(true);
              }}
              style={({ pressed }) => [styles.vatRow, pressed && styles.addPressed]}
            >
              <View style={styles.vatText}>
                <Text style={styles.vatTitle}>{tv.title}</Text>
                {tv.options[quoteVat] ? (
                  <Text style={styles.count}>{tv.options[quoteVat].title}</Text>
                ) : null}
              </View>
              <Text style={styles.vatTitle}>{vatLabel(quoteVat)}</Text>
              <ChevronRight size={18} color={colors["muted-foreground"]} />
            </Pressable>
          ) : null}
          <View style={styles.linesHead}>
            <CardHeading
              title={t.lines}
              size={20}
              right={<Text style={styles.count}>{t.lineCount(lines.length)}</Text>}
            />
          </View>
          {lines.map((line, index) => {
            const section = sections.find((s) => s.indexes[0] === index && s.title);
            return (
              <View key={line.key} style={index > 0 && styles.separator}>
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
                  </View>
                ) : null}
                {editing === line.key ? (
                  <View style={styles.inset}>
                    <LineForm
                      title={t.editLine}
                      sections={sectionNames}
                      initial={line}
                      initialCost={lineCost(line)}
                      rates={rates}
                      defaultVat={defaultVat}
                      library={!example}
                      onSubmit={(next, cost) => upsert(line.key, next, cost)}
                      onSubmitMany={addMany}
                      onCancel={() => setEditing(null)}
                    />
                  </View>
                ) : (
                  <LineCard
                    line={line}
                    generated={toReview(line)}
                    source={line.origin ? td.sources[line.origin.source] : null}
                    sourceMissing={line.origin?.source === "a_chiffrer"}
                    estimated={line.origin?.estimated ?? false}
                    assujettiTva={draft.assujettiTva}
                    otherVat={rates.length > 1 && line.vatRateBp !== quoteVat}
                    costCents={
                      example
                        ? undefined
                        : lineCostCents(line.unitCostCents ?? null, line.quantityMilli)
                    }
                    onEdit={() => setEditing(line.key)}
                    onDelete={() => removeLine(line)}
                    onMoveUp={!example && index > 0 ? () => moveLine(line.key, -1) : undefined}
                    onMoveDown={
                      !example && index < lines.length - 1 ? () => moveLine(line.key, 1) : undefined
                    }
                  />
                )}
              </View>
            );
          })}
          <View style={[styles.inset, styles.addBox]}>
            {editing === "new" && !fromArticles ? (
              newLineForm
            ) : (
              <Pressable
                role="button"
                onPress={() => addLine(false)}
                style={({ pressed }) => [styles.add, pressed && styles.addPressed]}
              >
                <Plus size={18} color={colors["primary-strong"]} strokeWidth={2.4} />
                <Text style={styles.addText}>{t.addManual}</Text>
              </Pressable>
            )}
          </View>
        </FicheCard>
      </ExampleLock>

      {lines.length ? (
        <FicheCard padding={4.5} gap={1}>
          <Text style={styles.eyebrow}>{t.totalsTitle}</Text>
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
          {draft.assujettiTva ? (
            totals.vat.map((v) => (
              <FicheRow
                key={v.rateBp}
                label={t.vatLine(vatLabel(v.rateBp))}
                value={formatCents(v.tvaCents)}
              />
            ))
          ) : (
            <Text style={styles.small}>{t.vatExempt}</Text>
          )}
          {deposit ? (
            <FicheRow
              label={t.depositLine(deposit.percent)}
              value={formatCents(deposit.amountCents)}
            />
          ) : null}
          {withOptions ? (
            <FicheRow label={te.withOptions} value={formatCents(withOptions.totalTtcCents)} />
          ) : null}
        </FicheCard>
      ) : null}
      {lines.length > 0 && !example ? (
        // Remise et note du devis (lot 111).
        <FicheCard padding={4.5} gap={2}>
          <Text style={styles.eyebrow}>{te.discount}</Text>
          <Segmented
            label={te.discount}
            options={[
              { value: "percent" as const, label: te.discountPercent },
              { value: "amount" as const, label: te.discountAmount },
            ]}
            value={discountMode}
            onChange={(mode) => {
              setDiscountMode(mode);
              changeDiscount(discountInput, mode);
            }}
          />
          <TextField
            label={discountMode === "percent" ? te.discountPercent : te.discountAmount}
            value={discountInput}
            onChangeText={(value) => changeDiscount(value, discountMode)}
            keyboardType="decimal-pad"
            placeholder={discountMode === "percent" ? "5" : "0,00"}
            error={discountInvalid ? te.discountInvalid : undefined}
          />
          <TextField
            label={te.note}
            value={terms.note ?? ""}
            onChangeText={(value) => setTerms({ ...terms, note: value || null })}
            maxLength={QUOTE_OWN_NOTE_MAX_LENGTH}
            multiline
            hint={te.noteHint}
          />
        </FicheCard>
      ) : null}
      {lines.length > 0 && !example ? (
        // Retenue de garantie (F-299, lot 114, ADR 0492).
        <QuoteRetentionCard
          value={terms.retention ?? null}
          totalTtcCents={totals.totalTtcCents}
          onChange={(retention) => setTerms({ ...terms, retention })}
        />
      ) : null}
      {lines.length > 0 && !example ? (
        // « Votre marge » (ADR 0294) : pour l'artisan seul, sur les lignes au coût connu.
        <FicheCard padding={4.5} gap={1.5}>
          <View style={styles.marginHead}>
            <Text style={styles.eyebrow}>{t.library.marginTitle}</Text>
            <Text style={styles.small}>{t.library.private}</Text>
          </View>
          {margin.marginCents === null || margin.markupBp === null ? (
            <Text style={styles.small}>{t.library.none}</Text>
          ) : (
            <>
              <View style={styles.marginValue}>
                <Text style={styles.marginAmount}>{formatCents(margin.marginCents)}</Text>
                <Text
                  style={[
                    styles.marginRate,
                    (margin.markupBp < 0 || lowMargin) && styles.marginRateLow,
                  ]}
                >
                  {formatRateBp(margin.markupBp)}
                </Text>
              </View>
              <Text style={styles.small}>
                {t.library.counted(margin.counted, margin.lines)}
                {alertBp !== null ? ` ${t.library.threshold(formatRateBp(alertBp))}` : ""}
              </Text>
              {lowMargin && alertBp !== null ? (
                <Notice tone="info">
                  {t.library.below(formatRateBp(margin.markupBp), formatRateBp(alertBp))}
                </Notice>
              ) : null}
            </>
          )}
        </FicheCard>
      ) : null}

      {/* Maquette du lot 95 : « Changer le taux pour tout le devis ». */}
      <BottomSheet
        visible={vatSheet}
        onClose={() => setVatSheet(false)}
        title={tv.title}
        closeLabel={tv.close}
      >
        <Text style={styles.count}>{tv.sheetText}</Text>
        <View role="radiogroup" aria-label={tv.title}>
          {[...rates].reverse().map((rate) => {
            const option = tv.options[rate];
            const on = vatChoice === rate;
            return (
              <Pressable
                key={rate}
                role="radio"
                aria-checked={on}
                onPress={() => setVatChoice(rate)}
                style={styles.vatOption}
              >
                <View style={[styles.radio, on && styles.radioOn]}>
                  {on ? <View style={styles.radioDot} /> : null}
                </View>
                <View style={styles.vatText}>
                  <Text style={styles.vatTitle}>
                    {option ? `${vatLabel(rate)} · ${option.title}` : vatLabel(rate)}
                  </Text>
                  {option ? <Text style={styles.count}>{option.text}</Text> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
        <Button label={tv.apply} onPress={applyVat} />
      </BottomSheet>

      {/* Maquette « Dictez votre devis » : feuille au-dessus de l'éditeur. */}
      <BottomSheet
        visible={dictating}
        onClose={() => setDictating(false)}
        title={t.dictation.title}
        closeLabel={t.dictation.close}
      >
        <QuoteDictation
          chantierId={chantierId}
          defaultVatBp={defaultVat}
          existing={lines}
          onLines={applyDictation}
        />
      </BottomSheet>
    </FicheScreen>
  );
}

/** Nouvelle ligne : à la fin de sa partie si elle existe, sinon à la fin du devis. */
function insertInSection<L extends { section?: string }>(lines: readonly L[], line: L): L[] {
  const section = line.section?.trim();
  if (!section) return [...lines, line];
  let at = -1;
  lines.forEach((l, i) => {
    if (l.section?.trim() === section) at = i;
  });
  return at < 0 ? [...lines, line] : [...lines.slice(0, at + 1), line, ...lines.slice(at + 1)];
}

const styles = StyleSheet.create({
  sectionHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(2),
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(2),
    backgroundColor: colors.background,
  },
  sectionTitle: { flex: 1, fontFamily: font.bold, fontSize: 14, color: colors.foreground },
  sectionTotal: {
    fontFamily: font.semibold,
    fontSize: 14,
    color: colors.label,
    fontVariant: ["tabular-nums"],
  },
  marginHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  marginValue: { flexDirection: "row", alignItems: "baseline", gap: spacing(2) },
  marginAmount: {
    fontFamily: font.display,
    fontSize: 22,
    color: colors.foreground,
    fontVariant: ["tabular-nums"],
  },
  marginRate: { fontFamily: font.semibold, fontSize: 15, color: colors.success },
  marginRateLow: { color: colors.danger },
  save: { flexDirection: "row", alignItems: "center", gap: spacing(1.5) },
  saveText: { fontFamily: font.semibold, fontSize: 13, color: colors["primary-strong"] },
  footer: { flexDirection: "row", alignItems: "center", gap: spacing(3.5) },
  footerTotal: { flex: 1 },
  footerLabel: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  footerAmount: {
    fontFamily: font.display,
    fontSize: 24,
    letterSpacing: -0.5,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  linesHead: { paddingHorizontal: spacing(4), paddingTop: spacing(4.5), paddingBottom: spacing(1) },
  vatRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    paddingHorizontal: spacing(4),
    paddingVertical: spacing(3.5),
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  vatText: { flex: 1, gap: 2 },
  vatTitle: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  vatOption: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing(3),
    paddingVertical: spacing(3.5),
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  radio: {
    width: 22,
    height: 22,
    marginTop: 1,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors["border-strong"],
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: { borderColor: colors.primary },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  count: { fontFamily: font.regular, fontSize: 14, color: colors["muted-foreground"] },
  separator: { borderTopWidth: 1, borderTopColor: colors.border },
  inset: { padding: spacing(4) },
  addBox: { borderTopWidth: 1, borderTopColor: colors.border, paddingVertical: spacing(3.5) },
  add: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing(2),
    height: 48,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors["border-strong"],
  },
  addPressed: { backgroundColor: colors["primary-softer"] },
  addText: { fontFamily: font.semibold, fontSize: 15, color: colors["primary-strong"] },
  eyebrow: {
    fontFamily: font.bold,
    fontSize: 13,
    letterSpacing: 0.5,
    color: colors["muted-foreground"],
    paddingBottom: spacing(1),
  },
  small: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  draft: {
    gap: spacing(3),
    padding: spacing(4),
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.primary,
    backgroundColor: colors["primary-softer"],
  },
  draftText: { fontFamily: font.regular, fontSize: 14, color: colors["primary-strong"] },
  draftActions: { gap: spacing(2) },
});

// Réservé selon la place dans l'entreprise (ADR 0241).
export default withTeamPermission("money", QuoteEditorScreen);
