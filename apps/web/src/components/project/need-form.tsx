"use client";

import {
  MAX_PROJECT_PHOTOS,
  PROJECT_TEXT_MAX_LENGTH,
  SUGGESTION_MIN_LENGTH,
  appendDescription,
  appendIdea,
  detectUrgency,
  matchNeedPhrases,
  needHelpLevel,
  remainingCompletion,
  resolveUrgency,
  type NeedIdea,
  type NeedPhrase,
  type UrgencyChoice,
} from "@menao/core";
import {
  ArrowRight,
  Camera,
  Check,
  Clock,
  House,
  MapPin,
  Paperclip,
  Plus,
  Ruler,
  Search,
  Siren,
  Sparkles,
  TriangleAlert,
  Wrench,
  X,
} from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Alert, Button, Hint } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { ensureSession, invokeFunction } from "@/lib/project/client";
import { describeProjectPhoto } from "@/lib/project/photo-description";
import { PHOTO_ACCEPT, selectPhotos, uploadProjectPhoto } from "@/lib/project/photos";
import { useNeedSuggestions } from "@/lib/project/suggestions";
import { loadTable } from "@/components/site-decors/search/analysis-table";
import { AnalysisScreen } from "./analysis-screen";
import { ClientAssistant } from "./client-assistant";
import { DictationButton, type DictationState } from "./dictation-button";
import { useSearchBridge, type UnderstoodRow } from "./search-bridge";
import { TradeChips } from "./trade-chips";

const t = fr.search;
const s = fr.search.suggestions;
const p = fr.search.proposals;
const u = fr.search.understanding;
const ph = fr.search.photoDescription;
const ur = fr.search.urgency;
const sp = fr.search.page;

type PhotoDraft =
  | { step: "reading" }
  | { step: "filled" }
  | { step: "ready"; description: string }
  | { step: "failed" };

type AnalyzeResult = { status: "ok"; projectId: string } | { status: string };

/**
 * Saisie du besoin (F-05, maquettes « Page de recherche – Saisie et dictée ») : texte ou dictée,
 * photos (trombone ou glisser-déposer), raccourcis métiers, puis écran « Analyse en cours ».
 */
