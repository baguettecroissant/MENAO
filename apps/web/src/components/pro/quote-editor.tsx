"use client";

import {
  type DraftLine,
  type LibraryQuoteLine,
  type PastQuote,
  QUOTE_LIMITS,
  type QuoteUnit,
  RETENTION_DEFAULT_PERCENT,
  type VoiceLine,
  allowedVatRates,
  applyVoiceLines,
  blockingDraftLines,
  changeQuoteVat,
  dropQuoteRow,
  forgottenLines,
  insertQuoteLine,
  isBlockingDraftLine,
  lineCostCents,
  lineTotalHtCents,
  moveQuoteLine,
  proposedLine,
  quoteMargin,
  quoteTotals,
  quoteVatBp,
  verifiedOrigin,
} from "@menao/core";
import { NotebookPen } from "lucide-react";
import type { QuoteLineInput } from "@menao/validation";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState, useTransition } from "react";
import { flushSync } from "react-dom";
import { Drawer } from "@/components/drawer";
import { QuoteReviewCard } from "@/components/pro/agent/quote-review";
import { useAssistant } from "@/components/pro/assistant";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  type SaveQuoteResult,
  deleteDictation,
  saveDictation,
  saveQuoteDraft,
  settleQuoteDraft,
  settleVoiceQuoteDrafts,
} from "@/lib/artisan/quote-actions";
import type { QuoteWork } from "@/lib/artisan/quote-articles-query";
import { RETRY_MS, reachServer } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";
import { FoldGroup, FoldRow } from "./fold";
import { QuoteAddCard, type QuoteExtra } from "./quote-add-card";
import { type PickedLine, QuoteArticlesPanel } from "./quote-articles-panel";
import { QuoteConversation } from "./quote-conversation";
import { QuoteDictation } from "./quote-dictation";
import {
  ForgottenPanel,
  NO_OPENED,
  NO_TERMS,
  type OpenedTerms,
  type QuoteTerms,
  TemplatesPanel,
  TermsCard,
  hasDiscount,
  hasTerms,
} from "./quote-editor-elite";
import { QuoteHeader, type QuoteHeaderProps } from "./quote-header";
import {
  type AfterLine,
  type LineFormHandle,
  type PrivateCost,
  QuoteLineForm,
} from "./quote-line-form";
import {
  ADD_LINE_ID,
  type EditorLine as Line,
  LINES_ID,
  type OpenedLine,
  QuoteLinesCard,
  lineId,
  toReview,
} from "./quote-lines-card";
import { MarginPanel } from "./quote-margin-panel";
import { type QuoteTender, QuoteTenderPanel, type TenderLines } from "./quote-tender-panel";
import { QuoteTotalCard } from "./quote-total-card";
import { type LineCost, QuoteToast, vatLabel } from "./quote-ui";
import type { QuoteShelf } from "./use-menao-catalogue";

const t = fr.pro.quote;
const td = fr.pro.quoteDraft;
const te = fr.pro.quote.elite;
/** Gestes que « Annuler » sait défaire (maquette du lot 111). */
const UNDO_MAX = 20;
/** Enregistrement automatique après une seconde sans modification. */
const AUTOSAVE_MS = 1000;
const NOTHING: ReadonlySet<string> = new Set();

const lineCost = (l: Line): LineCost => ({
  unitCostCents: l.unitCostCents ?? null,
  workId: l.workId ?? null,
  origin: l.origin ?? null,
});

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

/** Ce que les gestes de l'artisan changent en base, tel que l'éditeur le reçoit à l'ouverture. */
export type StoredQuote = {
  initialLines: QuoteLineInput[];
  initialCosts: (LineCost | null)[];
  initialTerms: QuoteTerms;
  saved: boolean;
  fromAutoDraft: boolean;
  autoDraft: DraftLine[] | null;
  voiceDraft: QuoteLineInput[] | null;
  savedDictation: string | null;
};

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

/** Message en bas de l'écran, et ce qu'il permet de défaire. */
type Notice = {
  id: number;
  text: string;
  /** Contenu juste après le geste : « Annuler » reste proposé tant que rien d'autre ne change. */
  until?: string;
  /** Ligne supprimée : remise à sa place même si autre chose a changé depuis. */
  restore?: () => void;
};

type Snapshot = { lines: Line[]; terms: QuoteTerms; vat: number };

/**
 * Éditeur de devis (F-19, refait en F-377) : les lignes se corrigent dans un tableau, le
 * formulaire s'ouvre à la place de la ligne, les totaux suivent en direct (calculs de
 * @menao/core). Tout s'enregistre au fil de la saisie et « Annuler » défait les derniers gestes ;
 * la base recalcule à l'enregistrement.
 */
