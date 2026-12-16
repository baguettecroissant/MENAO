"use client";

import {
  DEFAULT_UNIT,
  QUOTE_LINE_TYPES,
  QUOTE_UNITS,
  allowedVatRates,
  applyVoiceLines,
  changeQuoteVat,
  quoteVatBp,
  belowMarginAlert,
  blockingDraftLines,
  isBlockingDraftLine,
  formatQuantity,
  formatRateBp,
  lineCostCents,
  markupRateBp,
  quoteMargin,
  lineTotalHtCents,
  lineTtcCents,
  parseEuros,
  parseQuantity,
  quoteTotals,
  verifiedOrigin,
  QUOTE_SECTION_MAX_LENGTH,
  QUOTE_UNIT_LABEL_MAX_LENGTH,
  forgottenLines,
  formatPercentBp,
  moveItem,
  quoteSections,
  type PastQuote,
  type DraftLine,
  type LineOrigin,
  type QuoteLineType,
  type QuoteUnit,
  type VoiceLine,
} from "@menao/core";
import { quoteLineFormSchema, type QuoteLineInput } from "@menao/validation";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Copy,
  GripVertical,
  Layers,
  CircleAlert,
  EyeOff,
  Euro,
  Headset,
  Pencil,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition } from "react";
import { Drawer } from "@/components/drawer";
import { Alert, Button, FieldError, Hint, Select, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  type LibrarySearchResult,
  saveQuoteDraft,
  searchLibraryWorks,
  searchPreviousLines,
  settleQuoteDraft,
  settleVoiceQuoteDrafts,
  type PreviousLine,
} from "@/lib/artisan/quote-actions";
import { tenderLinesForQuote } from "@/lib/artisan/tender-actions";
import { QuoteConversation } from "./quote-conversation";
import {
  ForgottenPanel,
  NO_TERMS,
  NewSectionForm,
  SectionHeader,
  TemplatesPanel,
  TermsCard,
  hasTerms,
  type QuoteTerms,
} from "./quote-editor-elite";
import { RetentionCard } from "./quote-retention-card";
import { QuoteDictation } from "./quote-dictation";

const t = fr.pro.quote;
const td = fr.pro.quoteDraft;
const te = fr.pro.quote.elite;
/** Gestes que « Annuler » sait défaire (maquette du lot 111). */
const UNDO_MAX = 20;
/** Enregistrement automatique après une seconde sans modification. */
const AUTOSAVE_MS = 1000;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);
const vatLabel = (bp: number) => `${(bp / 100).toLocaleString("fr-FR")} %`;
const priceInput = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, useGrouping: false });

/**
 * Coût privé d'une ligne (bibliothèque d'ouvrages, ADR 0294) et origine d'une ligne du brouillon
 * préparé par MENAO (ADR 0433) : jamais montrés au client.
 */
type LineCost = { unitCostCents: number | null; workId: string | null; origin?: LineOrigin | null };

/** `generated` : ligne proposée par la dictée, à vérifier (non enregistré). */
type Line = QuoteLineInput & { key: string; generated?: boolean } & Partial<LineCost>;

const lineCost = (l: Line): LineCost => ({
  unitCostCents: l.unitCostCents ?? null,
  workId: l.workId ?? null,
  origin: l.origin ?? null,
});

/** Ligne encore « À vérifier » : proposée (dictée, Manon) ou préparée par MENAO et pas relue. */
const toReview = (l: Line) => Boolean(l.generated) || (l.origin ? !l.origin.verified : false);

const withoutKey = (l: QuoteLineInput): QuoteLineInput => ({
  type: l.type,
  designation: l.designation,
  description: l.description,
  quantityMilli: l.quantityMilli,
  unit: l.unit,
  unitPriceHtCents: l.unitPriceHtCents,
  vatRateBp: l.vatRateBp,
  // Lot 111 : seulement quand ils servent, pour qu'un devis ordinaire garde la même forme.
  ...(l.section?.trim() ? { section: l.section.trim() } : {}),
  ...(l.isOption ? { isOption: true } : {}),
  ...(l.unitLabel?.trim() ? { unitLabel: l.unitLabel.trim() } : {}),
});

/** Nouvelle ligne : à la fin de sa partie si la partie existe, sinon à la fin du devis. */
function insertInSection<L extends { section?: string }>(lines: readonly L[], line: L): L[] {
  const section = line.section?.trim();
  if (!section) return [...lines, line];
  let at = -1;
  lines.forEach((l, i) => {
    if (l.section?.trim() === section) at = i;
  });
  return at < 0 ? [...lines, line] : [...lines.slice(0, at + 1), line, ...lines.slice(at + 1)];
}

const forgottenItem = (f: {
  key: string;
  line: { designation: string };
  count: number;
  of: number;
}) => ({
  key: f.key,
  designation: f.line.designation,
  count: f.count,
  of: f.of,
});

/**
 * Contenu enregistrable de l'éditeur (lignes et coûts), sous une forme comparable : sert à savoir
 * s'il reste des modifications, et au mode appli (ADR 0411) pour savoir si des données fraîches
 * diffèrent de ce qui est affiché.
 */
export function editorContent(
  lines: readonly QuoteLineInput[],
  costs: readonly (Partial<LineCost> | null | undefined)[],
  terms?: QuoteTerms | null,
): string {
  return JSON.stringify([
    lines.map(withoutKey),
    lines.map((_, i) => ({
      unitCostCents: costs[i]?.unitCostCents ?? null,
      workId: costs[i]?.workId ?? null,
      origin: costs[i]?.origin ?? null,
    })),
    // Remise et note (lot 111) : seulement quand il y en a, sinon même contenu qu'avant.
    ...(terms && hasTerms(terms) ? [termsPayload(terms)] : []),
    // Retenue de garantie (lot 114) : seulement quand elle est mise.
    ...(terms?.retention ? [{ retention: terms.retention }] : []),
  ]);
}

/** Remise et note telles qu'envoyées au serveur (note vide = pas de note). */
function termsPayload(terms: QuoteTerms): QuoteTerms {
  return {
    discountPercentBp: terms.discountPercentBp,
    discountAmountCents: terms.discountAmountCents,
    note: terms.note?.trim() || null,
    ...(terms.retention !== undefined ? { retention: terms.retention } : {}),
  };
}

/**
 * Éditeur de devis (F-19), maquettes « Vue d'une génération de devis » : lignes typées, ajout et
 * modification dans la page, totaux en direct (calculs de @menao/core), statut d'enregistrement
 * (Brouillon, Modifications apportées, Enregistré et à jour). La base recalcule à l'enregistrement.
 */