export function NeedForm({
  trades,
  initialText = "",
  initialTrade = null,
  initialPhotos,
  rehire = null,
  fromPage = null,
  partnerCode = null,
  variant = "page",
  chips,
}: {
  trades: { code: string; label: string }[];
  initialText?: string;
  initialTrade?: string | null;
  /** Photos choisies dans la recherche de l'accueil (F-01) : jointes à l'arrivée. */
  initialPhotos?: File[];
  /** « Redemander un devis » : artisan d'un chantier précédent, seul à recevoir la demande. */
  rehire?: { artisanId: string; chantierId: string; name: string } | null;
  /** Recherche lancée depuis la fiche publique d'un artisan (ADR 0173, 0198) : seul à la recevoir. */
  fromPage?: { artisanId: string; name: string } | null;
  /** Programme Partenaires (F-59) : code lu dans l'adresse (`?p=`), transmis avec la demande. */
  partnerCode?: string | null;
  /**
   * « hero » : saisie du bandeau d'accueil du particulier (F-237, ADR 0435) : la carte seule, avec
   * « Trouver mon artisan » dans sa barre ; les pastilles de métiers fournies par `chips`.
   * « cover » : « Démarrer un chantier » de l'espace client (F-353), sur la même image : aide et
   * mention vie privée au bas de la carte, ce qui est compris en dessous, puis les métiers.
   * « search » : page /recherche (F-271, ADR 0467) : grande carte avec le bouton dans sa barre
   * (sous la carte sur téléphone), mention vie privée, pastilles « Tous les métiers » ; ce qui est
   * compris, les exemples et Clara sont dans les blocs voisins (`SearchBridge`).
   */
  variant?: "page" | "hero" | "cover" | "search";
  chips?: (selected: string | null, toggle: (code: string) => void) => ReactNode;
}) {
  const cover = variant === "cover";
  // Sur une image : petits textes blancs, bouton dans la barre de la carte.
  const hero = variant === "hero" || cover;
  const search = variant === "search";
  const bridge = useSearchBridge();
  // Demande directe (ADR 0198, P2-57) : l'artisan est choisi, pas de métier à chercher.
  const direct = rehire ?? fromPage;
  const router = useRouter();
  const [text, setText] = useState(initialText);
  const [tradeHint, setTradeHint] = useState<string | null>(initialTrade);
  const [photos, setPhotos] = useState<File[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [phase, setPhase] = useState<"idle" | "analyzing" | "photos">("idle");
  const [dragging, setDragging] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dictation, setDictation] = useState<DictationState>("idle");
  const fileInput = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const field = useRef<HTMLTextAreaElement>(null);
  const mirror = useRef<HTMLDivElement>(null);
  // Suggestions pendant la saisie (ADR 0177) : suite grisée dans le champ, idées en pastilles.
  const suggestion = useNeedSuggestions(text, phase === "idle" && dictation !== "listening");
  const [caretAtEnd, setCaretAtEnd] = useState(true);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [usedIdeas, setUsedIdeas] = useState<string[]>([]);
  // Propositions instantanées (ADR 0178) : demandes types dès les premiers mots, sans IA.
  const proposals = useMemo(() => (phase === "idle" ? matchNeedPhrases(text) : []), [phase, text]);
  const [highlight, setHighlight] = useState(-1);
  const [closedFor, setClosedFor] = useState<string | null>(null);
  const showProposals = focused && proposals.length > 0 && closedFor !== text;
  const completion =
    suggestion && focused && caretAtEnd && !showProposals && dismissed !== suggestion.base
      ? remainingCompletion(suggestion.base, suggestion.completion, text)
      : null;
  const ideas =
    suggestion && text.trim().length >= SUGGESTION_MIN_LENGTH
      ? suggestion.ideas.filter((idea) => !usedIdeas.includes(`${suggestion.base}|${idea.label}`))
      : [];

  // Curseur à placer dès que le champ affiche le nouveau texte, avant la frappe suivante.
  const pendingSelection = useRef<[number, number] | null>(null);
  useLayoutEffect(() => {
    const selection = pendingSelection.current;
    const element = field.current;
    if (!selection || !element) return;
    pendingSelection.current = null;
    element.focus();
    element.setSelectionRange(selection[0], selection[1]);
  }, [text]);

  /** Texte modifié par une suggestion, puis curseur placé (fin du texte ou endroit à compléter). */
  function replaceText(next: string, select: [number, number] | null = null) {
    const value = next.slice(0, PROJECT_TEXT_MAX_LENGTH);
    const selection = select ?? [value.length, value.length];
    pendingSelection.current = selection;
    setText(value);
    setCaretAtEnd(selection[1] === value.length);
  }

  function chooseProposal(proposal: NeedPhrase) {
    const next = `${proposal.text} `;
    setClosedFor(next);
    setHighlight(-1);
    replaceText(next);
  }

  function acceptCompletion() {
    if (completion) replaceText(text + completion);
  }

  // Compréhension en direct (ADR 0179) : ce qui a été compris, et la question qui manque.
  const [answered, setAnswered] = useState<string[]>([]);
  const understood =
    suggestion && text.trim().length >= SUGGESTION_MIN_LENGTH ? suggestion.understood : null;
  const understoodItems = understood
    ? [
        {
          icon: Wrench,
          label: understood.trade
            ? (trades.find((trade) => trade.code === understood.trade)?.label ?? null)
            : null,
        },
        { icon: House, label: understood.room },
        { icon: MapPin, label: understood.city },
        { icon: Ruler, label: understood.surface },
        { icon: Clock, label: understood.timing },
      ].filter((item): item is { icon: typeof Wrench; label: string } => Boolean(item.label))
    : [];
  const question =
    understood && suggestion?.question && !answered.includes(`${suggestion.base}|q`)
      ? suggestion.question
      : null;

  function answerQuestion(answer: NeedIdea) {
    if (suggestion) setAnswered((done) => [...done, `${suggestion.base}|q`]);
    const next = appendIdea(text, answer.insert);
    replaceText(next.text, next.select);
  }

  function addIdea(idea: NeedIdea) {
    if (suggestion) setUsedIdeas((used) => [...used, `${suggestion.base}|${idea.label}`]);
    const next = appendIdea(text, idea.insert);
    replaceText(next.text, next.select);
  }

  // Page de saisie (F-271) : ce qui est compris s'affiche dans « Ce que MENAO comprend ».
  const understoodRows: UnderstoodRow[] = understood
    ? [
        {
          key: sp.understanding.trade,
          value: understood.trade
            ? (trades.find((trade) => trade.code === understood.trade)?.label ?? null)
            : null,
        },
        { key: sp.understanding.city, value: understood.city },
        { key: sp.understanding.room, value: understood.room },
        { key: sp.understanding.surface, value: understood.surface },
        { key: sp.understanding.timing, value: understood.timing },
      ].flatMap((row): UnderstoodRow[] => (row.value ? [{ key: row.key, value: row.value }] : []))
    : [];
  const rowsKey = JSON.stringify(understoodRows);
  const setBridgeRows = search ? bridge?.setUnderstood : undefined;
  useEffect(() => {
    setBridgeRows?.(JSON.parse(rowsKey) as UnderstoodRow[]);
  }, [setBridgeRows, rowsKey]);

  const setBridgeDraft = search ? bridge?.setDraft : undefined;
  useEffect(() => setBridgeDraft?.(text), [setBridgeDraft, text]);

  // Exemple choisi ou demande préparée par Clara : le texte remplace la saisie.
  const registerFill = search ? bridge?.register : undefined;
  useEffect(() => {
    if (!registerFill) return;
    registerFill((value) => {
      replaceText(value.text);
      setClosedFor(value.text.slice(0, PROJECT_TEXT_MAX_LENGTH));
      if (value.trade && trades.some((trade) => trade.code === value.trade)) {
        setTradeHint(value.trade);
      }
    });
    return () => registerFill(null);
  }, [registerFill, trades]);

  const previews = useMemo(() => photos.map((p) => URL.createObjectURL(p)), [photos]);
  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  // Urgence (F-128, ADR 0279) : repérée dans le texte dès la saisie, ou réglée par le particulier
  // avec le bouton « Urgent » ; son choix passe avant ce qui est repéré.
  const [urgencyChoice, setUrgencyChoice] = useState<UrgencyChoice>("auto");
  const detectedUrgency = useMemo(() => detectUrgency(text), [text]);
  const urgent = resolveUrgency(urgencyChoice, detectedUrgency !== null);
  const urgencyDetected = urgent && urgencyChoice === "auto" ? detectedUrgency : null;

  function toggleUrgency() {
    // Retirée : « non » seulement s'il y a quelque chose à contredire dans le texte.
    setUrgencyChoice(urgent ? (detectedUrgency ? "non" : "auto") : "oui");
  }

  // Écran d'analyse : sa table se charge dès qu'une vraie description s'écrit.
  const writing = text.trim().length >= SUGGESTION_MIN_LENGTH;
  useEffect(() => {
    if (writing) loadTable();
  }, [writing]);

  const help = needHelpLevel(text);
  const canAddPhotos = photos.length < MAX_PROJECT_PHOTOS;

  // Photo → description (ADR 0180) : tant que la description est courte, la première photo jointe
  // est décrite par l'IA ; le texte vide est rempli, sinon la description est proposée.
  const [photoDraft, setPhotoDraft] = useState<PhotoDraft | null>(null);
  const currentText = useRef(text);
  useEffect(() => {
    currentText.current = text;
  }, [text]);

  async function describePhoto(file: File) {
    setPhotoDraft({ step: "reading" });
    const description = await describeProjectPhoto(file);
    if (!description) return setPhotoDraft({ step: "failed" });
    if (currentText.current.trim()) return setPhotoDraft({ step: "ready", description });
    setPhotoDraft({ step: "filled" });
    replaceText(`${description} `);
  }

  function addFiles(files: File[]) {
    const selection = selectPhotos(files, photos.length, t.photos);
    setPhotos((prev) => [...prev, ...selection.accepted]);
    setErrors(selection.errors);
    const first = selection.accepted[0];
    if (first && needHelpLevel(text) !== "suffisant" && photoDraft?.step !== "reading") {
      void describePhoto(first);
    }
  }

  // Venue de l'accueil avec des photos : jointes une fois la page affichée, la première est décrite.
  const arrived = useRef(initialPhotos);
  useEffect(() => {
    const files = arrived.current;
    arrived.current = undefined;
    if (files?.length) addFiles(files);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule fois, à l'arrivée
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    setErrors([]);
    setPhase("analyzing");
    const session = await ensureSession();
    if (!session) {
      setPhase("idle");
      return setErrors([t.errors.session]);
    }
    const result = await invokeFunction<AnalyzeResult>(session.supabase, "analyze-need", {
      description: text,
      tradeHint,
      ...(rehire
        ? { preferredArtisanId: rehire.artisanId, fromChantierId: rehire.chantierId }
        : fromPage
          ? { preferredArtisanId: fromPage.artisanId, fromPublicPage: true }
          : {}),
      ...(partnerCode ? { partnerCode } : {}),
      ...(urgencyChoice === "auto" ? {} : { urgency: urgencyChoice }),
    });
    if (result.status !== "ok" || !("projectId" in result)) {
      setPhase("idle");
      const key = result.status as keyof typeof t.errors;
      return setErrors([t.errors[key] ?? t.errors.unavailable]);
    }
    let failed = false;
    if (photos.length) {
      setPhase("photos");
      for (const photo of photos) {
        if ((await uploadProjectPhoto(session, result.projectId, photo)) !== "ok") failed = true;
      }
    }
    router.push(`/recherche/${result.projectId}${failed ? "?photos=erreur" : ""}` as Route);
  }

  const active = focused || text.length > 0 || dictation === "listening";
  // Marges du champ, reprises par la suite grisée qui le double.
  const fieldPadding = search
    ? "px-3.5 pt-3.5 text-base sm:px-[1.125rem] sm:pt-[1.125rem]"
    : "px-5 pt-5 text-[1.0625rem]";

  const helpLine = (
    <div id="description-help" aria-live="polite" className="w-full">
      {help === "suffisant" ? (
        <p className="flex items-start gap-1.5 text-xs text-primary-strong">
          <Sparkles aria-hidden="true" className="mt-px size-3.5 shrink-0" />
          {t.helpEnough}
        </p>
      ) : (
        <Hint>{help === "vide" ? t.helpEmpty : t.helpShort}</Hint>
      )}
    </div>
  );
  // Sur l'image, ce qui suit la saisie est posé sur une carte blanche.
  const onCover = cover ? "rounded-[1.25rem] bg-surface px-4 py-3 shadow-card" : "";

  return (
    <>
      <form
        onSubmit={submit}
        className={`flex w-full flex-col gap-4 ${search ? "sm:gap-3.5" : "items-center"}`}
        noValidate
      >
        {direct && (
          <div className="w-full text-left">
            <Alert tone="info">{t.rehire(direct.name)}</Alert>
          </div>
        )}
        {errors.map((message) => (
          <div key={message} className="w-full">
            <Alert tone="error">{message}</Alert>
          </div>
        ))}

        <div
          className="relative w-full"
          onDragEnter={(e) => {
            if (!e.dataTransfer.types.includes("Files")) return;
            dragDepth.current += 1;
            setDragging(true);
          }}
          onDragOver={(e) => e.preventDefault()}
          onDragLeave={() => {
            dragDepth.current = Math.max(0, dragDepth.current - 1);
            if (dragDepth.current === 0) setDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            dragDepth.current = 0;
            setDragging(false);
            if (canAddPhotos) addFiles(Array.from(e.dataTransfer.files));
          }}
        >
          <div
            className={
              search
                ? `rounded-[1.75rem] border bg-surface p-1.5 text-left shadow-[0_1px_2px_rgb(16_23_40/0.08),0_24px_48px_-22px_rgb(8_16_48/0.4)] transition-colors sm:p-2 ${
                    urgent ? "border-warning" : active ? "border-primary" : "border-transparent"
                  }`
                : `rounded-[1.375rem] border bg-surface text-left shadow-[0_12px_32px_rgb(17_23_40/0.06)] transition-[border-color,box-shadow] ${
                    urgent
                      ? "border-danger"
                      : active
                        ? "border-primary shadow-focus"
                        : "border-border"
                  }`
            }
          >
            {photos.length > 0 && (
              <ul
                aria-label={t.photos.count(photos.length)}
                className={`flex flex-wrap gap-2 ${search ? "px-3.5 pt-3.5" : "px-4 pt-4"}`}
              >
                {previews.map((url, index) => (
                  <li key={url} className="relative">
                    {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob:) */}
                    <img src={url} alt="" className="size-14 rounded-lg object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== index))}
                      aria-label={t.photos.remove(index + 1)}
                      className="absolute -top-1.5 -right-1.5 inline-flex size-6 items-center justify-center rounded-full bg-foreground text-white shadow-raised"
                    >
                      <X aria-hidden="true" className="size-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <label htmlFor="description" className="sr-only">
              {t.label}
            </label>
            <div className="relative">
              {/* Suite proposée, en gris derrière le texte (même police, même retour à la ligne). */}
              <div
                ref={mirror}
                aria-hidden="true"
                className={`champ-tactile pointer-events-none absolute inset-0 overflow-hidden pb-2 leading-relaxed break-words whitespace-pre-wrap sm:text-lg ${fieldPadding}`}
              >
                <span className="text-transparent">{text}</span>
                {completion && <span className="text-subtle-foreground">{completion}</span>}
              </div>
              <textarea
                ref={field}
                id="description"
                name="description"
                rows={3}
                maxLength={PROJECT_TEXT_MAX_LENGTH}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setHighlight(-1);
                  setCaretAtEnd(e.target.selectionEnd === e.target.value.length);
                }}
                onSelect={(e) =>
                  setCaretAtEnd(
                    e.currentTarget.selectionStart === e.currentTarget.value.length &&
                      e.currentTarget.selectionEnd === e.currentTarget.value.length,
                  )
                }
                onKeyDown={(e) => {
                  if (showProposals) {
                    const count = proposals.length;
                    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                      e.preventDefault();
                      setHighlight((current) =>
                        e.key === "ArrowDown"
                          ? (current + 1) % count
                          : current <= 0
                            ? count - 1
                            : current - 1,
                      );
                      return;
                    }
                    const chosen = proposals[highlight];
                    if (e.key === "Enter" && chosen) {
                      e.preventDefault();
                      chooseProposal(chosen);
                      return;
                    }
                    if (e.key === "Escape") {
                      setClosedFor(text);
                      return;
                    }
                  }
                  if (!completion || !suggestion) return;
                  if ((e.key === "Tab" && !e.shiftKey) || e.key === "ArrowRight") {
                    e.preventDefault();
                    acceptCompletion();
                  } else if (e.key === "Escape") {
                    setDismissed(suggestion.base);
                  }
                }}
                onScroll={(e) => {
                  if (mirror.current) mirror.current.scrollTop = e.currentTarget.scrollTop;
                }}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                placeholder={
                  dictation === "listening" ? t.listening : search ? sp.placeholder : t.placeholder
                }
                aria-describedby={variant === "hero" ? undefined : "description-help"}
                aria-autocomplete="list"
                aria-controls={showProposals ? "need-proposals" : undefined}
                aria-activedescendant={
                  showProposals && highlight >= 0 ? `need-proposal-${highlight}` : undefined
                }
                className={`relative block w-full resize-none bg-transparent pb-2 leading-relaxed text-foreground placeholder:text-subtle-foreground focus:outline-none sm:text-lg ${fieldPadding} ${
                  search ? "min-h-[6.875rem] sm:min-h-[8.25rem]" : "min-h-36 sm:min-h-28"
                }`}
              />
            </div>
            <div
              className={`flex items-center border-t border-border ${
                // Cadre étroit (iPad à l'horizontale) : la rangée se resserre au lieu de déborder.
                search ? "@container/tools gap-2 p-1.5 sm:p-2" : "gap-2.5 px-3.5 py-3"
              } ${hero ? "flex-wrap" : ""}`}
            >
              <label
                className={`inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border transition-colors ${search ? "text-label" : "text-muted-foreground"} hover:border-border-strong hover:text-foreground has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/20 ${
                  canAddPhotos ? "cursor-pointer" : "cursor-not-allowed opacity-50"
                }`}
                title={t.photos.hint}
              >
                {hero || search ? (
                  <Camera aria-hidden="true" className="size-[1.125rem]" />
                ) : (
                  <Paperclip aria-hidden="true" className="size-4" />
                )}
                <span className="sr-only">{t.attach}</span>
                <input
                  ref={fileInput}
                  type="file"
                  accept={PHOTO_ACCEPT}
                  multiple
                  disabled={!canAddPhotos}
                  className="sr-only"
                  onChange={(e) => {
                    addFiles(Array.from(e.target.files ?? []));
                    e.target.value = "";
                  }}
                />
              </label>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={toggleUrgency}
                aria-pressed={urgent}
                className={`inline-flex min-h-11 shrink-0 items-center rounded-full border text-sm transition-colors focus-visible:ring-4 focus-visible:outline-none ${
                  search
                    ? urgent
                      ? "gap-1.5 border-warning bg-warning-soft px-3 font-bold text-warning focus-visible:ring-warning/20 sm:px-3.5"
                      : "gap-1.5 border-border bg-surface px-3 font-semibold text-label hover:bg-background focus-visible:ring-primary/20 sm:px-3.5"
                    : urgent
                      ? "gap-2 border-danger bg-danger-soft px-4 font-bold text-danger focus-visible:ring-danger/20"
                      : "gap-2 border-border-strong bg-surface px-4 font-semibold text-foreground hover:bg-background focus-visible:ring-primary/20"
                }`}
              >
                <Siren aria-hidden="true" className={search ? "size-4" : "size-[1.0625rem]"} />
                <span
                  className={search && completion ? "sm:@max-[31.5rem]/tools:sr-only" : undefined}
                >
                  {ur.button}
                </span>
                {urgent && <Check aria-hidden="true" strokeWidth={3} className="size-3.5" />}
              </button>
              {completion && (
                <button
                  type="button"
                  // Le champ garde le focus : la suite reste affichée jusqu'au clic.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={acceptCompletion}
                  aria-label={s.acceptAria(completion.trim())}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-primary-soft px-3 text-xs font-medium text-primary-strong transition-colors hover:bg-primary hover:text-primary-foreground"
                >
                  <ArrowRight aria-hidden="true" className="size-3.5" />
                  <span
                    className={`hidden sm:inline ${search ? "sm:@max-[38.5rem]/tools:hidden" : ""}`}
                  >
                    {s.accept}
                  </span>
                  <kbd
                    className={`hidden rounded border border-current/30 px-1 font-sans text-[0.6875rem] sm:inline ${search ? "sm:@max-[38.5rem]/tools:hidden" : ""}`}
                  >
                    Tab
                  </kbd>
                </button>
              )}
              <div className="ml-auto">
                <DictationButton
                  onText={(spoken) =>
                    setText((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken))
                  }
                  onError={(message) => setErrors(message ? [message] : [])}
                  onStateChange={setDictation}
                  look={search ? "search" : "default"}
                />
              </div>
              {search && (
                <button
                  type="submit"
                  disabled={!text.trim() || phase !== "idle"}
                  className="hidden h-12 min-w-0 items-center gap-2 rounded-full bg-primary px-[1.375rem] @max-[31.5rem]/tools:px-4 text-base font-bold text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none disabled:opacity-60 sm:inline-flex"
                >
                  <span className="truncate">
                    {direct ? t.submitDirect(direct.name) : t.submit}
                  </span>
                  <ArrowRight
                    aria-hidden="true"
                    className={`size-[1.125rem] shrink-0 ${completion ? "@max-[31.5rem]/tools:hidden" : "@max-[29rem]/tools:hidden"}`}
                  />
                </button>
              )}
              {hero && (
                <button
                  type="submit"
                  disabled={!text.trim() || phase !== "idle"}
                  // Téléphone : sur sa propre ligne, toute la largeur (la barre ne déborde plus).
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-primary-strong px-4 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none disabled:opacity-60 max-sm:basis-full sm:px-5"
                >
                  <Search aria-hidden="true" className="size-4" />
                  {direct ? t.submitDirect(direct.name) : fr.clientSpace.hero.submit}
                </button>
              )}
            </div>
            {cover && (
              <div className="flex flex-col gap-1.5 border-t border-border px-5 py-3.5 3xl:*:text-sm">
                {helpLine}
                <p className="text-xs text-muted-foreground">{t.privacy}</p>
              </div>
            )}
          </div>

          {showProposals && (
            <ul
              id="need-proposals"
              role="listbox"
              aria-label={p.label}
              className="absolute inset-x-0 top-full z-20 mt-2 animate-menao-fade-up overflow-hidden rounded-[1.25rem] border border-border bg-surface py-1.5 text-left shadow-raised"
            >
              {proposals.map((proposal, index) => (
                <li
                  key={proposal.text}
                  id={`need-proposal-${index}`}
                  role="option"
                  aria-selected={index === highlight}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setHighlight(index)}
                  onClick={() => chooseProposal(proposal)}
                  className={`flex cursor-pointer items-center gap-3 px-4 py-2.5 text-[0.9375rem] ${
                    index === highlight ? "bg-primary-soft text-primary-strong" : "text-foreground"
                  }`}
                >
                  <Search aria-hidden="true" className="size-4 shrink-0 text-subtle-foreground" />
                  {proposal.text}
                </li>
              ))}
            </ul>
          )}

          {dragging && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-[1.25rem] border-2 border-dashed border-primary bg-primary-soft/95 text-sm font-medium text-primary-strong">
              <Paperclip aria-hidden="true" className="size-5" />
              {t.dropHere}
            </div>
          )}
        </div>

        {search && (
          <button
            type="submit"
            disabled={!text.trim() || phase !== "idle"}
            className="flex h-[3.25rem] w-full items-center justify-center gap-2 rounded-full bg-primary-strong px-4 text-lg font-bold text-white transition-colors hover:bg-primary-strong/90 focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none disabled:opacity-60 sm:hidden"
          >
            {direct ? t.submitDirect(direct.name) : t.submit}
            <ArrowRight aria-hidden="true" className="size-[1.125rem]" />
          </button>
        )}

        {urgent && (
          <div className="flex w-full animate-menao-fade-up flex-col gap-3 text-left">
            {urgencyDetected && (
              <div
                role="status"
                className={`flex items-start gap-3 rounded-2xl px-4 py-3.5 ${search ? "bg-warning-soft" : "bg-danger-soft"}`}
              >
                <span
                  aria-hidden="true"
                  className={`flex size-9 shrink-0 items-center justify-center rounded-[0.6875rem] bg-surface ${search ? "text-warning" : "text-danger"}`}
                >
                  <Siren className="size-[1.125rem]" />
                </span>
                <div className="flex min-w-0 flex-col items-start gap-0.5 text-sm leading-snug sm:text-[0.9375rem]">
                  <p className={`font-bold ${search ? "text-warning" : "text-danger"}`}>
                    {ur.detectedTitle(ur.reasons[urgencyDetected.reason])}
                  </p>
                  <p className="text-label">{ur.detectedBody}</p>
                  <button
                    type="button"
                    onClick={() => setUrgencyChoice("non")}
                    className="-mx-1 inline-flex min-h-9 items-center px-1 font-semibold text-foreground underline underline-offset-2 hover:text-primary-strong"
                  >
                    {ur.notUrgent}
                  </button>
                </div>
              </div>
            )}
            <p
              className={`flex items-start gap-2 text-[0.8125rem] leading-snug ${hero ? "text-white/90" : "text-muted-foreground"}`}
            >
              <TriangleAlert aria-hidden="true" className="mt-px size-4 shrink-0" />
              {ur.danger}
            </p>
          </div>
        )}

        {photoDraft && (
          <div aria-live="polite" className="w-full text-left">
            {photoDraft.step === "ready" ? (
              <div className="flex flex-wrap items-center gap-2 rounded-[1.25rem] border border-primary/20 bg-surface px-3.5 py-2.5 text-sm shadow-card">
                <Sparkles aria-hidden="true" className="size-4 shrink-0 text-primary" />
                <span className="font-medium text-primary-strong">{ph.fromPhoto}</span>
                <span className="text-foreground">{photoDraft.description}</span>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    setPhotoDraft(null);
                    replaceText(`${appendDescription(text, photoDraft.description)} `);
                  }}
                  className="ml-auto inline-flex min-h-8 items-center gap-1 rounded-full bg-primary-soft px-3 text-xs font-medium text-primary-strong transition-colors hover:bg-primary hover:text-primary-foreground"
                >
                  <Plus aria-hidden="true" className="size-3.5" />
                  {ph.add}
                </button>
              </div>
            ) : (
              <p
                className={`flex items-start gap-1.5 text-xs ${
                  hero
                    ? "text-white/90"
                    : photoDraft.step === "failed"
                      ? "text-muted-foreground"
                      : "text-primary-strong"
                }`}
              >
                <Sparkles
                  aria-hidden="true"
                  className={`mt-px size-3.5 shrink-0 ${
                    photoDraft.step === "reading" ? "animate-menao-pulse" : ""
                  }`}
                />
                {ph[photoDraft.step]}
              </p>
            )}
          </div>
        )}

        {(!hero || cover) && ((!search && understoodItems.length > 0) || question) && (
          <div
            className={`flex w-full animate-menao-fade-up flex-col gap-2.5 text-left ${onCover}`}
          >
            {!search && understoodItems.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs" aria-live="polite">
                <span className="inline-flex items-center gap-1 font-medium text-primary-strong">
                  <Sparkles aria-hidden="true" className="size-3.5" />
                  {u.title}
                </span>
                {understoodItems.map(({ icon: Icon, label }) => (
                  <span
                    key={label}
                    className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-1 font-medium text-primary-strong"
                  >
                    <Icon aria-hidden="true" className="size-3.5" />
                    {label}
                  </span>
                ))}
              </div>
            )}
            {question && (
              <div
                role="group"
                aria-label={question.label}
                className={`flex flex-wrap items-center gap-2 ${cover ? "" : "rounded-[1.25rem] border border-primary/20 bg-surface px-3.5 py-2.5 shadow-card"}`}
              >
                <span className="mr-1 text-sm font-medium text-foreground">{question.label}</span>
                {question.answers.map((answer) => (
                  <button
                    key={answer.label}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => answerQuestion(answer)}
                    className="inline-flex min-h-8 items-center rounded-full border border-border-strong bg-surface px-3 text-sm font-medium text-foreground transition-colors hover:border-primary hover:bg-primary-soft hover:text-primary-strong"
                  >
                    {answer.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {(!hero || cover) && ideas.length > 0 && (
          <div
            role="group"
            aria-label={s.ideasAria}
            className={`flex w-full animate-menao-fade-up flex-wrap items-center gap-2 text-left ${onCover}`}
          >
            <span className="text-xs font-medium text-muted-foreground">{s.ideas}</span>
            {ideas.map((idea) => (
              <button
                key={idea.label}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => addIdea(idea)}
                aria-label={s.addIdea(idea.label)}
                className="inline-flex min-h-8 items-center gap-1 rounded-full border border-primary/30 bg-surface px-3 text-xs font-medium text-primary-strong transition-colors hover:border-primary hover:bg-primary-soft"
              >
                <Plus aria-hidden="true" className="size-3.5" />
                {idea.label}
              </button>
            ))}
          </div>
        )}

        {cover ? (
          !direct && (
            <TradeChips
              look="cover"
              trades={trades}
              selected={tradeHint}
              onToggle={(code) => setTradeHint((current) => (current === code ? null : code))}
            />
          )
        ) : hero ? (
          chips?.(tradeHint, (code) => setTradeHint((current) => (current === code ? null : code)))
        ) : search ? (
          <>
            <div id="description-help" aria-live="polite" className="w-full empty:hidden">
              {help === "suffisant" ? (
                <p className="flex items-start gap-1.5 text-xs text-primary-strong">
                  <Sparkles aria-hidden="true" className="mt-px size-3.5 shrink-0" />
                  {t.helpEnough}
                </p>
              ) : help === "insuffisant" ? (
                <Hint>{t.helpShort}</Hint>
              ) : null}
            </div>
            {!direct && (
              <div className="mt-2 flex flex-col gap-2.5 sm:mt-1.5">
                <p className="text-sm font-semibold text-label">{t.tradesLegend}</p>
                <TradeChips
                  look="search"
                  trades={trades}
                  selected={tradeHint}
                  onToggle={(code) => setTradeHint((current) => (current === code ? null : code))}
                />
              </div>
            )}
          </>
        ) : (
          <>
            {helpLine}

            {!direct && (
              <TradeChips
                trades={trades}
                selected={tradeHint}
                onToggle={(code) => setTradeHint((current) => (current === code ? null : code))}
              />
            )}

            <Button
              type="submit"
              size="lg"
              block={false}
              disabled={!text.trim() || phase !== "idle"}
              className="mt-2"
            >
              {direct ? t.submitDirect(direct.name) : t.submit}
              {direct ? (
                <ArrowRight aria-hidden="true" className="size-4" />
              ) : (
                <Search aria-hidden="true" className="size-4" />
              )}
            </Button>
            <p className="max-w-xl text-center text-xs text-muted-foreground">{t.privacy}</p>
          </>
        )}
      </form>

      {/* Assistant des particuliers (ADR 0220) : sa demande préparée remplit le champ. */}
      {phase === "idle" && (variant === "page" || cover) && (
        <ClientAssistant
          trades={trades}
          onImage={cover}
          onUseDraft={(draft) => {
            setText(draft.description);
            if (draft.trade) setTradeHint(draft.trade);
            pendingSelection.current = [draft.description.length, draft.description.length];
          }}
        />
      )}

      {phase !== "idle" && (
        <AnalysisScreen
          photos={phase === "photos"}
          text={text}
          understood={{
            trade:
              trades.find((trade) => trade.code === (tradeHint ?? understood?.trade))?.label ??
              null,
            city: understood?.city ?? null,
            timing: understood?.timing ?? null,
            room: understood?.room,
            surface: understood?.surface,
          }}
          shots={previews}
          urgent={urgent}
          urgencyExcerpt={detectedUrgency?.excerpt ?? null}
        />
      )}
    </>
  );
}