export function QuoteEditor({
  chantierId,
  initialLines,
  saved,
  assujettiTva,
  savedDictation,
  works = [],
  menao = null,
  conversation = false,
  voiceDraft = null,
  tenders = [],
  fromTender = null,
  initialCosts = [],
  margin = null,
  requestId = null,
  autoDraft = null,
  fromAutoDraft = false,
  clientFirstName = null,
  clientHasAccount = false,
  homeYear = null,
  proposedVatBp = null,
  initialTerms = NO_TERMS,
  pastQuotes = [],
  templates = false,
  onStateChange,
  onSaved,
  onStored,
  onPreview,
  header = null,
  noteHref,
  logo = null,
}: {
  chantierId: string;
  initialLines: QuoteLineInput[];
  /** Un brouillon existe déjà en base. */
  saved: boolean;
  /** Dictée sauvegardée pour ce chantier (F-19). */
  savedDictation: string | null;
  assujettiTva: boolean;
  /** Bibliothèque de l'entreprise, proposée pendant la saisie (F-377). */
  works?: readonly QuoteWork[];
  /** Bibliothèque MENAO (F-378), proposée après ses propres articles. */
  menao?: QuoteShelf | null;
  /** « Dicter avec Manon » inclus dans la formule (ADR 0234). */
  conversation?: boolean;
  /** Lignes d'un appel précédent avec Manon, pas encore reprises ni écartées. */
  voiceDraft?: QuoteLineInput[] | null;
  /** Appels d'offres chiffrés de l'entreprise, à reprendre dans le devis (ADR 0289). */
  tenders?: readonly QuoteTender[];
  /** Appel d'offres d'où vient l'artisan (F-415) : repris tout seul si le devis est vide. */
  fromTender?: string | null;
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
  /** Client MENAO : l'assistante peut lui poser une question (F-483). */
  clientHasAccount?: boolean;
  /** Année de construction du logement, si le client l'a donnée. */
  homeYear?: number | null;
  /** TVA proposée par « Mes réglages de devis » (F-236) ; null : aucun taux proposé. */
  proposedVatBp?: number | null;
  /** Remise et note du brouillon enregistré (lot 111). */
  initialTerms?: QuoteTerms;
  /** Derniers devis envoyés : propositions, « Mes articles » et « Oublis possibles ». */
  pastQuotes?: readonly (PastQuote & { sentOn: string; lines: readonly QuoteLineInput[] })[];
  /** Patron : ses modèles de devis (lot 111, ADR 0466). */
  templates?: boolean;
  /** Contenu affiché, et `busy` : quelque chose est en train d'être saisi (mode appli, ADR 0411). */
  onStateChange?: (state: { busy: boolean; content: string }) => void;
  /** Brouillon enregistré : les autres écrans en cache se relisent. */
  onSaved?: () => void;
  /** Ce qui vient d'être enregistré ou écarté : rouvert juste après, l'éditeur repart de là. */
  onStored?: (stored: Partial<StoredQuote>) => void;
  /** Ouvre l'aperçu (par défaut, page du serveur) ; mode appli : écran du navigateur (ADR 0416). */
  onPreview?: (href: string) => void;
  /** En-tête de la page (retour, titre, étapes), où se dit l'état de l'enregistrement (F-454). */
  header?: QuoteHeaderProps | null;
  /** Note technique du devis (F-470), une fois qu'il a des lignes. */
  noteHref?: string;
  /** Rappel du logo manquant, sous la marge. */
  logo?: ReactNode;
}) {
  const assistant = useAssistant();
  const router = useRouter();
  const counter = useRef(initialLines.length);
  const [lines, setLines] = useState<Line[]>(() =>
    initialLines.map((line, i) => ({ ...line, ...(initialCosts[i] ?? {}), key: `l${i}` })),
  );
  const [terms, setTerms] = useState<QuoteTerms>(initialTerms);
  /** Change quand la remise ou la note changent sans l'artisan : leurs champs repartent de là. */
  const [termsVersion, setTermsVersion] = useState(0);
  /** Remise ou note ouvertes depuis « Ajouter », ou restées ouvertes une fois vidées. */
  const [openedTerms, setOpenedTerms] = useState(NO_OPENED);
  /** « Ranger » : des flèches sur chaque ligne. */
  const [arranging, setArranging] = useState(false);
  // « TVA du devis » (F-236, lot 95) : taux de tout le devis ; une ligne peut en garder un autre.
  const [quoteVat, setQuoteVat] = useState(() =>
    quoteVatBp(initialLines, allowedVatRates(assujettiTva), proposedVatBp),
  );

  // Enregistrement (lot 111). Contenu refusé par le serveur : pas de nouvel essai tant qu'il ne
  // change pas. Perdu faute de réseau, il est retenté toutes les cinq secondes (F-377).
  const [snapshot, setSnapshot] = useState(() =>
    editorContent(initialLines, initialCosts, initialTerms),
  );
  const [failed, setFailed] = useState<{ content: string; lost: boolean } | null>(null);
  const [hasSaved, setHasSaved] = useState(saved);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [generating, startGenerating] = useTransition();
  /** Enregistrement en route : le même contenu ne part pas deux fois. */
  const sending = useRef<{ content: string; done: Promise<boolean> } | null>(null);

  // « Annuler » : états d'avant chaque geste.
  const [history, setHistory] = useState<Snapshot[]>([]);
  const undoing = useRef(false);
  const last = useRef<(Snapshot & { content: string; at: number }) | null>(null);

  // Ce qui est ouvert, dit, ou vient d'arriver.
  const [opened, setOpened] = useState<OpenedLine | null>(null);
  const formHandle = useRef<LineFormHandle>(null);
  const [tenderToTake, setTenderToTake] = useState(
    initialLines.length === 0 && tenders.some(({ id }) => id === fromTender) ? fromTender : null,
  );
  const [panel, setPanel] = useState<"dictation" | "articles" | "templates" | "tender" | null>(
    tenderToTake ? "tender" : null,
  );
  /** Texte dicté : gardé si le tiroir se ferme, vidé une fois ses lignes au devis. */
  const [dictated, setDictated] = useState(savedDictation ?? "");
  /** Texte dicté déjà gardé en base. */
  const keptDictation = useRef(savedDictation ?? "");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(NOTHING);
  /** Élément à retrouver au clavier une fois le formulaire refermé. */
  const [backTo, setBackTo] = useState<{ id: string } | null>(null);
  /** Dit aux lecteurs d'écran pendant « Ranger ». */
  const [spoken, setSpoken] = useState("");
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(NOTHING);

  // Devis avec Manon (ADR 0234) : lignes de l'appel en cours, remplacées à chaque proposition ;
  // brouillon à clore dès que le devis est enregistré.
  const camille = useRef<Set<string>>(new Set());
  const voiceUsed = useRef(false);
  const [pendingDraft, setPendingDraft] = useState(voiceDraft?.length ? voiceDraft : null);
  // Brouillon préparé par MENAO (ADR 0433) : repris à l'enregistrement, ou écarté.
  /** Lignes reprises d'un DPGF : elles ont aussi une origine, mais ne sont pas du brouillon. */
  const tenderKeys = useRef(new Set<string>());
  const autoUsed = useRef(fromAutoDraft);
  const [autoBanner, setAutoBanner] = useState(fromAutoDraft);
  const [pendingAuto, setPendingAuto] = useState(autoDraft?.length ? autoDraft : null);
  // Brouillon ouvert tel quel : pas encore enregistré, il doit pouvoir l'être sans retouche. Ce
  // n'est pas une modification à perdre (il reste prêt en base), d'où un état à part de `dirty`.
  const [autoToSave, setAutoToSave] = useState(fromAutoDraft);

  const plain: QuoteLineInput[] = lines.map(withoutKey);
  const costs: LineCost[] = lines.map(lineCost);
  const content = editorContent(plain, costs, terms);
  const contentOf = (next: readonly Line[]) =>
    editorContent(next.map(withoutKey), next.map(lineCost), terms);
  const dirty = content !== snapshot;
  const autoError = failed?.content === content;
  const retrying = autoError && failed.lost;
  const unsaved = dirty || autoToSave;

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
  const marginOf = quoteMargin(
    lines.map((l) => ({
      totalHtCents: lineTotalHtCents(l.quantityMilli, l.unitPriceHtCents),
      costCents: lineCostCents(l.unitCostCents ?? null, l.quantityMilli),
      isOption: l.isOption,
    })),
    totals.discountHtCents,
  );
  const sectionNames = [...new Set(plain.map((l) => l.section).filter((v): v is string => !!v))];
  const forgotten = forgottenLines(plain, pastQuotes)
    .map((f) => ({ ...f, key: f.line.designation }))
    .filter((f) => !dismissed.has(f.key));
  const blocking = blockingDraftLines(lines);
  const showMargin = margin !== null && lines.length > 0;
  const rates = allowedVatRates(assujettiTva);
  // Taux d'une nouvelle ligne : la TVA du devis (ou 0 % en franchise).
  const defaultVat = rates.includes(quoteVat) ? quoteVat : (rates.at(-1) ?? 0);
  const openedLine = opened?.key ? lines.find((l) => l.key === opened.key) : undefined;

  const newKey = () => `l${counter.current++}`;
  const say = (text: string, undoing: Pick<Notice, "until" | "restore"> = {}) =>
    setNotice({ id: counter.current++, text, ...undoing });

  // --- Lignes -----------------------------------------------------------------------------------

  /** Ajoute des lignes à la fin du devis, les éclaire et le dit, avec « Annuler ». */
  function append(added: readonly Omit<Line, "key">[], text: string) {
    const next = added.map((line) => ({ ...line, key: newKey() }));
    setLines((current) => [...current, ...next]);
    say(text, { until: contentOf([...lines, ...next]) });
    setRevealed(new Set(next.map((l) => l.key)));
    return next;
  }

  /** Ferme le formulaire en gardant ce qui y est tapé ; faux : il reste une erreur à corriger. */
  const leaveForm = () => formHandle.current?.commit() ?? true;

  function openLine(key: string, cost = false) {
    if (!leaveForm()) return;
    setOpened({ key, cost });
    setBackTo(null);
    setRevealed(NOTHING);
  }

  function addLine(preset: { section?: string; isOption?: boolean } = {}) {
    if (!leaveForm()) return;
    setOpened({
      key: null,
      id: counter.current++,
      section: preset.section?.trim() ?? "",
      isOption: preset.isOption ?? false,
    });
    setBackTo(null);
  }

  function closeForm() {
    setBackTo({ id: opened?.key ? lineId(opened.key) : ADD_LINE_ID });
    setOpened(null);
  }

  /** Ligne validée dans le formulaire : neuve, elle rejoint sa partie ; sinon elle est relue. */
  function submitLine(line: QuoteLineInput, cost: PrivateCost, after: AfterLine) {
    if (!openedLine) {
      const key = newKey();
      setLines((current) => insertQuoteLine(current, { ...line, ...cost, key }));
      setRevealed(new Set([key]));
      if (after !== "next") closeForm();
      return;
    }
    const { key, origin } = openedLine;
    // L'origine de la ligne reste (ADR 0433), l'artisan l'a relue.
    const next: Line = { ...line, ...cost, origin: verifiedOrigin(origin), key };
    const copy = after === "duplicate" ? { ...next, key: newKey() } : null;
    setLines((current) => current.flatMap((l) => (l.key === key ? [next, copy ?? []] : l)).flat());
    setRevealed(new Set([copy?.key ?? key]));
    if (copy) say(t.duplicated);
    closeForm();
  }

  /** Ouvrage « détaillé » de la bibliothèque : ses lignes ajoutées d'un coup (ADR 0294). */
  function addWork(added: readonly LibraryQuoteLine[]) {
    const section = opened?.key === null ? opened.section : "";
    const next = added.map((l): Line => ({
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
      ...(section ? { section } : {}),
      key: newKey(),
    }));
    setLines((current) => next.reduce<Line[]>((all, line) => insertQuoteLine(all, line), current));
    setRevealed(new Set(next.map((l) => l.key)));
  }

  /** « Mes articles » : choisis par l'artisan, au taux du devis, rien à relire. */
  function addArticles(picked: readonly PickedLine[]) {
    append(
      picked.map(({ line, cost }) => ({
        ...line,
        ...cost,
        section: undefined,
        isOption: undefined,
        vatRateBp: defaultVat,
      })),
      t.articles.added(picked.length),
    );
    setPanel(null);
  }

  /** Quantité ou prix corrigé dans le tableau. */
  function editLine(key: string, change: { quantityMilli: number } | { unitPriceHtCents: number }) {
    setLines((current) =>
      current.map((l) => {
        if (l.key !== key) return l;
        const next = { ...l, ...change };
        // Un prix tapé, même 0, est décidé. Une quantité seule laisse « À chiffrer » en attente.
        return "quantityMilli" in change && isBlockingDraftLine(l)
          ? next
          : { ...next, generated: false, origin: verifiedOrigin(l.origin) };
      }),
    );
  }

  /** Correction proposée à la relecture (F-483) : la ligne change et s'éclaire, « Annuler » la défait. */
  function correct(
    key: string,
    change: { quantityMilli: number } | { unitPriceHtCents: number } | { description: string },
  ) {
    if ("description" in change) {
      setLines((current) => current.map((l) => (l.key === key ? { ...l, ...change } : l)));
    } else {
      editLine(key, change);
    }
    setRevealed(new Set([key]));
  }

  const review = (l: Line): Line => ({
    ...l,
    generated: false,
    origin: verifiedOrigin(l.origin),
  });

  function validateLine(key: string) {
    setLines((current) => current.map((l) => (l.key === key ? review(l) : l)));
  }

  /**
   * « Tout valider » (F-265, point 37) : les lignes relues ne sont plus « À vérifier » ; une ligne
   * « À chiffrer » encore à 0 € attend son prix.
   */
  function validateAll() {
    setLines((current) =>
      current.map((l) => (toReview(l) && !isBlockingDraftLine(l) ? review(l) : l)),
    );
  }

  function duplicateLine(key: string) {
    const index = lines.findIndex((l) => l.key === key);
    const line = lines[index];
    if (!line) return;
    const copy = { ...line, key: newKey() };
    const next = [...lines.slice(0, index + 1), copy, ...lines.slice(index + 1)];
    setLines(next);
    say(t.duplicated, { until: contentOf(next) });
    setRevealed(new Set([copy.key]));
  }

  /** Suppression sans question : « Annuler » remet la ligne à sa place. */
  function removeLine(key: string) {
    const index = lines.findIndex((l) => l.key === key);
    const line = lines[index];
    if (!line) return;
    setLines(lines.filter((l) => l.key !== key));
    if (opened?.key === key) setOpened(null);
    setBackTo({ id: ADD_LINE_ID });
    say(t.removed(line.designation), {
      restore: () => {
        setLines((current) => [...current.slice(0, index), line, ...current.slice(index)]);
        setRevealed(new Set([key]));
      },
    });
  }

  /** « Ranger » : à la limite d'une partie, la ligne entre d'abord dans la partie voisine. */
  function moveLine(key: string, direction: -1 | 1) {
    const index = lines.findIndex((l) => l.key === key);
    const next = moveQuoteLine(lines, index, direction);
    setLines(next);
    const at = next.findIndex((l) => l.key === key);
    setSpoken(te.moved(next[at]?.designation ?? "", at + 1));
  }

  /** « Ranger », en bas de l'écran : les lignes reviennent sous les yeux, avec leurs flèches. */
  function arrange() {
    setArranging(true);
    document.getElementById(LINES_ID)?.scrollIntoView({ block: "start" });
  }

  function renameSection(indexes: readonly number[], name: string) {
    const keys = new Set(indexes.map((i) => lines[i]?.key));
    setLines(lines.map((l) => (keys.has(l.key) ? { ...l, section: name } : l)));
  }

  /** Change la TVA du devis : les lignes à ce taux suivent, les autres gardent le leur. */
  function changeVat(to: number) {
    if (to === quoteVat) return;
    const result = changeQuoteVat(lines, quoteVat, to);
    setLines(result.lines);
    setQuoteVat(to);
    if (result.changed === 0) return;
    say(
      [
        t.quoteVat.changed(result.changed, vatLabel(to)),
        result.kept > 0 ? t.quoteVat.kept(result.kept) : "",
      ]
        .filter(Boolean)
        .join(" "),
      { until: contentOf(result.lines) },
    );
  }

  /** Saisie d'une remise ou d'une note : vidée, elle reste ouverte jusqu'à sa croix. */
  function changeTerms(next: QuoteTerms) {
    setOpenedTerms((o) => ({
      discount: o.discount || hasDiscount(terms),
      note: o.note || Boolean(terms.note),
    }));
    setTerms(next);
  }

  function closeTerm(term: keyof OpenedTerms) {
    setOpenedTerms((o) => ({ ...o, [term]: false }));
    setTerms(
      term === "note"
        ? { ...terms, note: null }
        : { ...terms, discountPercentBp: null, discountAmountCents: null },
    );
  }

  function openExtra(extra: QuoteExtra) {
    if (extra === "retention") {
      setTerms({
        ...terms,
        retention: { mode: "retenue", percent: RETENTION_DEFAULT_PERCENT },
      });
    } else setOpenedTerms((o) => ({ ...o, [extra]: true }));
  }

  // --- Lignes proposées : dictée, Manon, modèles, appels d'offres, brouillon de MENAO -------------

  /**
   * Lignes de la dictée (F-265) : celles qui modifient une ligne du devis la remplacent à sa
   * place, les autres s'ajoutent à la fin. Cochées avant « Appliquer », elles sont relues : il ne
   * reste qu'à compléter les prix manquants (F-377).
   */
  function applyDictation(voice: VoiceLine[], removes: number[] = []) {
    const { updates, added, removed } = applyVoiceLines(lines, voice, removes);
    const dropped = new Set(removed);
    const changed = new Map(updates.map((u) => [u.index, u.line]));
    const appended = added.map((line): Line => ({ ...proposedLine(line, true), key: newKey() }));
    const next = [
      ...lines.flatMap((l, i): Line[] => {
        if (dropped.has(i)) return [];
        const line = changed.get(i);
        return [line ? { ...proposedLine(line, true), key: l.key } : l];
      }),
      ...appended,
    ];
    setLines(next);
    setPanel(null);
    // Le texte a servi : la prochaine dictée repart d'une feuille blanche.
    setDictated("");
    void keepDictation("");
    const toPrice = [...added, ...updates.map((u) => u.line)].filter(
      (l) => l.unitPriceHtCents === 0,
    );
    say(
      added.length + updates.length
        ? t.dictation.applied(added.length, updates.length, toPrice.length)
        : t.dictation.removedNotice(removed.length),
      { until: contentOf(next) },
    );
    setRevealed(
      new Set([
        ...updates.flatMap((u) => lines[u.index]?.key ?? []),
        ...appended.map((l) => l.key),
      ]),
    );
  }

  /** Texte dicté gardé en base jusqu'à ce qu'il serve ; vide : la copie gardée disparaît. */
  async function keepDictation(text: string): Promise<SaveQuoteResult> {
    const before = keptDictation.current;
    if (text.trim() === before.trim()) return { ok: true };
    keptDictation.current = text;
    if (text.trim()) {
      const result = await reachServer(saveDictation(chantierId, text));
      if (!result.ok) {
        keptDictation.current = before;
        return result;
      }
    } else await reachServer(deleteDictation(chantierId));
    onStored?.({ savedDictation: text.trim() ? text : null });
    return { ok: true };
  }

  /** Lignes proposées par Manon : la liste de l'appel en cours remplace la précédente. */
  function setCamilleLines(next: QuoteLineInput[]) {
    const previous = camille.current;
    const added = next.map((line): Line => ({ ...proposedLine(line, false), key: newKey() }));
    camille.current = new Set(added.map((line) => line.key));
    voiceUsed.current = true;
    setLines((current) => [...current.filter((l) => !previous.has(l.key)), ...added]);
    say(t.conversation.updated(assistant.name, added.length));
    setRevealed(new Set(camille.current));
  }

  /** Brouillon d'un appel précédent : ajouté au devis, ou écarté. */
  function resumeDraft(add: boolean) {
    if (add && pendingDraft) {
      append(
        pendingDraft.map((line) => proposedLine(line, false)),
        t.dictation.generated(pendingDraft.length),
      );
      voiceUsed.current = true;
    } else {
      void settleVoiceQuoteDrafts(chantierId);
      onStored?.({ voiceDraft: null });
    }
    setPendingDraft(null);
  }

  /** Postes chiffrés d'un DPGF (ADR 0289), ajoutés en lignes à relire, un lot par partie. */
  function addTender({ lines: posts, skipped, truncated }: TenderLines) {
    const added = append(
      posts.map((line) => proposedLine({ ...line, description: line.description ?? "" }, false)),
      t.fromTender.added(posts.length, skipped, truncated),
    );
    for (const { key } of added) tenderKeys.current.add(key);
    setTenderToTake(null);
    setPanel(null);
  }

  /** Lignes reprises d'un modèle ou d'un ancien devis : ajoutées à la fin, à relire. */
  function reuse(
    added: readonly (QuoteLineInput & PrivateCost)[],
    template?: { discountPercentBp: number | null; note: string | null },
  ) {
    append(
      // Taux du devis, pas celui de l'ancien devis (F-265, P2-22) ; sans prix, « À chiffrer ».
      added.map((line) => proposedLine({ ...line, vatRateBp: defaultVat }, false)),
      te.reused(added.length),
    );
    if (template && !hasTerms(terms)) {
      setTerms({
        ...terms,
        discountPercentBp: template.discountPercentBp,
        discountAmountCents: null,
        note: template.note,
      });
      setTermsVersion((v) => v + 1);
    }
    setPanel(null);
  }

  /** « Oublis possibles » : la ligne du dernier devis semblable, à relire. */
  function addForgotten(key: string) {
    const found = forgotten.find((f) => f.key === key);
    if (!found) return;
    append(
      [
        proposedLine(
          { ...found.line, section: undefined, isOption: undefined, vatRateBp: defaultVat },
          false,
        ),
      ],
      te.forgottenAdded(found.line.designation),
    );
    setDismissed((d) => new Set(d).add(key));
  }

  /** « Tout effacer » : les lignes du brouillon de MENAO disparaissent, le brouillon est écarté. */
  function clearAutoDraft() {
    if (!window.confirm(td.clearConfirm)) return;
    setLines((current) => current.filter((l) => !l.origin || tenderKeys.current.has(l.key)));
    setOpened(null);
    setAutoBanner(false);
    setAutoToSave(false);
    autoUsed.current = false;
    if (requestId) void settleQuoteDraft(requestId);
    // Rien d'enregistré : rouvert, l'éditeur ne repart pas du brouillon écarté.
    if (!hasSaved) onStored?.({ initialLines: [], initialCosts: [], fromAutoDraft: false });
  }

  /** Brouillon de MENAO arrivé après un devis enregistré : ajouté au devis, ou écarté. */
  function resumeAutoDraft(add: boolean) {
    if (add && pendingAuto) {
      append(
        pendingAuto.map((l) => ({
          ...withoutKey(l),
          unitCostCents: l.unitCostCents,
          workId: l.workId,
          origin: l.origin,
        })),
        t.dictation.generated(pendingAuto.length),
      );
      autoUsed.current = true;
    } else if (requestId) {
      void settleQuoteDraft(requestId);
      onStored?.({ autoDraft: null });
    }
    setPendingAuto(null);
  }

  // --- Enregistrement ----------------------------------------------------------------------------

  /** Enregistre ce qui est affiché ; faux si le serveur a refusé. */
  function persist(auto: boolean): Promise<boolean> {
    if (sending.current?.content === content) return sending.current.done;
    const done = send(auto).finally(() => {
      if (sending.current?.done === done) sending.current = null;
    });
    sending.current = { content, done };
    return done;
  }

  async function send(auto: boolean): Promise<boolean> {
    const payload = termsPayload(terms);
    const result = await reachServer(
      saveQuoteDraft(chantierId, plain, costs, payload, payload.retention),
    );
    if (!result.ok) {
      const lost = "lost" in result;
      setError(result.error);
      if (auto || lost) setFailed({ content, lost });
      return false;
    }
    setSnapshot(content);
    setHasSaved(true);
    setAutoToSave(false);
    setFailed(null);
    setError(null);
    onStored?.({
      initialLines: plain,
      initialCosts: costs,
      initialTerms: terms,
      saved: true,
      fromAutoDraft: false,
      ...(voiceUsed.current ? { voiceDraft: null } : {}),
      ...(autoUsed.current ? { autoDraft: null } : {}),
    });
    // Brouillons repris dans le devis enregistré : clos.
    if (voiceUsed.current) {
      voiceUsed.current = false;
      void settleVoiceQuoteDrafts(chantierId);
    }
    if (autoUsed.current && requestId) {
      autoUsed.current = false;
      void settleQuoteDraft(requestId);
    }
    onSaved?.();
    return true;
  }

  /** « Générer le devis » : enregistre les modifications, puis ouvre l'aperçu (F-20). */
  function generate() {
    setError(null);
    const here = window.location.pathname;
    startGenerating(async () => {
      if (unsaved && !(await persist(false))) return;
      // Éditeur quitté pendant l'enregistrement : l'aperçu ne s'ouvre pas sur un autre écran.
      if (window.location.pathname !== here) return;
      const href = `/pro/chantiers/${chantierId}/devis/apercu`;
      if (onPreview) onPreview(href);
      else router.push(href as AnyRoute);
    });
  }

  function undo() {
    const previous = history.at(-1);
    if (!previous) return;
    undoing.current = true;
    setHistory((h) => h.slice(0, -1));
    setLines(previous.lines);
    setQuoteVat(previous.vat);
    if (previous.terms !== terms) {
      setTerms(previous.terms);
      setTermsVersion((v) => v + 1);
    }
    setNotice(null);
  }

  // Dernière version des gestes, pour la minuterie, le clavier et la ligne encore ouverte.
  const latest = useRef({ autosave() {}, leave() {}, save() {}, generate() {}, undo() {} });
  useEffect(() => {
    latest.current = {
      autosave() {
        if (!autoError || retrying) startTransition(async () => void (await persist(true)));
      },
      leave() {
        if (dirty && (lines.length > 0 || hasSaved)) void persist(true);
        // Dictée pas encore utilisée : retrouvée à la prochaine ouverture.
        void keepDictation(dictated);
      },
      save() {
        startTransition(async () => void (await persist(false)));
      },
      generate,
      undo,
    };
  });

  /** Enregistrer ou générer avec une ligne encore ouverte : elle entre au devis d'abord. */
  function finish(action: "save" | "generate") {
    let ready = true;
    flushSync(() => {
      ready = leaveForm();
    });
    if (ready) latest.current[action]();
  }

  useEffect(() => {
    if (!dirty || pending || generating) return;
    if (lines.length === 0 && !hasSaved) return;
    const timer = window.setTimeout(
      () => latest.current.autosave(),
      retrying ? RETRY_MS : AUTOSAVE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [content, dirty, pending, generating, retrying, lines.length, hasSaved]);

  // Écran quitté dans la seconde qui suit un geste : il s'enregistre quand même.
  useEffect(() => () => latest.current.leave(), []);

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Modification à enregistrer, ligne ou tiroir ouverts : l'éditeur ne repart pas de zéro.
  const busy = dirty || pending || generating || opened !== null || panel !== null;
  useEffect(() => {
    onStateChange?.({ busy, content });
  }, [busy, content, onStateChange]);

  // « Annuler » (lot 111) : l'état d'avant chaque geste est gardé ; dans la remise et la note, les
  // frappes rapprochées (moins d'une seconde) comptent pour un seul geste.
  useEffect(() => {
    const now = Date.now();
    const previous = last.current;
    if (previous?.content === content) {
      // Taux du devis changé sans qu'aucune ligne ne suive : « Annuler » repart du bon taux.
      previous.vat = quoteVat;
      return;
    }
    if (previous) {
      const typing = previous.lines === lines && now - previous.at <= AUTOSAVE_MS;
      if (undoing.current) undoing.current = false;
      else if (!typing || history.length === 0) {
        const { lines: before, terms: termsBefore, vat } = previous;
        setHistory((h) => [
          ...h.slice(-(UNDO_MAX - 1)),
          { lines: before, terms: termsBefore, vat },
        ]);
      }
    }
    last.current = { lines, terms, vat: quoteVat, content, at: now };
  }, [content, lines, terms, quoteVat, history.length]);

  // ⌘Z ou Ctrl+Z hors d'un champ : défait le dernier geste, comme le bouton.
  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key.toLowerCase() !== "z" || !(event.metaKey || event.ctrlKey)) return;
      if (event.shiftKey || event.altKey) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.closest("input, textarea, select, [contenteditable], dialog")) return;
      event.preventDefault();
      latest.current.undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Ligne arrivée ou relue : remise sous les yeux, sans bouger la page si elle y est déjà.
  useEffect(() => {
    const [first] = revealed;
    if (first) document.getElementById(lineId(first))?.scrollIntoView({ block: "nearest" });
  }, [revealed]);

  // Formulaire refermé : le clavier reprend là où il en était.
  useEffect(() => {
    if (!backTo) return;
    const place = document.getElementById(backTo.id);
    const target = place?.querySelector<HTMLElement>("[data-line-open]") ?? place;
    target?.focus({ preventScroll: true });
  }, [backTo]);

  // --- Rendu ------------------------------------------------------------------------------------

  const empty = lines.length === 0;
  const undoNotice =
    notice?.restore ?? (notice?.until === content && history.length > 0 ? undo : undefined);
  const extras: QuoteExtra[] = [];
  if (!empty) {
    if (!openedTerms.discount && !hasDiscount(terms)) extras.push("discount");
    if (!openedTerms.note && !terms.note) extras.push("note");
    if (terms.retention === null) extras.push("retention");
  }
  const status = (
    <span
      role="status"
      className={`font-semibold ${
        dirty
          ? autoError
            ? "text-warning"
            : "text-muted-foreground"
          : hasSaved
            ? "text-success"
            : "text-muted-foreground"
      }`}
    >
      {dirty && (hasSaved || !empty)
        ? autoError
          ? te.autosaveError
          : te.autosaving
        : hasSaved
          ? t.statusSaved
          : t.statusDraft}
    </span>
  );
  const form = opened && (openedLine || opened.key === null) && (
    <QuoteLineForm
      key={opened.key ?? `nouvelle-${opened.id}`}
      handleRef={formHandle}
      title={
        opened.key !== null
          ? t.editLine
          : [opened.isOption ? te.addOption : t.addLine, opened.section].filter(Boolean).join(" · ")
      }
      initial={openedLine ?? null}
      initialCost={
        openedLine
          ? { unitCostCents: openedLine.unitCostCents ?? null, workId: openedLine.workId ?? null }
          : null
      }
      origin={openedLine && toReview(openedLine) ? (openedLine.origin ?? null) : null}
      section={opened.key === null ? opened.section : ""}
      isOption={opened.key === null && opened.isOption}
      rates={rates}
      defaultVat={defaultVat}
      sections={sectionNames}
      works={works}
      past={pastQuotes}
      menao={menao}
      showCost={margin !== null}
      startAtCost={opened.key !== null && opened.cost}
      canDuplicate={opened.key !== null}
      onSubmit={submitLine}
      onAddMany={addWork}
      onDelete={openedLine ? () => removeLine(openedLine.key) : undefined}
      onCancel={closeForm}
    />
  );

  return (
    <>
      {header && <QuoteHeader {...header} status={status} />}
      {/* Une colonne et la barre du total en bas ; le total à droite dès qu'il y a la place. */}
      <div className="@container/page flex flex-1 flex-col">
        <div className="mx-auto flex w-full max-w-app flex-1 flex-col gap-4 px-4 pt-4 sm:px-6 sm:pt-6 lg:px-10 @5xl/page:grid @5xl/page:grid-cols-[minmax(0,1fr)_23.25rem] @5xl/page:content-start @5xl/page:items-start @5xl/page:gap-x-6 @5xl/page:pb-12 @min-[110rem]/page:grid-cols-[minmax(0,1fr)_27rem]">
          <div className="flex min-w-0 flex-col gap-4 @5xl/page:gap-5">
            {pendingAuto && (
              <PendingLines
                text={td.pending(pendingAuto.length)}
                add={td.pendingAdd}
                discard={td.pendingDiscard}
                onAnswer={resumeAutoDraft}
              />
            )}
            {pendingDraft && (
              <PendingLines
                text={t.conversation.draft(assistant.name, pendingDraft.length)}
                add={t.conversation.draftAdd}
                discard={t.conversation.draftDiscard}
                onAnswer={resumeDraft}
              />
            )}
            {/* Le brouillon de MENAO se vérifie d'abord ; la relecture vient ensuite. */}
            {!autoBanner && (
              <QuoteReviewCard
                chantierId={chantierId}
                lines={lines}
                past={pastQuotes}
                homeYear={homeYear}
                client={clientFirstName}
                hasAccount={clientHasAccount}
                settled={hasSaved && !unsaved}
                onQuantity={(key, quantityMilli) => correct(key, { quantityMilli })}
                onPrice={(key, unitPriceHtCents) => correct(key, { unitPriceHtCents })}
                onPrecision={(key, text) => {
                  const line = lines.find((l) => l.key === key);
                  if (!line) return;
                  correct(key, {
                    description: [line.description?.trim(), text]
                      .filter(Boolean)
                      .join("\n")
                      .slice(0, QUOTE_LIMITS.descriptionMaxLength),
                  });
                }}
              />
            )}
            <QuoteLinesCard
              lines={lines}
              assujettiTva={assujettiTva}
              rates={rates}
              quoteVat={quoteVat}
              onVat={changeVat}
              marginAlertBp={margin === null ? undefined : margin.alertBp}
              draftFor={autoBanner ? (clientFirstName ?? fr.pro.followUp.yourClientFallback) : null}
              onValidateAll={validateAll}
              onClearDraft={clearAutoDraft}
              opened={opened}
              form={form}
              revealed={revealed}
              onRevealed={() => setRevealed(NOTHING)}
              onOpen={openLine}
              onAdd={addLine}
              onEdit={editLine}
              onValidate={validateLine}
              onDuplicate={duplicateLine}
              onDelete={removeLine}
              onMove={moveLine}
              onDrop={(from, to) => setLines(dropQuoteRow(lines, from, to))}
              onRenameSection={renameSection}
              arranging={arranging}
              onArranged={() => setArranging(false)}
              onUndo={history.length > 0 ? undo : undefined}
            />
            {!empty && (
              <TermsCard
                key={termsVersion}
                terms={terms}
                opened={openedTerms}
                discountHtCents={totals.discountHtCents}
                totalTtcCents={totals.totalTtcCents}
                onChange={changeTerms}
                onClose={closeTerm}
              />
            )}
            {/* Une nouvelle ligne ouverte prend toute l'attention. */}
            <QuoteAddCard
              tucked={opened?.key === null}
              onDictate={() => setPanel("dictation")}
              onArticles={() => setPanel("articles")}
              onLine={() => addLine()}
              onSection={(section) => addLine({ section })}
              onOption={() => addLine({ isOption: true })}
              extras={extras}
              onExtra={openExtra}
              onTemplates={margin !== null ? () => setPanel("templates") : undefined}
              onTender={tenders.length > 0 ? () => setPanel("tender") : undefined}
              onArrange={lines.length > 1 && !arranging ? arrange : undefined}
              conversation={
                conversation
                  ? (trigger) => (
                      <QuoteConversation
                        chantierId={chantierId}
                        assujettiTva={assujettiTva}
                        onStart={() => {
                          camille.current = new Set();
                        }}
                        onLines={setCamilleLines}
                        trigger={trigger}
                      />
                    )
                  : undefined
              }
            />
            <ForgottenPanel
              items={forgotten.map((f) => ({
                key: f.key,
                designation: f.line.designation,
                count: f.count,
                of: f.of,
              }))}
              onAdd={addForgotten}
            />
          </div>

          <div className="contents @5xl/page:sticky @5xl/page:top-6 @5xl/page:flex @5xl/page:flex-col @5xl/page:rounded-card @5xl/page:border @5xl/page:border-border @5xl/page:bg-surface @5xl/page:shadow-card">
            <QuoteTotalCard
              totals={totals}
              withOptions={withOptions}
              terms={terms}
              empty={empty}
              assujettiTva={assujettiTva}
              blocking={blocking}
              error={error}
              toSave={autoError || (autoToSave && !dirty)}
              saving={pending}
              generating={generating}
              tucked={opened !== null}
              onSave={() => finish("save")}
              onGenerate={() => finish("generate")}
              onPrice={() => {
                const first = lines.find(isBlockingDraftLine);
                if (first) openLine(first.key);
              }}
            />
            {(showMargin || logo || (noteHref && !empty)) && (
              <FoldGroup className="@5xl/page:rounded-t-none @5xl/page:border-0 @5xl/page:border-t @5xl/page:bg-transparent @5xl/page:shadow-none">
                {showMargin && (
                  <MarginPanel
                    margin={marginOf}
                    alertBp={margin.alertBp}
                    onAddCost={() => {
                      const first = lines.find(
                        (l) => lineCostCents(l.unitCostCents ?? null, l.quantityMilli) === null,
                      );
                      if (first) openLine(first.key, true);
                    }}
                  />
                )}
                {noteHref && !empty && (
                  <FoldRow
                    href={noteHref}
                    icon={NotebookPen}
                    title={fr.pro.note.title}
                    detail={fr.pro.note.row}
                  />
                )}
                {logo}
              </FoldGroup>
            )}
          </div>
        </div>
      </div>

      <p aria-live="polite" className="sr-only">
        {spoken}
      </p>
      <QuoteToast
        notice={notice && { id: notice.id, text: notice.text, undo: undoNotice }}
        onClose={() => setNotice(null)}
      />

      <QuoteArticlesPanel
        open={panel === "articles"}
        onClose={() => setPanel(null)}
        works={works}
        past={pastQuotes}
        menao={menao}
        onAdd={addArticles}
      />
      <Drawer
        open={panel === "templates"}
        onClose={() => setPanel(null)}
        title={te.templatesTitle}
        backLabel={te.templatesBack}
      >
        {panel === "templates" && (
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
        open={panel === "tender"}
        onClose={() => {
          setTenderToTake(null);
          setPanel(null);
        }}
        title={t.fromTender.label}
        backLabel={te.templatesBack}
      >
        {panel === "tender" && (
          <QuoteTenderPanel
            tenders={tenders}
            lineCount={lines.length}
            start={tenderToTake}
            onLines={addTender}
          />
        )}
      </Drawer>
      <Drawer
        open={panel === "dictation"}
        onClose={() => {
          setPanel(null);
          void keepDictation(dictated);
        }}
        title={t.dictation.title}
        backLabel={t.dictation.back}
      >
        {panel === "dictation" && (
          <QuoteDictation
            chantierId={chantierId}
            transcript={dictated}
            onTranscript={setDictated}
            onSave={keepDictation}
            defaultVatBp={defaultVat}
            existing={lines}
            onLines={applyDictation}
          />
        )}
      </Drawer>
    </>
  );
}

/** Lignes préparées ailleurs (Manon, brouillon de MENAO) : les ajouter au devis, ou les écarter. */
function PendingLines({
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
    <div className="flex flex-col gap-3 rounded-card border border-primary/30 bg-primary-softer px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-primary-strong">{text}</p>
      <div className="flex shrink-0 flex-wrap gap-2">
        <Button type="button" size="sm" block={false} onClick={() => onAnswer(true)}>
          {add}
        </Button>
        <Button
          type="button"
          variant="outline"
          size="sm"
          block={false}
          onClick={() => onAnswer(false)}
        >
          {discard}
        </Button>
      </div>
    </div>
  );
}