export function QuoteEditor({
  chantierId,
  initialLines,
  saved,
  assujettiTva,
  savedDictation,
  conversation = false,
  voiceDraft = null,
  tenders = [],
  initialCosts = [],
  margin = null,
  requestId = null,
  autoDraft = null,
  fromAutoDraft = false,
  clientFirstName = null,
  proposedVatBp = null,
  initialTerms = NO_TERMS,
  pastQuotes = [],
  templates = false,
  onStateChange,
  onSaved,
  onPreview,
}: {
  chantierId: string;
  initialLines: QuoteLineInput[];
  /** Un brouillon existe déjà en base. */
  saved: boolean;
  /** Dictée sauvegardée pour ce chantier (F-19). */
  savedDictation: string | null;
  assujettiTva: boolean;
  /** « Dicter avec Manon » inclus dans la formule (ADR 0234). */
  conversation?: boolean;
  /** Lignes d'un appel précédent avec Manon, pas encore reprises ni écartées. */
  voiceDraft?: QuoteLineInput[] | null;
  /** Appels d'offres chiffrés de l'entreprise, à reprendre dans le devis (ADR 0289). */
  tenders?: readonly { id: string; name: string }[];
  /** Coût privé de chaque ligne enregistrée, dans l'ordre (ADR 0294). */
  initialCosts?: readonly (LineCost | null)[];
  /** Marge affichée (patron et chef d'équipe) et seuil d'alerte facultatif ; null : masquée. */
  margin?: { alertBp: number | null } | null;
  /** Demande du chantier : son brouillon préparé par MENAO (F-235, ADR 0433). */
  requestId?: string | null;
  /** Brouillon de MENAO arrivé alors qu'un devis est déjà enregistré : à ajouter ou écarter. */
  autoDraft?: DraftLine[] | null;
  /** L'éditeur s'ouvre sur le brouillon de MENAO (pas encore de devis enregistré). */
  fromAutoDraft?: boolean;
  /** Prénom du client, pour le bandeau du brouillon. */
  clientFirstName?: string | null;
  /** TVA proposée par « Mes réglages de devis » (F-236) ; null : aucun taux proposé. */
  proposedVatBp?: number | null;
  /** Remise et note du brouillon enregistré (lot 111). */
  initialTerms?: QuoteTerms;
  /** Lignes des derniers devis envoyés, pour les « Oublis possibles » (lot 111). */
  pastQuotes?: readonly (PastQuote & { lines: readonly QuoteLineInput[] })[];
  /** Patron : ses modèles de devis (lot 111, ADR 0466). */
  templates?: boolean;
  /** Contenu affiché et modifications en cours, à chaque changement (mode appli, ADR 0411). */
  onStateChange?: (state: { dirty: boolean; content: string }) => void;
  /** Brouillon enregistré : les autres écrans en cache se relisent. */
  onSaved?: () => void;
  /** Ouvre l'aperçu (par défaut, page du serveur) ; mode appli : écran du navigateur (ADR 0416). */
  onPreview?: (href: string) => void;
}) {
  const counter = useRef(initialLines.length);
  const [lines, setLines] = useState<Line[]>(() =>
    initialLines.map((line, i) => ({ ...line, ...(initialCosts[i] ?? {}), key: `l${i}` })),
  );
  const [terms, setTerms] = useState<QuoteTerms>(initialTerms);
  const [snapshot, setSnapshot] = useState(() =>
    editorContent(initialLines, initialCosts, initialTerms),
  );
  // Lot 111 : partie en cours de création, ligne d'une partie ou option à ajouter, tiroir des
  // modèles, oublis écartés, gestes à défaire, enregistrement automatique.
  const [newSection, setNewSection] = useState(false);
  const [addPreset, setAddPreset] = useState<{ section?: string; isOption?: boolean } | null>(null);
  const [reusing, setReusing] = useState(false);
  const [dismissed, setDismissed] = useState<Set<string>>(() => new Set());
  const [history, setHistory] = useState<{ lines: Line[]; terms: QuoteTerms }[]>([]);
  const undoing = useRef(false);
  const last = useRef<{ lines: Line[]; terms: QuoteTerms; content: string; at: number } | null>(
    null,
  );
  // Contenu dont l'enregistrement automatique a échoué : pas de nouvel essai tant qu'il ne change pas.
  const [failedContent, setFailedContent] = useState<string | null>(null);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [hasSaved, setHasSaved] = useState(saved);
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dictating, setDictating] = useState(false);
  const [pending, startTransition] = useTransition();
  const [generating, startGenerating] = useTransition();
  const router = useRouter();
  // Ligne à remettre sous les yeux après validation (le formulaire se referme).
  const [reveal, setReveal] = useState<{ key: string } | null>(null);
  // Devis avec Manon (ADR 0234) : lignes de l'appel en cours, remplacées à chaque proposition ;
  // brouillon à clore dès que le devis est enregistré.
  const camille = useRef<Set<string>>(new Set());
  const voiceUsed = useRef(false);
  const [pendingDraft, setPendingDraft] = useState(voiceDraft?.length ? voiceDraft : null);
  const [tenderId, setTenderId] = useState(tenders[0]?.id ?? "");
  // Brouillon préparé par MENAO (ADR 0433) : repris à l'enregistrement, ou écarté.
  const autoUsed = useRef(fromAutoDraft);
  const [autoBanner, setAutoBanner] = useState(fromAutoDraft);
  const [pendingAuto, setPendingAuto] = useState(autoDraft?.length ? autoDraft : null);
  // Brouillon ouvert tel quel : pas encore enregistré, il doit pouvoir l'être sans retouche. Ce
  // n'est pas une modification à perdre (il reste prêt en base), d'où un état à part de `dirty`.
  const [autoToSave, setAutoToSave] = useState(fromAutoDraft);
  // « D'où vient la ligne » : ligne inspectée.
  const [inspecting, setInspecting] = useState<string | null>(null);
  // « TVA du devis » (F-236, lot 95) : taux de tout le devis ; une ligne peut en garder un autre.
  const [quoteVat, setQuoteVat] = useState(() =>
    quoteVatBp(initialLines, allowedVatRates(assujettiTva), proposedVatBp),
  );
  const [vatUndo, setVatUndo] = useState<{
    lines: Line[];
    vat: number;
    to: number;
    changed: number;
    kept: number;
    content: string;
  } | null>(null);

  // Ligne supprimée (F-265, point 36) : « Annuler » la remet à sa place.
  const [removed, setRemoved] = useState<{ line: Line; index: number; content: string } | null>(
    null,
  );

  const plain: QuoteLineInput[] = lines.map(withoutKey);
  const costs: LineCost[] = lines.map(lineCost);
  const content = editorContent(plain, costs, terms);
  const dirty = content !== snapshot;
  const autoError = failedContent === content;
  const unsaved = dirty || autoToSave;
  const discount = {
    percentBp: terms.discountPercentBp ?? undefined,
    amountCents: terms.discountAmountCents ?? undefined,
  };
  const totals = quoteTotals(plain, discount);
  const hasOptions = plain.some((l) => l.isOption);
  const withOptions = hasOptions
    ? quoteTotals(
        plain.map((l) => ({ ...l, isOption: false })),
        discount,
      )
    : null;
  const marginOf = quoteMargin(
    lines.map((l) => ({
      totalHtCents: lineTotalHtCents(l.quantityMilli, l.unitPriceHtCents),
      costCents: lineCostCents(l.unitCostCents ?? null, l.quantityMilli),
      isOption: l.isOption,
    })),
    totals.discountHtCents,
  );
  const sections = quoteSections(plain);
  const sectionNames = [...new Set(plain.map((l) => l.section).filter((v): v is string => !!v))];
  // Brouillon d'avant le lot 111 : les parties du brouillon de MENAO restent en intertitres.
  const legacyGroups = sectionNames.length === 0;
  const forgotten = forgottenLines(plain, pastQuotes)
    .map((f) => ({ ...f, key: f.line.designation }))
    .filter((f) => !dismissed.has(f.key));
  const blocking = blockingDraftLines(lines);
  const reviewing = lines.filter(toReview).length;
  const inspected = lines.find((l) => l.key === inspecting && l.origin) ?? null;
  const showMargin = margin !== null && lines.length > 0;
  /** « Ajouter leur coût » : ouvre la première ligne dont le coût manque. */
  const addCost = () => {
    const first = lines.find(
      (l) => lineCostCents(l.unitCostCents ?? null, l.quantityMilli) === null,
    );
    if (first) {
      setEditing(first.key);
      document.getElementById(`ligne-${first.key}`)?.scrollIntoView({ block: "center" });
    }
  };
  const rates = allowedVatRates(assujettiTva);
  // Taux d'une nouvelle ligne : la TVA du devis (ou 0 % en franchise).
  const defaultVat = rates.includes(quoteVat) ? quoteVat : (rates.at(-1) ?? 0);
  // « Annuler » reste proposé tant que rien d'autre n'a changé depuis.
  const undoShown = vatUndo !== null && vatUndo.content === content;
  const removedShown = removed !== null && removed.content === content;

  /** Change la TVA du devis : les lignes à ce taux suivent, les autres gardent le leur. */
  function changeVat(to: number) {
    if (to === quoteVat) return;
    const result = changeQuoteVat(lines, quoteVat, to);
    setVatUndo(
      result.changed > 0
        ? {
            lines,
            vat: quoteVat,
            to,
            changed: result.changed,
            kept: result.kept,
            content: editorContent(result.lines.map(withoutKey), result.lines.map(lineCost)),
          }
        : null,
    );
    setLines(result.lines);
    setQuoteVat(to);
  }

  function undoVat() {
    if (!vatUndo) return;
    setLines(vatUndo.lines);
    setQuoteVat(vatUndo.vat);
    setVatUndo(null);
  }
  const status = dirty ? "dirty" : hasSaved ? "saved" : "draft";

  useEffect(() => {
    if (reveal) document.getElementById(`ligne-${reveal.key}`)?.scrollIntoView({ block: "center" });
  }, [reveal]);

  useEffect(() => {
    onStateChange?.({ dirty, content });
  }, [dirty, content, onStateChange]);

  // « Annuler » (lot 111) : l'état d'avant chaque modification est gardé ; les frappes rapprochées
  // (moins d'une seconde) comptent pour un seul geste.
  useEffect(() => {
    const now = Date.now();
    const previous = last.current;
    if (previous && previous.content !== content) {
      if (undoing.current) undoing.current = false;
      else if (now - previous.at > AUTOSAVE_MS || history.length === 0) {
        setHistory((h) => [
          ...h.slice(-(UNDO_MAX - 1)),
          { lines: previous.lines, terms: previous.terms },
        ]);
      }
    }
    if (!previous || previous.content !== content)
      last.current = { lines, terms, content, at: now };
  }, [content, lines, terms, history.length]);

  // Enregistrement automatique (lot 111) : une seconde après la dernière modification.
  const saveRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (!dirty || pending || generating) return;
    if (lines.length === 0 && !hasSaved) return;
    const timer = window.setTimeout(() => saveRef.current(), AUTOSAVE_MS);
    return () => window.clearTimeout(timer);
  }, [content, dirty, pending, generating, lines.length, hasSaved]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  function save(auto = false) {
    if (!auto) setError(null);
    const toSave = plain;
    const toSaveCosts = costs;
    const toSaveTerms = termsPayload(terms);
    startTransition(async () => {
      const result = await saveQuoteDraft(
        chantierId,
        toSave,
        toSaveCosts,
        toSaveTerms,
        toSaveTerms.retention,
      );
      if (result.ok) {
        setSnapshot(editorContent(toSave, toSaveCosts, toSaveTerms));
        setHasSaved(true);
        setAutoToSave(false);
        setFailedContent(null);
        if (auto) setError(null);
        settleVoiceDraft();
        settleAutoDraft();
        onSaved?.();
      } else {
        setError(result.error);
        if (auto) setFailedContent(editorContent(toSave, toSaveCosts, toSaveTerms));
      }
    });
  }

  function undo() {
    const previous = history.at(-1);
    if (!previous) return;
    undoing.current = true;
    setHistory((h) => h.slice(0, -1));
    setLines(previous.lines);
    setTerms(previous.terms);
  }

  /** « Générer le devis » : enregistre les modifications, puis ouvre l'aperçu (F-20). */
  function generate() {
    setError(null);
    const toSave = plain;
    const toSaveCosts = costs;
    const toSaveTerms = termsPayload(terms);
    startGenerating(async () => {
      if (unsaved) {
        const result = await saveQuoteDraft(
          chantierId,
          toSave,
          toSaveCosts,
          toSaveTerms,
          toSaveTerms.retention,
        );
        if (!result.ok) {
          setError(result.error);
          return;
        }
        setSnapshot(editorContent(toSave, toSaveCosts, toSaveTerms));
        setHasSaved(true);
        setAutoToSave(false);
        settleVoiceDraft();
        settleAutoDraft();
        onSaved?.();
      }
      const href = `/pro/chantiers/${chantierId}/devis/apercu`;
      if (onPreview) onPreview(href);
      else router.push(href as Route);
    });
  }

  function addGenerated(generated: QuoteLineInput[]) {
    const added = generated.map((line) => ({
      ...line,
      key: `l${counter.current++}`,
      generated: true,
    }));
    setLines((current) => [...current, ...added]);
    setDictating(false);
    setNotice(t.dictation.generated(added.length));
    if (added[0]) setReveal({ key: added[0].key });
  }

  /**
   * Lignes de la dictée (F-265) : celles qui modifient une ligne du devis la remplacent à sa
   * place (« À vérifier »), les autres s'ajoutent à la fin.
   */
  function applyDictation(voice: VoiceLine[], removes: number[] = []) {
    const { updates, added, removed } = applyVoiceLines(lines, voice, removes);
    const dropped = new Set(removed);
    const changed = new Map(updates.map((u) => [u.index, u.line]));
    const appended = added.map((line) => ({
      ...line,
      key: `l${counter.current++}`,
      generated: true,
    }));
    setLines((current) => [
      ...current
        .map((l, i) => {
          const next = changed.get(i);
          return next ? { ...next, key: l.key, generated: true } : l;
        })
        .filter((_, i) => !dropped.has(i)),
      ...appended,
    ]);
    setDictating(false);
    setNotice(
      appended.length + updates.length
        ? t.dictation.applied(appended.length, updates.length)
        : t.dictation.removedNotice(removed.length),
    );
    const first = updates[0] ? lines[updates[0].index] : appended[0];
    if (first) setReveal({ key: first.key });
  }

  /** Postes chiffrés d'un DPGF (ADR 0289), ajoutés en lignes à relire. */
  function addTender() {
    if (!tenderId) return;
    startGenerating(async () => {
      const result = await tenderLinesForQuote(tenderId, lines.length);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      if (result.lines.length === 0) {
        setNotice(t.fromTender.none);
        return;
      }
      addGenerated(result.lines.map((line) => ({ ...line, description: line.description ?? "" })));
      setNotice(t.fromTender.added(result.lines.length, result.skipped, result.truncated));
    });
  }

  /** Lignes proposées par Manon : la liste de l'appel en cours remplace la précédente. */
  function setCamilleLines(next: QuoteLineInput[]) {
    const previous = camille.current;
    const added = next.map((line) => ({
      ...line,
      key: `l${counter.current++}`,
      generated: true,
    }));
    camille.current = new Set(added.map((line) => line.key));
    voiceUsed.current = true;
    setLines((current) => [...current.filter((l) => !previous.has(l.key)), ...added]);
    setNotice(t.conversation.updated(added.length));
    const last = added.at(-1);
    if (last) setReveal({ key: last.key });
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

  function settleVoiceDraft() {
    if (!voiceUsed.current) return;
    voiceUsed.current = false;
    void settleVoiceQuoteDrafts(chantierId);
  }

  /** Brouillon de MENAO repris dans le devis enregistré. */
  function settleAutoDraft() {
    if (!autoUsed.current || !requestId) return;
    autoUsed.current = false;
    void settleQuoteDraft(requestId);
  }

  /** « Tout effacer » : les lignes du brouillon de MENAO disparaissent, le brouillon est écarté. */
  function clearAutoDraft() {
    if (!window.confirm(td.clearConfirm)) return;
    setLines((current) => current.filter((l) => !l.origin));
    setAutoBanner(false);
    setAutoToSave(false);
    setInspecting(null);
    autoUsed.current = false;
    if (requestId) void settleQuoteDraft(requestId);
  }

  /** Brouillon de MENAO arrivé après un devis enregistré : ajouté au devis, ou écarté. */
  function resumeAutoDraft(add: boolean) {
    if (add && pendingAuto) {
      const added = pendingAuto.map((l) => ({
        type: l.type,
        designation: l.designation,
        description: l.description,
        quantityMilli: l.quantityMilli,
        unit: l.unit,
        unitPriceHtCents: l.unitPriceHtCents,
        vatRateBp: l.vatRateBp,
        unitCostCents: l.unitCostCents,
        workId: l.workId,
        origin: l.origin,
        key: `l${counter.current++}`,
      }));
      setLines((current) => [...current, ...added]);
      autoUsed.current = true;
      if (added[0]) setReveal({ key: added[0].key });
    } else if (requestId) {
      void settleQuoteDraft(requestId);
    }
    setPendingAuto(null);
  }

  /** Supprime une ligne ; « Annuler » reste proposé tant que rien d'autre n'a changé. */
  function removeLine(key: string) {
    const index = lines.findIndex((l) => l.key === key);
    const line = lines[index];
    if (!line) return;
    const next = lines.filter((l) => l.key !== key);
    setLines(next);
    setRemoved({ line, index, content: editorContent(next.map(withoutKey), next.map(lineCost)) });
    if (inspecting === key) setInspecting(null);
  }

  function undoRemove() {
    if (!removed) return;
    const { line, index } = removed;
    setLines((current) => [...current.slice(0, index), line, ...current.slice(index)]);
    setRemoved(null);
    setReveal({ key: line.key });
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

  /** « Valider la ligne » : la ligne relue n'est plus « À vérifier » ni bloquante. */
  function validateLine(key: string) {
    setLines((current) =>
      current.map((l) => (l.key === key ? { ...l, origin: verifiedOrigin(l.origin) } : l)),
    );
  }

  function upsert(key: string | null, line: QuoteLineInput, cost?: LineCost) {
    const target = key ?? `l${counter.current++}`;
    setAddPreset(null);
    setLines((current) =>
      key === null
        ? insertInSection(current, { ...line, ...cost, key: target })
        : current.map((l) =>
            l.key === key
              ? // Ligne modifiée : relue par l'artisan, son origine reste (ADR 0433).
                { ...line, ...(cost ?? lineCost(l)), origin: verifiedOrigin(l.origin), key }
              : l,
          ),
    );
    setEditing(null);
    setReveal({ key: target });
  }

  /** Ouvrage « détaillé » de la bibliothèque : ses lignes ajoutées d'un coup (ADR 0294). */
  function addMany(added: LibrarySearchResult["lines"]) {
    const next = added.map((l) => ({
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
      key: `l${counter.current++}`,
    }));
    setLines((current) => [...current, ...next]);
    setEditing(null);
    if (next[0]) setReveal({ key: next[0].key });
  }

  /**
   * Déplace une ligne d'un cran (lot 111). En passant la limite d'une partie, la ligne entre
   * d'abord dans la partie voisine ; au geste suivant, elle s'y déplace.
   */
  function moveLine(key: string, direction: -1 | 1) {
    const index = lines.findIndex((l) => l.key === key);
    const line = lines[index];
    const neighbour = lines[index + direction];
    if (!line || !neighbour) return;
    const here = line.section?.trim() || undefined;
    const there = neighbour.section?.trim() || undefined;
    if (here !== there) {
      setLines(lines.map((l) => (l.key === key ? { ...l, section: there } : l)));
    } else {
      setLines(moveItem(lines, index, index + direction));
      setNotice(te.moved(line.designation, index + direction + 1));
    }
  }

  /** Glisser-déposer : la ligne prend la place (et la partie) de celle où on la dépose. */
  function dropOn(targetKey: string) {
    const from = lines.findIndex((l) => l.key === dragKey);
    const to = lines.findIndex((l) => l.key === targetKey);
    setDragKey(null);
    if (from < 0 || to < 0 || from === to) return;
    const section = lines[to]?.section?.trim() || undefined;
    setLines(moveItem(lines, from, to).map((l) => (l.key === dragKey ? { ...l, section } : l)));
  }

  /** Renomme une partie (toutes ses lignes qui se suivent). */
  function renameSection(indexes: readonly number[], name: string) {
    const keys = new Set(indexes.map((i) => lines[i]?.key));
    setLines(lines.map((l) => (keys.has(l.key) ? { ...l, section: name } : l)));
  }

  /** Lignes reprises d'un modèle ou d'un ancien devis : ajoutées à la fin, à relire. */
  function reuse(
    added: readonly (QuoteLineInput & { unitCostCents: number | null; workId: string | null })[],
    template?: { discountPercentBp: number | null; note: string | null },
  ) {
    const next = added.map((l) => ({
      ...l,
      // Taux du devis, pas celui de l'ancien devis (F-265, P2-22).
      vatRateBp: defaultVat,
      key: `l${counter.current++}`,
      generated: true,
    }));
    setLines((current) => [...current, ...next]);
    if (template && !hasTerms(terms)) {
      setTerms({
        ...terms,
        discountPercentBp: template.discountPercentBp,
        discountAmountCents: null,
        note: template.note,
      });
    }
    setReusing(false);
    setNotice(te.reused(next.length));
    if (next[0]) setReveal({ key: next[0].key });
  }

  /** « Oublis possibles » : la ligne du dernier devis semblable, à relire. */
  function addForgotten(key: string) {
    const found = forgotten.find((f) => f.key === key);
    if (!found) return;
    const target = `l${counter.current++}`;
    setLines((current) => [
      ...current,
      {
        ...found.line,
        isOption: undefined,
        section: undefined,
        vatRateBp: defaultVat,
        key: target,
        generated: true,
      },
    ]);
    setDismissed((d) => new Set(d).add(key));
    setNotice(te.forgottenAdded(found.line.designation));
    setReveal({ key: target });
  }

  // Dernière version de `save` pour la minuterie (mise à jour après chaque rendu).
  useEffect(() => {
    saveRef.current = () => {
      if (!autoError) save(true);
    };
  });

  const statusChip = (
    <span
      role="status"
      className={`inline-flex items-center gap-1.5 rounded-chip px-2.5 py-1 text-xs font-bold ${
        status === "dirty"
          ? "bg-warning-soft text-warning"
          : status === "saved"
            ? "bg-success-soft text-success"
            : "bg-border/70 text-label"
      }`}
    >
      {status === "saved" ? (
        <Check aria-hidden="true" className="size-3.5" strokeWidth={3} />
      ) : (
        <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
      )}
      {status === "dirty"
        ? pending
          ? te.autosaving
          : autoError
            ? te.autosaveError
            : t.statusDirty
        : status === "saved"
          ? t.statusSaved
          : t.statusDraft}
    </span>
  );
  const quick =
    "flex items-center gap-3 rounded-card border border-border bg-surface p-4 text-left shadow-card transition-colors hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none lg:flex-col lg:items-start";

  // Refonte « Nette » (ADR 0247) : cartes pour créer vite, lignes dans une carte, total à droite
  // en grand écran et collé en bas de l'écran sur téléphone (un seul bloc, déplacé en CSS).
  return (
    <div className="mx-auto grid w-full max-w-app flex-1 items-start gap-6 px-4 pt-6 pb-0 sm:px-6 lg:grid-cols-[minmax(0,1fr)_21rem] lg:px-10 lg:pb-12">
      <div className="flex min-w-0 flex-col gap-5">
        <div className="flex flex-wrap items-center gap-3">
          {statusChip}
          {history.length > 0 && (
            <button
              type="button"
              onClick={undo}
              aria-label={te.undoLabel}
              className="inline-flex min-h-9 items-center gap-1.5 rounded-pill px-3 text-sm font-semibold text-label hover:bg-surface focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
            >
              <Undo2 aria-hidden="true" className="size-4" />
              {te.undo}
            </button>
          )}
        </div>
        <div
          className={`grid gap-3 ${
            (conversation ? 1 : 0) + (margin !== null ? 1 : 0) === 2
              ? "lg:grid-cols-4"
              : (conversation ? 1 : 0) + (margin !== null ? 1 : 0) === 1
                ? "lg:grid-cols-3"
                : "lg:grid-cols-2"
          }`}
        >
          <button type="button" onClick={() => setDictating(true)} className={quick}>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-strong">
              <Sparkles aria-hidden="true" className="size-5" />
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-semibold">{t.dictation.open}</span>
              <span className="text-[0.8125rem] text-muted-foreground">
                {fr.pro.sheet.quick.dictation}
              </span>
            </span>
          </button>
          {conversation && (
            <QuoteConversation
              chantierId={chantierId}
              assujettiTva={assujettiTva}
              onStart={() => {
                camille.current = new Set();
              }}
              onLines={setCamilleLines}
              trigger={(start) => (
                <button type="button" onClick={start} className={`${quick} w-full flex-1`}>
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-strong">
                    <Headset aria-hidden="true" className="size-5" />
                  </span>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-semibold">{t.conversation.start}</span>
                    <span className="text-[0.8125rem] text-muted-foreground first-letter:uppercase">
                      {t.conversation.hint}
                    </span>
                  </span>
                </button>
              )}
            />
          )}
          <button type="button" onClick={() => setEditing("search")} className={quick}>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-background text-label">
              <Search aria-hidden="true" className="size-5" />
            </span>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="font-semibold">{fr.pro.sheet.quick.articles}</span>
              <span className="text-[0.8125rem] text-muted-foreground">
                {fr.pro.sheet.quick.articlesHint}
              </span>
            </span>
          </button>
          {margin !== null && (
            <button type="button" onClick={() => setReusing(true)} className={quick}>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-background text-label">
                <Copy aria-hidden="true" className="size-5" />
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="font-semibold">{te.templates}</span>
                <span className="text-[0.8125rem] text-muted-foreground">{te.templatesHint}</span>
              </span>
            </button>
          )}
        </div>
        {tenders.length > 0 && (
          <div className="flex flex-col gap-3 rounded-card border border-border bg-surface px-4 py-3 shadow-card">
            <span className="flex min-w-0 flex-1 flex-col">
              <label htmlFor="quote-tender" className="font-semibold">
                {t.fromTender.label}
              </label>
              <span className="text-[0.8125rem] text-muted-foreground">{t.fromTender.hint}</span>
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Select
                id="quote-tender"
                aria-label={t.fromTender.select}
                value={tenderId}
                onChange={(e) => setTenderId(e.target.value)}
                className="min-w-0 flex-1"
              >
                {tenders.map((tender) => (
                  <option key={tender.id} value={tender.id}>
                    {tender.name}
                  </option>
                ))}
              </Select>
              <Button
                type="button"
                size="sm"
                variant="outline"
                block={false}
                disabled={generating || !tenderId}
                onClick={addTender}
              >
                {t.fromTender.add}
              </Button>
            </div>
          </div>
        )}
        {autoBanner && lines.some((l) => l.origin) && (
          <div className="flex flex-col gap-2 rounded-card border border-primary/30 bg-primary-softer px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-start gap-2 text-sm text-primary-strong">
              <Sparkles aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span>{td.banner(clientFirstName ?? fr.pro.followUp.yourClientFallback)}</span>
            </p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              block={false}
              className="shrink-0 self-start sm:self-auto"
              onClick={clearAutoDraft}
            >
              {td.clear}
            </Button>
          </div>
        )}
        {pendingAuto && (
          <div className="flex flex-col gap-3 rounded-card border border-primary/30 bg-primary-softer px-4 py-3">
            <p className="text-sm text-primary-strong">{td.pending(pendingAuto.length)}</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" block={false} onClick={() => resumeAutoDraft(true)}>
                {td.pendingAdd}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                block={false}
                onClick={() => resumeAutoDraft(false)}
              >
                {td.pendingDiscard}
              </Button>
            </div>
          </div>
        )}
        {error && <Alert tone="error">{error}</Alert>}
        {notice && <Alert tone="success">{notice}</Alert>}
        {pendingDraft && (
          <div className="flex flex-col gap-3 rounded-card border border-primary/30 bg-primary-softer px-4 py-3">
            <p className="text-sm text-primary-strong">
              {t.conversation.draft(pendingDraft.length)}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" block={false} onClick={() => resumeDraft(true)}>
                {t.conversation.draftAdd}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                block={false}
                onClick={() => resumeDraft(false)}
              >
                {t.conversation.draftDiscard}
              </Button>
            </div>
          </div>
        )}
        <section
          aria-labelledby="lignes-du-devis"
          className="overflow-hidden rounded-card border border-border bg-surface shadow-card"
        >
          {rates.length > 1 && (
            <div className="flex flex-col gap-3 border-b border-border bg-background px-4 py-3.5 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
              <span className="flex flex-col gap-0.5">
                <span id="tva-du-devis" className="font-semibold">
                  {t.quoteVat.title}
                </span>
                {proposedVatBp === quoteVat && (
                  <span className="text-[0.8125rem] text-muted-foreground">
                    {t.quoteVat.fromSettings}
                  </span>
                )}
              </span>
              <div
                role="radiogroup"
                aria-labelledby="tva-du-devis"
                className="grid grid-cols-3 gap-1 rounded-pill border border-border bg-surface p-1 sm:w-64"
              >
                {[...rates].reverse().map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    role="radio"
                    aria-checked={quoteVat === rate}
                    onClick={() => changeVat(rate)}
                    className="min-h-9 rounded-pill text-sm font-medium whitespace-nowrap hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none aria-checked:bg-foreground aria-checked:font-semibold aria-checked:text-surface"
                  >
                    {vatLabel(rate)}
                  </button>
                ))}
              </div>
              <span className="text-[0.8125rem] text-muted-foreground sm:flex-1">
                {t.quoteVat.hint}
              </span>
            </div>
          )}
          {undoShown && vatUndo && (
            <div className="px-4 pt-3 sm:px-5">
              <div
                role="status"
                className="flex items-center gap-3 rounded-card bg-foreground px-4 py-3 text-sm text-surface shadow-raised"
              >
                <Check aria-hidden="true" className="size-4 shrink-0 text-success-soft" />
                <span className="flex-1">
                  <strong>{t.quoteVat.changed(vatUndo.changed, vatLabel(vatUndo.to))}</strong>
                  {vatUndo.kept > 0 && ` ${t.quoteVat.kept(vatUndo.kept)}`}
                </span>
                <button
                  type="button"
                  onClick={undoVat}
                  className="shrink-0 font-bold text-primary-soft hover:underline focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none"
                >
                  {t.quoteVat.undo}
                </button>
              </div>
            </div>
          )}
          {removedShown && removed && (
            <div className="px-4 pt-3 sm:px-5">
              <div
                role="status"
                className="flex items-center gap-3 rounded-card bg-foreground px-4 py-3 text-sm text-surface shadow-raised"
              >
                <Trash2 aria-hidden="true" className="size-4 shrink-0 text-surface/70" />
                <span className="min-w-0 flex-1 truncate">
                  {t.removed(removed.line.designation)}
                </span>
                <button
                  type="button"
                  onClick={undoRemove}
                  className="shrink-0 font-bold text-primary-soft hover:underline focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none"
                >
                  {t.quoteVat.undo}
                </button>
              </div>
            </div>
          )}
          {reviewing > 0 && (
            <div className="flex flex-col gap-2 border-b border-border bg-warning-soft/40 px-4 py-3 sm:flex-row sm:items-center sm:gap-4 sm:px-5">
              <p className="flex-1 text-[0.8125rem] text-label">
                {td.reviewHint(reviewing)}
                {showMargin && marginOf.counted < marginOf.lines ? ` ${td.costHint}` : ""}
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                block={false}
                className="shrink-0 self-start sm:self-auto"
                onClick={validateAll}
              >
                {td.validateAll}
              </Button>
            </div>
          )}
          <div className="flex items-baseline justify-between gap-3 px-4 pt-5 pb-2 sm:px-5">
            <h2 id="lignes-du-devis" className="text-lg sm:text-xl">
              {t.lines}
            </h2>
            <span className="text-sm text-muted-foreground">{t.lineCount(lines.length)}</span>
          </div>
          {lines.length > 0 && (
            <ul className="divide-y divide-border">
              {lines.map((line, index) => {
                const group = legacyGroups ? (line.origin?.group ?? null) : null;
                const previousGroup = index > 0 ? (lines[index - 1]?.origin?.group ?? null) : null;
                const header = group !== null && (index === 0 || group !== previousGroup);
                // Partie (lot 111) : en-tête avant sa première ligne.
                const section = sections.find((s) => s.indexes[0] === index && s.title);
                return (
                  <li
                    key={line.key}
                    id={`ligne-${line.key}`}
                    className={`scroll-mt-24 ${dragKey === line.key ? "opacity-50" : ""}`}
                    onDragOver={dragKey ? (e) => e.preventDefault() : undefined}
                    onDrop={
                      dragKey
                        ? (e) => {
                            e.preventDefault();
                            dropOn(line.key);
                          }
                        : undefined
                    }
                  >
                    {section?.title && (
                      <SectionHeader
                        title={section.title}
                        subtotalHtCents={section.subtotalHtCents}
                        onRename={(name) => renameSection(section.indexes, name)}
                        onAddLine={() => {
                          setAddPreset({ section: section.title ?? undefined });
                          setEditing("new");
                        }}
                      />
                    )}
                    {header && (
                      <p className="bg-background px-4 py-1.5 text-xs font-bold tracking-[0.06em] text-muted-foreground uppercase sm:px-5">
                        {group}
                      </p>
                    )}
                    {editing === line.key ? (
                      <div className="p-3 sm:p-4">
                        <LineForm
                          title={t.editLine}
                          initial={line}
                          initialCost={lineCost(line)}
                          rates={rates}
                          defaultVat={defaultVat}
                          library={margin !== null}
                          sections={sectionNames}
                          onSubmit={(next, cost) => upsert(line.key, next, cost)}
                          onSubmitMany={addMany}
                          onCancel={() => setEditing(null)}
                        />
                      </div>
                    ) : (
                      <>
                        <LineCard
                          line={line}
                          position={index + 1}
                          onMoveUp={index > 0 ? () => moveLine(line.key, -1) : undefined}
                          onMoveDown={
                            index < lines.length - 1 ? () => moveLine(line.key, 1) : undefined
                          }
                          onDragStart={() => setDragKey(line.key)}
                          onDragEnd={() => setDragKey(null)}
                          generated={toReview(line)}
                          origin={line.origin ?? null}
                          inspected={inspecting === line.key}
                          onInspect={() =>
                            setInspecting((current) => (current === line.key ? null : line.key))
                          }
                          assujettiTva={assujettiTva}
                          otherVat={rates.length > 1 && line.vatRateBp !== quoteVat}
                          costCents={
                            margin === null
                              ? undefined
                              : lineCostCents(line.unitCostCents ?? null, line.quantityMilli)
                          }
                          onEdit={() => setEditing(line.key)}
                          onDelete={() => removeLine(line.key)}
                        />
                        {inspecting === line.key && line.origin && (
                          <div className="px-4 pb-4 sm:px-5 lg:hidden">
                            <OriginPanel
                              line={line}
                              origin={line.origin}
                              position={index + 1}
                              onValidate={() => validateLine(line.key)}
                              onEdit={() => setEditing(line.key)}
                              onClose={() => setInspecting(null)}
                            />
                          </div>
                        )}
                      </>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
          <div className="border-t border-border p-3 sm:p-4">
            {editing === "new" || editing === "search" ? (
              <LineForm
                title={addPreset?.isOption ? te.addOption : t.addLine}
                initial={null}
                initialCost={null}
                rates={rates}
                defaultVat={defaultVat}
                library={margin !== null}
                startSearching={editing === "search"}
                sections={sectionNames}
                preset={addPreset}
                onSubmit={(next, cost) => upsert(null, next, cost)}
                onSubmitMany={addMany}
                onCancel={() => {
                  setEditing(null);
                  setAddPreset(null);
                }}
              />
            ) : newSection ? (
              <NewSectionForm
                onCreate={(name) => {
                  setNewSection(false);
                  setAddPreset({ section: name });
                  setEditing("new");
                }}
                onCancel={() => setNewSection(false)}
              />
            ) : (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAddPreset(null);
                    setEditing("new");
                  }}
                  className="flex min-h-12 w-full items-center justify-center gap-2 rounded-input border-[1.5px] border-dashed border-border-strong text-[0.9375rem] font-semibold text-primary-strong hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                >
                  <Plus aria-hidden="true" className="size-4" strokeWidth={2.4} />
                  {t.addManual}
                </button>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setNewSection(true)}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-input border border-border px-4 text-sm font-semibold text-label hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                  >
                    <Layers aria-hidden="true" className="size-4" />
                    <span className="sm:hidden" aria-hidden="true">
                      {te.sectionShort}
                    </span>
                    <span className="sr-only sm:not-sr-only">{te.addSection}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAddPreset({ isOption: true });
                      setEditing("new");
                    }}
                    className="inline-flex min-h-12 items-center justify-center gap-2 rounded-input border border-border px-4 text-sm font-semibold text-label hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                  >
                    <Plus aria-hidden="true" className="size-4" />
                    <span className="sm:hidden" aria-hidden="true">
                      {te.optionShort}
                    </span>
                    <span className="sr-only sm:not-sr-only">{te.addOption}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>
        <ForgottenPanel items={forgotten.map(forgottenItem)} onAdd={addForgotten} />
        {lines.length > 0 && (
          <TermsCard terms={terms} discountHtCents={totals.discountHtCents} onChange={setTerms} />
        )}
        {lines.length > 0 && terms.retention !== undefined && (
          <RetentionCard
            retention={terms.retention}
            totalTtcCents={totals.totalTtcCents}
            onChange={(retention) => setTerms({ ...terms, retention })}
          />
        )}
        {showMargin && (
          <div className="lg:hidden">
            <MarginPanel margin={marginOf} alertBp={margin.alertBp} onAddCost={addCost} />
          </div>
        )}
      </div>

      {/* Colonne de droite (maquette du lot 36) : « Votre marge », puis le total et les boutons. */}
      <div className="contents lg:sticky lg:top-24 lg:flex lg:flex-col lg:gap-4">
        {inspected?.origin && (
          <div className="hidden lg:block">
            <OriginPanel
              line={inspected}
              origin={inspected.origin}
              position={lines.indexOf(inspected) + 1}
              onValidate={() => validateLine(inspected.key)}
              onEdit={() => setEditing(inspected.key)}
              onClose={() => setInspecting(null)}
            />
          </div>
        )}
        {showMargin && (
          <div className="hidden lg:block">
            <MarginPanel margin={marginOf} alertBp={margin.alertBp} onAddCost={addCost} />
          </div>
        )}
        <aside
          aria-label={t.totalTtc}
          className="sticky bottom-0 z-20 -mx-4 border-t border-border bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:-mx-6 sm:px-6 lg:static lg:mx-0 lg:flex lg:flex-col lg:gap-4 lg:rounded-card lg:border lg:bg-surface lg:p-6 lg:shadow-card lg:backdrop-blur-none"
        >
          <div className="flex items-center gap-4 lg:flex-col lg:items-stretch lg:gap-3">
            <dl className="flex min-w-0 flex-1 flex-col lg:gap-3">
              <div className="flex flex-col lg:gap-1">
                <dt className="text-[0.8125rem] text-muted-foreground lg:text-sm lg:font-semibold lg:text-label">
                  {t.totalTtc}
                </dt>
                <dd className="font-display text-2xl leading-tight font-bold tracking-[-0.02em] tabular-nums lg:text-[2.375rem] lg:leading-none lg:tracking-[-0.03em]">
                  {lines.length ? money(totals.totalTtcCents) : t.none}
                </dd>
              </div>
              <div className="hidden flex-col lg:flex">
                {totals.discountHtCents > 0 && (
                  <>
                    <div className="flex justify-between border-t border-border py-2 text-[0.9375rem]">
                      <dt className="text-muted-foreground">{te.linesTotal}</dt>
                      <dd className="font-semibold tabular-nums">{money(totals.grossHtCents)}</dd>
                    </div>
                    <div className="flex justify-between border-t border-border py-2 text-[0.9375rem] text-primary-strong">
                      <dt>
                        {te.discountLine(
                          terms.discountPercentBp ? formatPercentBp(terms.discountPercentBp) : null,
                        )}
                      </dt>
                      <dd className="font-semibold tabular-nums">
                        {money(-totals.discountHtCents)}
                      </dd>
                    </div>
                  </>
                )}
                <div className="flex justify-between border-t border-border py-2 text-[0.9375rem]">
                  <dt className="text-muted-foreground">{t.totalHt}</dt>
                  <dd className="font-semibold tabular-nums">
                    {lines.length ? money(totals.totalHtCents) : t.none}
                  </dd>
                </div>
                {totals.vat.map((v) => (
                  <div
                    key={v.rateBp}
                    className="flex justify-between border-t border-border py-2 text-[0.9375rem]"
                  >
                    <dt className="text-muted-foreground">
                      {t.vat} {vatLabel(v.rateBp)}
                    </dt>
                    <dd className="font-semibold tabular-nums">{money(v.tvaCents)}</dd>
                  </div>
                ))}
                {withOptions && (
                  <div className="flex justify-between border-t border-border py-2 text-[0.8125rem] text-violet">
                    <dt>{te.withOptions}</dt>
                    <dd className="font-semibold tabular-nums">
                      {money(withOptions.totalTtcCents)} {assujettiTva ? t.ttc : "HT"}
                    </dd>
                  </div>
                )}
              </div>
            </dl>
            <div className="flex shrink-0 items-center gap-2 lg:flex-col lg:items-stretch">
              <button
                type="button"
                onClick={() => save()}
                disabled={!unsaved || pending || generating}
                className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-pill border border-border-strong bg-surface px-3 text-sm font-semibold text-foreground hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:text-subtle-foreground disabled:hover:bg-surface sm:px-4 lg:order-last"
              >
                <Save aria-hidden="true" className="size-4" />
                <span className="sr-only sm:not-sr-only">{pending ? t.saving : t.save}</span>
              </button>
              <Button
                type="button"
                size="lg"
                block={false}
                className="lg:w-full"
                onClick={generate}
                disabled={lines.length === 0 || blocking > 0 || pending || generating}
              >
                {generating ? t.generating : t.generate}
              </Button>
            </div>
          </div>
          {blocking > 0 && (
            <p
              role="status"
              className="mt-2 flex items-start gap-2 rounded-input bg-warning-soft px-3 py-2 text-[0.8125rem] text-warning lg:mt-0"
            >
              <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span>{td.blocked(blocking)}</span>
            </p>
          )}
          {!assujettiTva && (
            <p className="hidden text-xs text-muted-foreground lg:block">{t.vatExempt}</p>
          )}
          <p className="hidden text-[0.8125rem] text-muted-foreground lg:block">
            {fr.pro.sheet.quick.nextSteps}
          </p>
        </aside>
      </div>

      <Drawer
        open={reusing}
        onClose={() => setReusing(false)}
        title={te.templatesTitle}
        backLabel={te.templatesBack}
      >
        {reusing && (
          <TemplatesPanel
            owner={templates}
            current={lines.map((l) => ({
              ...withoutKey(l),
              unitCostCents: l.unitCostCents ?? null,
              workId: l.workId ?? null,
            }))}
            terms={termsPayload(terms)}
            onReuse={reuse}
          />
        )}
      </Drawer>
      <Drawer
        open={dictating}
        onClose={() => setDictating(false)}
        title={t.dictation.title}
        backLabel={t.dictation.back}
      >
        {dictating && (
          <QuoteDictation
            chantierId={chantierId}
            savedTranscript={savedDictation}
            defaultVatBp={defaultVat}
            existing={lines}
            onLines={applyDictation}
          />
        )}
      </Drawer>
    </div>
  );
}

function LineCard({
  line,
  position,
  generated = false,
  origin = null,
  inspected = false,
  onInspect,
  assujettiTva,
  otherVat = false,
  costCents,
  onEdit,
  onDelete,
  onMoveUp,
  onMoveDown,
  onDragStart,
  onDragEnd,
}: {
  line: QuoteLineInput;
  position: number;
  /** Lot 111 : ranger la ligne (boutons, et glisser-déposer sur ordinateur). */
  onMoveUp?: () => void;
  onMoveDown?: () => void;
  onDragStart?: () => void;
  onDragEnd?: () => void;
  generated?: boolean;
  /** Origine du prix (brouillon préparé par MENAO, ADR 0433). */
  origin?: LineOrigin | null;
  inspected?: boolean;
  onInspect?: () => void;
  assujettiTva: boolean;
  /** Taux différent de la TVA du devis (F-236) : affiché sur la ligne. */
  otherVat?: boolean;
  /** Coût de la ligne (privé) ; undefined : marge masquée, null : coût inconnu. */
  costCents?: number | null;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const ht = lineTotalHtCents(line.quantityMilli, line.unitPriceHtCents);
  const rate = costCents == null ? null : markupRateBp(ht, costCents);
  const typeTone =
    line.type === "materiel"
      ? "bg-primary-soft text-primary-strong"
      : line.type === "main_oeuvre"
        ? "bg-success-soft text-success"
        : "bg-border/70 text-label";
  const iconButton =
    "inline-flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-30 disabled:hover:bg-transparent";
  return (
    <article className="flex items-start gap-2 py-4 pr-4 pl-1 sm:gap-3 sm:pr-5 sm:pl-2">
      {onDragStart && (
        <span
          draggable
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = "move";
            onDragStart();
          }}
          onDragEnd={onDragEnd}
          title={te.drag(line.designation)}
          className="mt-0.5 hidden cursor-grab items-center justify-center rounded-md p-1 text-subtle-foreground hover:text-foreground active:cursor-grabbing lg:inline-flex"
        >
          <GripVertical aria-hidden="true" className="size-4" />
        </span>
      )}
      <div className={`flex min-w-0 flex-1 flex-col gap-1 ${line.isOption ? "opacity-80" : ""}`}>
        <span className="flex flex-wrap gap-1.5">
          <span className="text-xs font-bold text-muted-foreground tabular-nums">{position}</span>
          {line.isOption && (
            <span className="rounded-chip bg-violet-soft px-2 py-0.5 text-xs font-bold text-violet">
              {te.optionBadge}
            </span>
          )}
          <span className={`rounded-chip px-2 py-0.5 text-xs font-bold ${typeTone}`}>
            {t.types[line.type]}
          </span>
          {origin && (
            <button
              type="button"
              onClick={onInspect}
              aria-expanded={inspected}
              aria-label={`${td.originShow} : ${td.sources[origin.source]}`}
              className={`rounded-chip px-2 py-0.5 text-xs font-bold focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
                origin.source === "a_chiffrer"
                  ? "bg-danger-soft text-danger"
                  : "bg-primary-soft text-primary-strong"
              } ${inspected ? "ring-2 ring-primary" : ""}`}
            >
              {td.sources[origin.source]}
            </button>
          )}
          {otherVat && (
            <span
              title={t.quoteVat.lineOther}
              className="rounded-chip bg-violet-soft px-2 py-0.5 text-xs font-bold text-violet"
            >
              {t.vat} {vatLabel(line.vatRateBp)}
              <span className="sr-only"> : {t.quoteVat.lineOther}</span>
            </span>
          )}
          {generated && (
            <span className="inline-flex items-center gap-1.5 rounded-chip bg-warning-soft px-2 py-0.5 text-xs font-bold text-warning">
              <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
              {t.toReview}
            </span>
          )}
        </span>
        <p className="text-base font-semibold">{line.designation}</p>
        {line.description && <p className="text-sm text-muted-foreground">{line.description}</p>}
        <p className="text-sm text-label">
          {formatQuantity(line.quantityMilli)} {line.unitLabel || t.unitsShort[line.unit]}
          {origin?.estimated ? ` · ${td.estimatedShort}` : ""} × {money(line.unitPriceHtCents)} HT
        </p>
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1">
        <p className="text-right">
          <span
            className={`font-display block text-[1.0625rem] font-bold tabular-nums ${
              line.isOption ? "text-muted-foreground" : ""
            }`}
          >
            {line.isOption ? `(${money(lineTtcCents(line))})` : money(lineTtcCents(line))}
          </span>
          <span className="text-xs text-muted-foreground">{assujettiTva ? t.ttc : "HT"}</span>
        </p>
        {/* Marge de la ligne, pour l'artisan seul (maquette du lot 36 : à droite, sous le prix). */}
        {costCents !== undefined && (
          <span
            className={`rounded-chip px-2 py-0.5 text-xs font-bold tabular-nums ${
              rate === null
                ? "bg-border/70 text-label"
                : rate < 0
                  ? "bg-danger-soft text-danger"
                  : "bg-success-soft text-success"
            }`}
          >
            {rate === null
              ? t.library.unknownCost
              : rate < 0
                ? t.library.loss
                : t.library.lineMargin(formatRateBp(rate))}
          </span>
        )}
        <div className="-mr-2 flex">
          {(onMoveUp || onMoveDown) && (
            <>
              <button
                type="button"
                onClick={onMoveUp}
                disabled={!onMoveUp}
                aria-label={te.moveUp(line.designation)}
                className={iconButton}
              >
                <ArrowUp aria-hidden="true" className="size-4" />
              </button>
              <button
                type="button"
                onClick={onMoveDown}
                disabled={!onMoveDown}
                aria-label={te.moveDown(line.designation)}
                className={iconButton}
              >
                <ArrowDown aria-hidden="true" className="size-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onEdit}
            aria-label={t.edit(line.designation)}
            className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <Pencil aria-hidden="true" className="size-4" />
          </button>
          <button
            type="button"
            onClick={onDelete}
            aria-label={t.remove(line.designation)}
            className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-danger-soft hover:text-danger focus-visible:ring-4 focus-visible:ring-danger/20 focus-visible:outline-none"
          >
            <Trash2 aria-hidden="true" className="size-4" />
          </button>
        </div>
      </div>
    </article>
  );
}

/**
 * « D'où vient la ligne » (maquette du lot 94) : mots de la demande, quantité estimée et son
 * calcul, référence du prix. « Valider la ligne » la sort de « À vérifier ».
 */
function OriginPanel({
  line,
  origin,
  position,
  onValidate,
  onEdit,
  onClose,
}: {
  line: QuoteLineInput;
  origin: LineOrigin;
  position: number;
  onValidate: () => void;
  onEdit: () => void;
  onClose: () => void;
}) {
  const unit = t.unitsShort[line.unit];
  const price = td.pricePer(money(line.unitPriceHtCents), td.perUnit[line.unit] ?? unit);
  return (
    <section
      aria-label={td.originShow}
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5 shadow-card"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <span className="text-[0.8125rem] font-bold tracking-[0.04em] text-primary-strong uppercase">
            {td.originShow}
          </span>
          <span className="font-semibold">
            {position} {line.designation}
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.closeSearch}
          className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-background"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
      <ul className="flex flex-col gap-2 text-sm text-label">
        {origin.extract && <li>{td.originRequest(origin.extract)}</li>}
        {origin.estimated && (
          <li>
            {td.originQuantity(
              `${formatQuantity(line.quantityMilli)} ${unit}`,
              origin.quantityNote,
            )}
          </li>
        )}
        <li>
          {origin.source === "a_chiffrer" || line.unitPriceHtCents === 0
            ? td.originNoPrice
            : td.originPrice[origin.source](origin.priceRef ?? line.designation, price)}
        </li>
      </ul>
      {origin.verified ? (
        <p className="flex items-center gap-1.5 text-sm font-semibold text-success">
          <Check aria-hidden="true" className="size-4" />
          {td.originVerified}
        </p>
      ) : (
        <div className="flex gap-2">
          <Button type="button" size="sm" block={false} onClick={onValidate}>
            {t.validate}
          </Button>
          <Button type="button" size="sm" variant="secondary" block={false} onClick={onEdit}>
            {fr.pro.quoteDraft.edit}
          </Button>
        </div>
      )}
    </section>
  );
}

function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-pill bg-background p-1">
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className="min-h-8 flex-1 rounded-pill px-3 text-xs font-medium whitespace-nowrap text-muted-foreground hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none aria-pressed:bg-surface aria-pressed:text-primary-strong aria-pressed:shadow-card"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function LineForm({
  title,
  initial,
  initialCost,
  rates,
  defaultVat,
  library = false,
  startSearching = false,
  sections = [],
  preset = null,
  onSubmit,
  onSubmitMany,
  onCancel,
}: {
  title: string;
  initial: QuoteLineInput | null;
  /** Parties déjà au devis, proposées dans le champ « Partie » (lot 111). */
  sections?: readonly string[];
  /** Nouvelle ligne : partie ou option choisie d'avance. */
  preset?: { section?: string; isOption?: boolean } | null;
  /** Coût privé de la ligne modifiée (ADR 0294). */
  initialCost: LineCost | null;
  rates: readonly number[];
  defaultVat: number;
  /** Ouvrages de la bibliothèque proposés dans la recherche (patron et chef d'équipe). */
  library?: boolean;
  /** « Mes articles » : la recherche des articles déjà chiffrés s'ouvre tout de suite. */
  startSearching?: boolean;
  onSubmit: (line: QuoteLineInput, cost?: LineCost) => void;
  /** Ouvrage détaillé : plusieurs lignes ajoutées d'un coup. */
  onSubmitMany: (lines: LibrarySearchResult["lines"]) => void;
  onCancel: () => void;
}) {
  const [cost, setCost] = useState<LineCost | null>(initialCost);
  const id = useId();
  const [type, setType] = useState<QuoteLineType>(initial?.type ?? "materiel");
  const [designation, setDesignation] = useState(initial?.designation ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [quantity, setQuantity] = useState(initial ? formatQuantity(initial.quantityMilli) : "1");
  const [unit, setUnit] = useState<QuoteUnit>(initial?.unit ?? DEFAULT_UNIT.materiel);
  const [price, setPrice] = useState(initial ? priceInput(initial.unitPriceHtCents) : "");
  const [vat, setVat] = useState(
    initial && rates.includes(initial.vatRateBp) ? initial.vatRateBp : defaultVat,
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [searching, setSearching] = useState(startSearching);
  const [section, setSection] = useState(initial?.section ?? preset?.section ?? "");
  const [isOption, setIsOption] = useState(initial?.isOption ?? preset?.isOption ?? false);
  const [unitLabel, setUnitLabel] = useState(initial?.unitLabel ?? "");
  const [freeUnit, setFreeUnit] = useState(Boolean(initial?.unitLabel));

  const quantityMilli = parseQuantity(quantity);
  const unitPrice = parseEuros(price);
  const ht =
    quantityMilli !== null && unitPrice !== null
      ? lineTotalHtCents(quantityMilli, unitPrice)
      : null;
  const ttc =
    quantityMilli !== null && unitPrice !== null
      ? lineTtcCents({ quantityMilli, unitPriceHtCents: unitPrice, vatRateBp: vat })
      : null;
  const priceLabel =
    type === "autre"
      ? t.price
      : type === "main_oeuvre" && unit === "h"
        ? t.hourlyRate
        : t.unitPrice;

  function changeType(next: QuoteLineType) {
    // L'unité suit le type tant que l'artisan ne l'a pas changée.
    if (unit === DEFAULT_UNIT[type]) setUnit(DEFAULT_UNIT[next]);
    setType(next);
  }

  /** Ouvrage de la bibliothèque : la ligne arrive avec son coût privé. */
  function pickWork(work: LibrarySearchResult) {
    if (work.lines.length > 1) {
      onSubmitMany(work.lines);
      return;
    }
    const line = work.lines[0];
    if (!line) return;
    setType(line.type);
    setDesignation(line.designation);
    setDescription(line.description);
    if ((QUOTE_UNITS as readonly string[]).includes(line.unit)) setUnit(line.unit as QuoteUnit);
    setPrice(priceInput(line.unitPriceHtCents));
    // Taux du devis, pas celui de l'ouvrage ou de l'ancien devis (F-265, P2-22).
    setVat(defaultVat);
    setCost({ unitCostCents: line.unitCostCents, workId: line.workId });
    setSearching(false);
  }

  function pick(line: PreviousLine) {
    setCost({ unitCostCents: null, workId: null });
    setType(line.type);
    setDesignation(line.designation);
    setDescription(line.description ?? "");
    if ((QUOTE_UNITS as readonly string[]).includes(line.unit)) setUnit(line.unit as QuoteUnit);
    setPrice(priceInput(line.unitPriceHtCents));
    // Taux du devis, pas celui de l'ouvrage ou de l'ancien devis (F-265, P2-22).
    setVat(defaultVat);
    setSearching(false);
  }

  function submit() {
    const parsed = quoteLineFormSchema.safeParse({
      type,
      designation,
      description,
      quantity,
      unit,
      unitPrice: price,
      vatRateBp: vat,
      section,
      isOption,
      unitLabel: freeUnit ? unitLabel : "",
    });
    if (!parsed.success) {
      setErrors(
        Object.fromEntries(
          parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
        ),
      );
      return;
    }
    onSubmit(parsed.data, cost ?? undefined);
  }

  const field = (name: string) => ({
    id: `${id}-${name}`,
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${id}-${name}-error` : undefined,
  });
  const error = (name: string) =>
    errors[name] ? <FieldError id={`${id}-${name}-error`}>{errors[name]}</FieldError> : null;

  return (
    <section
      aria-label={title}
      className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4 shadow-card sm:p-5"
    >
      <p className="text-xs text-muted-foreground">{title}</p>
      <Segmented
        label={t.lineType}
        options={QUOTE_LINE_TYPES.map((value) => ({ value, label: t.types[value] }))}
        value={type}
        onChange={changeType}
      />

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-designation`} className="text-sm font-medium">
          {t.designation}
        </label>
        <input
          {...field("designation")}
          value={designation}
          onChange={(e) => setDesignation(e.target.value)}
          maxLength={200}
          autoFocus={initial === null}
          className={inputClasses}
        />
        {error("designation")}
        <button
          type="button"
          onClick={() => setSearching(!searching)}
          aria-expanded={searching}
          className="inline-flex items-center gap-1 self-end rounded-md text-xs text-muted-foreground hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
        >
          {searching ? t.closeSearch : t.search}
          {searching ? (
            <X aria-hidden="true" className="size-3.5" />
          ) : (
            <Search aria-hidden="true" className="size-3.5" />
          )}
        </button>
        {searching && (
          <ArticleSearch
            initialQuery={designation}
            library={library}
            onPick={pick}
            onPickWork={pickWork}
          />
        )}
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-description`} className="text-sm font-medium">
          {t.description} <span className="font-normal text-subtle-foreground">{t.optional}</span>
        </label>
        <input
          {...field("description")}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={1000}
          className={inputClasses}
        />
        {error("description")}
      </div>

      <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-quantity`} className="text-sm font-medium">
            {t.quantity}
          </label>
          <input
            {...field("quantity")}
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            inputMode="decimal"
            className={inputClasses}
          />
          {error("quantity")}
        </div>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${id}-unit`} className="text-sm font-medium">
            {freeUnit ? te.unitLabel : t.unit}
          </label>
          {freeUnit ? (
            <input
              {...field("unitLabel")}
              value={unitLabel}
              onChange={(e) => setUnitLabel(e.target.value)}
              maxLength={QUOTE_UNIT_LABEL_MAX_LENGTH}
              placeholder={te.unitLabelPlaceholder}
              autoFocus
              className={inputClasses}
            />
          ) : (
            <Select
              id={`${id}-unit`}
              value={unit}
              onChange={(e) => setUnit(e.target.value as QuoteUnit)}
            >
              {QUOTE_UNITS.map((value) => (
                <option key={value} value={value}>
                  {t.units[value]}
                </option>
              ))}
            </Select>
          )}
          {error("unitLabel")}
          <button
            type="button"
            onClick={() => setFreeUnit(!freeUnit)}
            className="self-end rounded-md text-xs text-muted-foreground hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            {freeUnit ? te.unitList : te.unitOther}
          </button>
        </div>
      </div>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-section`} className="text-sm font-medium">
          {te.section} <span className="font-normal text-subtle-foreground">{t.optional}</span>
        </label>
        <input
          {...field("section")}
          value={section}
          onChange={(e) => setSection(e.target.value)}
          maxLength={QUOTE_SECTION_MAX_LENGTH}
          list={sections.length ? `${id}-sections` : undefined}
          placeholder={te.sectionPlaceholder}
          className={inputClasses}
        />
        {sections.length > 0 && (
          <datalist id={`${id}-sections`}>
            {sections.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        )}
        {error("section")}
      </div>

      <label className="flex items-start gap-3 rounded-input border border-border px-3 py-2.5">
        <input
          type="checkbox"
          checked={isOption}
          onChange={(e) => setIsOption(e.target.checked)}
          className="mt-0.5 size-5 accent-violet"
        />
        <span className="flex flex-col">
          <span className="text-sm font-medium">{te.option}</span>
          <span className="text-xs text-muted-foreground">{te.optionHint}</span>
        </span>
      </label>

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-unitPrice`} className="text-sm font-medium">
          {priceLabel}
        </label>
        <div className="relative">
          <input
            {...field("unitPrice")}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            inputMode="decimal"
            placeholder="0,00"
            className={`${inputClasses} pr-11`}
          />
          <Euro
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-4 size-4 -translate-y-1/2 text-muted-foreground"
          />
        </div>
        {error("unitPrice")}
      </div>

      <dl className="flex flex-col gap-2 border-t border-border pt-3 text-sm">
        <div className="flex items-center justify-between">
          <dt>{t.totalHt}</dt>
          <dd>{ht !== null ? money(ht) : t.none}</dd>
        </div>
        {rates.length > 1 && (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between gap-3">
              <dt>{t.vat}</dt>
              <dd className="w-44">
                <Segmented
                  label={t.vat}
                  options={rates.map((value) => ({ value, label: vatLabel(value) }))}
                  value={vat}
                  onChange={setVat}
                />
              </dd>
            </div>
            {/* TODO(legal) : conditions des taux réduits à faire valider par l'expert-comptable. */}
            {vat !== 2000 && <Hint>{t.vatHint}</Hint>}
            {error("vatRateBp")}
          </div>
        )}
        <div className="flex items-center justify-between font-medium">
          <dt>{t.totalTtc}</dt>
          <dd>{ttc !== null ? money(ttc) : t.none}</dd>
        </div>
      </dl>

      <div className="flex flex-col items-stretch gap-1">
        <Button type="button" variant="outline" onClick={submit}>
          {t.validate}
        </Button>
        <Button type="button" variant="danger-text" size="sm" onClick={onCancel}>
          {t.cancelLine}
        </Button>
      </div>
    </section>
  );
}

/** « Rechercher l'article » : lignes déjà utilisées dans les devis de l'artisan. */
function ArticleSearch({
  initialQuery,
  library,
  onPick,
  onPickWork,
}: {
  initialQuery: string;
  library: boolean;
  onPick: (line: PreviousLine) => void;
  onPickWork: (work: LibrarySearchResult) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<PreviousLine[] | null>(null);
  const [works, setWorks] = useState<LibrarySearchResult[]>([]);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      searchPreviousLines(query).then((found) => {
        if (!cancelled) setResults(found);
      });
      if (library) {
        searchLibraryWorks(query).then((found) => {
          if (!cancelled) setWorks(found);
        });
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, library]);

  return (
    <div className="flex flex-col gap-2 rounded-input border border-border bg-background p-3">
      <label htmlFor={id} className="text-xs font-medium">
        {t.searchLabel}
      </label>
      <input
        id={id}
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        className={`${inputClasses} min-h-10 bg-surface`}
      />
      {works.length > 0 && (
        <>
          <p className="text-xs font-semibold text-muted-foreground uppercase">
            {t.library.heading}
          </p>
          <ul className="flex flex-col gap-1">
            {works.map((work) => (
              <li key={work.workId}>
                <button
                  type="button"
                  onClick={() => onPickWork(work)}
                  className="flex w-full items-center gap-3 rounded-input bg-surface px-3 py-2 text-left text-sm hover:bg-primary-softer focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                >
                  <BookOpen aria-hidden="true" className="size-4 shrink-0 text-primary-strong" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-semibold">{work.designation}</span>
                    <span className="truncate text-xs text-muted-foreground">
                      {[
                        t.unitsShort[work.unit as keyof typeof t.unitsShort] ?? work.unit,
                        work.components > 0
                          ? t.library.elements(work.components)
                          : t.library.fromQuotes,
                        work.detailed ? t.library.detailed : null,
                        t.library.vatShort(vatLabel(work.vatRateBp)),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {money(work.priceCents)}
                  </span>
                  <span
                    className={`shrink-0 rounded-chip px-1.5 py-0.5 text-xs font-bold ${
                      work.markupBp === null
                        ? "bg-border/70 text-label"
                        : "bg-success-soft text-success"
                    }`}
                  >
                    {work.markupBp === null ? t.library.costToAdd : formatRateBp(work.markupBp)}
                  </span>
                </button>
              </li>
            ))}
          </ul>
          {results && results.length > 0 && (
            <p className="text-xs font-semibold text-muted-foreground uppercase">
              {t.library.previous}
            </p>
          )}
        </>
      )}
      {results?.length === 0 && works.length === 0 && (
        <p className="text-xs text-muted-foreground">{t.noResult}</p>
      )}
      {results && results.length > 0 && (
        <ul className="flex flex-col gap-1">
          {results.map((line) => (
            <li key={`${line.designation}-${line.unitPriceHtCents}`}>
              <button
                type="button"
                onClick={() => onPick(line)}
                className="flex w-full items-center justify-between gap-3 rounded-input bg-surface px-3 py-2 text-left text-sm hover:bg-primary-softer focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
              >
                <span className="min-w-0 truncate">{line.designation}</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {money(line.unitPriceHtCents)} HT
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Haut de la jauge de marge : 40 %, ou plus si la marge ou le seuil dépassent. */
const GAUGE_MAX_BP = 4000;

/**
 * « Votre marge » (ADR 0294, maquette du lot 36) : pour l'artisan seul, sur les lignes dont le
 * coût est connu ; jauge de 0 à 40 % (ou jusqu'à la marge si elle dépasse, libellé compris) avec le
 * seuil de l'artisan, lignes sans coût à compléter.
 */
function MarginPanel({
  margin,
  alertBp,
  onAddCost,
}: {
  margin: ReturnType<typeof quoteMargin>;
  alertBp: number | null;
  onAddCost: () => void;
}) {
  const below = belowMarginAlert(margin.markupBp, alertBp);
  const top = Math.max(GAUGE_MAX_BP, alertBp ?? 0, margin.markupBp ?? 0);
  const at = (bp: number) => `${Math.min(100, Math.max(0, (bp / top) * 100))}%`;
  const missing = margin.lines - margin.counted;
  const tone =
    margin.markupBp !== null && margin.markupBp < 0
      ? { text: "text-danger", bar: "bg-danger" }
      : below
        ? { text: "text-warning", bar: "bg-warning" }
        : { text: "text-success", bar: "bg-success" };
  return (
    <section
      aria-label={t.library.marginTitle}
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5 shadow-card"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold">{t.library.marginTitle}</h2>
        <span className="inline-flex items-center gap-1 text-[0.8125rem] font-semibold text-muted-foreground">
          <EyeOff aria-hidden="true" className="size-4" />
          {t.library.private}
        </span>
      </div>
      {margin.marginCents === null || margin.markupBp === null ? (
        <p className="text-sm text-muted-foreground">{t.library.none}</p>
      ) : (
        <>
          <p className="flex items-baseline gap-2.5">
            <span className="font-display text-[2rem] leading-none font-bold tracking-[-0.02em] tabular-nums">
              {money(margin.marginCents)}
            </span>
            <span className={`text-base font-bold ${tone.text}`}>
              {formatRateBp(margin.markupBp)}
            </span>
          </p>
          <div className="flex flex-col gap-1.5">
            <div
              role="meter"
              aria-label={t.library.gaugeLabel(formatRateBp(top))}
              aria-valuemin={0}
              aria-valuemax={top / 100}
              aria-valuenow={Math.max(0, margin.markupBp) / 100}
              className="relative h-2.5 rounded-full bg-border/70"
            >
              <span
                className={`absolute inset-y-0 left-0 rounded-full ${tone.bar}`}
                style={{ width: at(Math.max(0, margin.markupBp)) }}
              />
              {alertBp !== null && (
                <span
                  aria-hidden="true"
                  className="absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-foreground"
                  style={{ left: at(alertBp) }}
                />
              )}
            </div>
            <div className="flex justify-between text-xs text-muted-foreground tabular-nums">
              <span>0 %</span>
              {alertBp !== null && <span>{t.library.gaugeThreshold(formatRateBp(alertBp))}</span>}
              <span>{formatRateBp(top)}</span>
            </div>
          </div>
          <p className="text-sm text-muted-foreground">
            {t.library.counted(margin.counted, margin.lines)}
            {missing > 0 && (
              <>
                {" "}
                {t.library.withoutCost(missing)}{" "}
                <button
                  type="button"
                  onClick={onAddCost}
                  className="font-semibold text-primary-strong hover:underline"
                >
                  {t.library.addCost}
                </button>
              </>
            )}
          </p>
          {below && alertBp !== null && (
            <p
              role="status"
              className="rounded-input bg-warning-soft px-3 py-2 text-[0.8125rem] text-warning"
            >
              {t.library.below(formatRateBp(margin.markupBp), formatRateBp(alertBp))}
            </p>
          )}
        </>
      )}
    </section>
  );
}
