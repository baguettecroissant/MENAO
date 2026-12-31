"use client";

import {
  BUDGET_TRANCHES,
  canSearchArtisans,
  detectedCriteria,
  detectUrgency,
  highlightParts,
  LIEU_TYPES,
  MAX_PROJECT_LOTS,
  MAX_PROJECT_PHOTOS,
  PROJECT_TEXT_MAX_LENGTH,
  requestCompletion,
  SURFACE_TRANCHES,
  type AnalysisHints,
  type CompletedSection,
} from "@menao/core";
import type { ProjectCriteriaInput } from "@menao/validation";
import {
  ArrowRight,
  Camera,
  Check,
  CircleCheck,
  MessageSquareText,
  Plus,
  Siren,
  TriangleAlert,
  X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useId, useState, useTransition, type ReactNode } from "react";
import { Autocomplete } from "@/components/autocomplete";
import { LogoMark, LogoWordmark } from "@/components/brand/logo";
import { LaunchDialog } from "@/components/site/launch-announcement";
import { TokenPicker } from "@/components/project/token-picker";
import { Alert, Button, Hint, Select, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  searchAddresses,
  searchCommunes,
  type AddressSuggestion,
  type CommuneSuggestion,
} from "@/lib/geo/geoplateforme";
import {
  deleteProjectPhoto,
  launchSearch,
  saveProjectCriteria,
  saveProjectLots,
  setProjectUrgency,
} from "@/lib/project/actions";
import { ensureSession, invokeFunction } from "@/lib/project/client";
import { PHOTO_ACCEPT, selectPhotos, uploadProjectPhoto } from "@/lib/project/photos";
import { reachServer } from "@/lib/reach-server";

const t = fr.search.review;
const dayFormat = new Intl.DateTimeFormat("fr-FR", { dateStyle: "short", timeZone: "UTC" });

type Labeled = { code: string; label: string };
type Section = "description" | "address" | "date" | "works" | "rooms";
export type Criteria = ProjectCriteriaInput;
/** Urgence de la demande (ADR 0279) ; `manual` : choix du particulier, null s'il n'a rien réglé. */
export type Urgency = { active: boolean; manual: boolean | null };
/** Délai affiché : l'urgence passe avant le début souhaité. */
type Delay = "urgent" | Criteria["dateMode"];
type Status = { tone: "success" | "info"; text: string };
type ReanalysisResult =
  { status: "ok"; analysed: boolean; completed: CompletedSection[] } | { status: string };

const SECTION_TITLES: Record<CompletedSection, string> = {
  trade: t.trade.title,
  site: t.groups.site.title,
  address: t.address.title,
  date: t.date.title,
};

const DELAYS: { value: Delay; title: string; help: string }[] = [
  { value: "urgent", title: t.date.urgent, help: t.date.urgentHelp },
  { value: "des_que_possible", title: t.date.asap, help: t.date.asapHelp },
  { value: "date", title: t.date.from, help: t.date.fromHelp },
  { value: "inconnue", title: t.date.later, help: t.date.laterHelp },
];

/**
 * Vérification des critères (F-07), refonte F-271 (ADR 0467, maquette « Refonte de la page
 * recherche ») : description dans un bandeau sombre, « L'essentiel » en cartes (badge « Détecté »
 * quand l'analyse a rempli le champ), délai en quatre cases, « Votre chantier » en grille, autres
 * métiers en pastilles ; colonne « Votre projet » collée à droite avec la jauge, barre fixée en bas
 * sur téléphone. Les choix simples s'enregistrent aussitôt ; travaux, pièces, adresse, date et
 * description s'ouvrent sur place (Annuler / Enregistrer). La description modifiée est analysée de
 * nouveau et complète les critères encore vides (ADR 0044). Demandes fermées (ADR 0387) : le
 * bouton de recherche affiche le message du lancement au lieu de mener aux artisans.
 */
export function CriteriaReview({
  projectId,
  description,
  analyzedAt,
  initial,
  urgency,
  trades,
  workTypes,
  rooms,
  photos,
  advisePhotos,
  suggestedLots,
  lotTrades,
  today,
  analysis,
  searchOpen,
  opensAt,
  header,
  directName = null,
}: {
  projectId: string;
  description: string;
  analyzedAt: string | null;
  initial: Criteria;
  urgency: Urgency;
  trades: Labeled[];
  workTypes: (Labeled & { trade: string })[];
  rooms: Labeled[];
  photos: { id: string; url: string | null }[];
  /** Description encore vague, sans photo (ADR 0163) : photos conseillées. */
  advisePhotos: boolean;
  /** Autres métiers proposés d'après la description (ADR 0167). */
  suggestedLots: string[];
  /** Autres métiers choisis par le particulier. */
  lotTrades: string[];
  today: string;
  /** Ce que l'analyse IA a relevé (badges « Détecté »). */
  analysis: AnalysisHints;
  /** Choix des artisans ouvert (`requestStepOpen`) ; sinon, message du lancement. */
  searchOpen: boolean;
  /** Date d'ouverture des demandes, lue dans la base (ADR 0501). */
  opensAt: string;
  /** Titre, introduction et avis de la page, en tête de la colonne principale. */
  header: ReactNode;
  /** Demande directe (ADR 0198, P2-57) : le bouton mène à l'envoi, pas à une liste d'artisans. */
  directName?: string | null;
}) {
  const router = useRouter();
  const delayLabel = useId();
  const [saved, setSaved] = useState(initial);
  const [draft, setDraft] = useState(initial);
  const [urgent, setUrgent] = useState(urgency.active);
  const [manualUrgency, setManualUrgency] = useState(urgency.manual);
  const [lots, setLots] = useState(lotTrades);
  const [text, setText] = useState(description);
  const [editing, setEditing] = useState<Section | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<Status | null>(null);
  const [closedNotice, setClosedNotice] = useState(false);
  const [pending, startTransition] = useTransition();

  // Nouvelle analyse après une description modifiée : les critères complétés sont relus.
  const [analysisAt, setAnalysisAt] = useState(analyzedAt);
  if (analysisAt !== analyzedAt) {
    setAnalysisAt(analyzedAt);
    setSaved(initial);
    setDraft(initial);
    setUrgent(urgency.active);
    setManualUrgency(urgency.manual);
    setLots(lotTrades);
  }

  const label = (list: Labeled[], code: string | null | undefined) =>
    list.find((i) => i.code === code)?.label;

  function edit(section: Section) {
    setDraft(saved);
    setText(description);
    setEditing(section);
    setError(null);
    setStatus(null);
  }

  function done() {
    setEditing(null);
    setError(null);
    setStatus({ tone: "success", text: t.saved });
  }

  function persist(next: Criteria, after?: () => void) {
    startTransition(async () => {
      const result = await reachServer(saveProjectCriteria(projectId, next));
      if (!result.ok) return setError(result.error);
      setSaved(next);
      setDraft(next);
      setError(null);
      setStatus({ tone: "success", text: t.saved });
      after?.();
    });
  }

  // Description : enregistrée et analysée de nouveau par analyze-need (ADR 0044).
  function saveDescription() {
    const next = text.trim();
    if (!next || next.length > PROJECT_TEXT_MAX_LENGTH) return setError(fr.search.errors.invalid);
    if (next === description.trim()) return setEditing(null);
    startTransition(async () => {
      const session = await ensureSession();
      if (!session) return setError(fr.search.errors.session);
      const result = await invokeFunction<ReanalysisResult>(session.supabase, "analyze-need", {
        projectId,
        description: next,
      });
      if (result.status !== "ok" || !("completed" in result)) {
        const key = result.status as keyof typeof fr.search.errors;
        return setError(
          result.status === "locked"
            ? t.text.locked
            : (fr.search.errors[key] ?? fr.search.errors.unavailable),
        );
      }
      setEditing(null);
      setError(null);
      setStatus(
        !result.analysed
          ? { tone: "info", text: t.text.notAnalysed }
          : {
              tone: "success",
              text: result.completed.length
                ? t.text.completed(result.completed.map((s) => SECTION_TITLES[s]).join(", "))
                : t.text.saved,
            },
      );
      router.refresh();
    });
  }

  // Métier : enregistré dès qu'il change (champ toujours visible).
  function changeTrade(tradeCode: string | null) {
    const allowed = new Set(workTypes.filter((w) => w.trade === tradeCode).map((w) => w.code));
    persist({
      ...saved,
      tradeCode,
      workTypeCodes: saved.workTypeCodes.filter((c) => allowed.has(c)),
    });
  }

  // Urgence retirée (bandeau, ou autre délai choisi) : le choix du particulier est gardé en base.
  async function clearUrgency(): Promise<boolean> {
    const result = await setProjectUrgency(projectId, false);
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    setUrgent(false);
    setManualUrgency(false);
    return true;
  }

  // Délai : enregistré dès le choix, sauf « À partir d'une date » qui attend le jour.
  function chooseDelay(value: Delay) {
    setStatus(null);
    setError(null);
    if (value === "date") {
      setDraft({ ...saved, dateMode: "date" });
      return setEditing("date");
    }
    startTransition(async () => {
      if (value === "urgent") {
        const result = await setProjectUrgency(projectId, true);
        if (!result.ok) return setError(result.error);
        const next: Criteria = { ...saved, dateMode: "des_que_possible", dateSouhaitee: null };
        setSaved(next);
        setDraft(next);
        setUrgent(true);
        setManualUrgency(true);
        return done();
      }
      const next: Criteria = { ...saved, dateMode: value, dateSouhaitee: null };
      const result = await saveProjectCriteria(projectId, next);
      if (!result.ok) return setError(result.error);
      setSaved(next);
      setDraft(next);
      if (urgent && !(await clearUrgency())) return;
      done();
    });
  }

  function saveDate() {
    startTransition(async () => {
      const result = await saveProjectCriteria(projectId, draft);
      if (!result.ok) return setError(result.error);
      setSaved(draft);
      if (urgent && !(await clearUrgency())) return;
      done();
    });
  }

  function notUrgent() {
    setStatus(null);
    setError(null);
    startTransition(async () => {
      if (await clearUrgency()) done();
    });
  }

  function search() {
    // Demandes fermées jusqu'au lancement (ADR 0387) : rien ne mène au choix des artisans.
    if (!searchOpen) return setClosedNotice(true);
    startTransition(async () => {
      const result = await launchSearch(projectId);
      if (result && !result.ok) setError(result.error);
    });
  }

  const cancel = () => {
    setEditing(null);
    setError(null);
  };
  const locked = pending || editing !== null;
  const editorError = (section: Section) => (editing === section ? error : null);

  const ready = canSearchArtisans({
    tradeCode: saved.tradeCode,
    villeCodeInsee: saved.ville?.code ?? null,
  });
  const detected = detectedCriteria(analysis, {
    tradeCode: saved.tradeCode,
    villeNom: saved.ville?.nom ?? null,
    codePostal: saved.ville?.codePostal ?? null,
  });
  const completion = requestCompletion({
    tradeCode: saved.tradeCode,
    villeCodeInsee: saved.ville?.code ?? null,
    delayChosen: urgent || saved.dateMode !== "inconnue",
    workTypeCount: saved.workTypeCodes.length,
    lieuType: saved.lieuType,
    surface: saved.surface,
    photoCount: photos.length,
  });
  const workTags = saved.workTypeCodes
    .map((c) => label(workTypes, c))
    .filter((v): v is string => Boolean(v));
  const roomTags = saved.roomCodes
    .map((c) => label(rooms, c))
    .filter((v): v is string => Boolean(v));
  const cityLabel = saved.ville
    ? `${saved.ville.nom}${saved.ville.codePostal ? ` (${saved.ville.codePostal})` : ""}`
    : null;
  const startLabel =
    saved.dateMode === "date" && saved.dateSouhaitee
      ? t.date.startsOn(dayFormat.format(new Date(`${saved.dateSouhaitee}T00:00:00Z`)))
      : null;
  const delay: Delay = editing === "date" ? "date" : urgent ? "urgent" : saved.dateMode;
  const delayLocked = pending || (editing !== null && editing !== "date");
  const delayText = urgent
    ? t.date.urgent
    : (startLabel ?? (saved.dateMode === "des_que_possible" ? t.date.asap : t.date.later));
  // D'où vient l'urgence : le particulier l'a réglée, ou sa description la dit.
  const urgencyExcerpt = manualUrgency ? null : (detectUrgency(description)?.excerpt ?? null);
  const tradeLabel = saved.tradeCode ? (label(trades, saved.tradeCode) ?? null) : null;
  const chosenLots = lots.filter((c) => c !== saved.tradeCode).map((c) => label(trades, c) ?? c);

  const searchLabel = directName ? t.submitDirect(directName) : t.submit;
  const searchDisabled = !ready || editing !== null || pending;

  return (
    <div className="grid items-start gap-5 pb-64 lg:grid-cols-12 lg:gap-x-7 lg:pb-0">
      <div className="flex min-w-0 flex-col gap-4 lg:col-span-8 lg:gap-5">
        {header}
        {status && <Alert tone={status.tone}>{status.text}</Alert>}
        {editing === null && error && <Alert tone="error">{error}</Alert>}

        {/* Description : bandeau sombre, « Modifier » l'ouvre sur place. */}
        <section aria-label={t.yourText}>
          {editing === "description" ? (
            <div className="rq-sheet flex flex-col gap-3 rounded-[1.25rem] border border-border bg-surface p-4 sm:rounded-3xl sm:p-6">
              <label htmlFor="projectText" className="text-sm font-semibold">
                {t.text.label}
              </label>
              <textarea
                id="projectText"
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={6}
                maxLength={PROJECT_TEXT_MAX_LENGTH}
                className={`${inputClasses} min-h-36 resize-y bg-surface py-3 leading-relaxed`}
              />
              <Hint>{t.text.help}</Hint>
              {error && <Alert tone="error">{error}</Alert>}
              <EditorButtons
                onCancel={cancel}
                onSave={saveDescription}
                pending={pending}
                savingLabel={t.text.analyzing}
              />
            </div>
          ) : (
            <div className="rq-sheet rq-desc flex flex-col gap-2.5 rounded-[1.25rem] bg-foreground p-4 text-white sm:flex-row sm:items-start sm:gap-4 sm:rounded-3xl sm:px-6 sm:py-[1.375rem]">
              <span aria-hidden="true" className="rq-brand hidden">
                <LogoMark className="h-[1.1em] w-auto" />
                <LogoWordmark className="h-[0.7em] w-auto" />
              </span>
              <span
                aria-hidden="true"
                className="rq-desc-icon hidden size-9 shrink-0 items-center justify-center rounded-full bg-primary sm:flex"
              >
                <MessageSquareText className="size-[1.125rem]" />
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <p className="rq-label text-[0.6875rem] font-bold tracking-[0.06em] text-[#9fb3ff] uppercase sm:text-xs">
                  {t.yourText}
                </p>
                <DescriptionText
                  text={description}
                  known={[...(tradeLabel?.split("/") ?? []), saved.ville?.nom, ...roomTags]}
                  alarming={urgent ? urgencyExcerpt : null}
                />
              </div>
              <button
                type="button"
                onClick={() => edit("description")}
                disabled={locked}
                aria-label={t.editLabel(t.yourText)}
                className="rq-edit inline-flex min-h-11 shrink-0 items-center self-start rounded-full border border-white/25 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-white/10 focus-visible:ring-4 focus-visible:ring-white/30 focus-visible:outline-none disabled:opacity-50"
              >
                {t.edit}
              </button>
            </div>
          )}
        </section>

        {urgent && (
          <section
            aria-label={t.urgency.title}
            className="rq-sheet rq-urgent flex flex-col gap-3 rounded-[1.25rem] border border-danger/20 bg-danger-soft p-4 sm:flex-row sm:items-center sm:gap-4 sm:px-5"
          >
            <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center sm:gap-4">
              <span
                aria-hidden="true"
                className="flex size-10 shrink-0 items-center justify-center rounded-[0.875rem] bg-surface text-danger"
              >
                <Siren className="size-5" />
              </span>
              <div className="flex min-w-0 flex-col gap-0.5">
                <h2 className="font-sans text-[1.0625rem] font-bold tracking-normal text-danger">
                  {t.urgency.title}
                </h2>
                <p className="text-sm leading-snug text-label">
                  {manualUrgency
                    ? t.urgency.manual
                    : urgencyExcerpt
                      ? t.urgency.fromText(urgencyExcerpt)
                      : t.urgency.fromAnalysis}{" "}
                  {t.urgency.body}
                </p>
                <p className="mt-1 flex items-start gap-1.5 text-[0.8125rem] leading-snug text-muted-foreground lg:hidden">
                  <TriangleAlert aria-hidden="true" className="mt-px size-4 shrink-0" />
                  {fr.search.urgency.danger}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={notUrgent}
              disabled={locked}
              className="inline-flex min-h-11 shrink-0 items-center justify-center self-start rounded-full border border-border-strong bg-surface px-4 text-sm font-semibold text-foreground transition-colors hover:bg-background disabled:opacity-50 sm:self-center"
            >
              {t.urgency.notUrgent}
            </button>
          </section>
        )}

        <Group title={t.groups.essential.title} description={t.groups.essential.description}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Card title={t.trade.title} badge={detected.trade ? t.detected : null}>
              <label htmlFor="tradeCode" className="sr-only">
                {t.trade.label}
              </label>
              <Select
                id="tradeCode"
                value={saved.tradeCode ?? ""}
                disabled={locked}
                onChange={(e) => changeTrade(e.target.value || null)}
                className="rq-field rq-value text-base font-semibold"
              >
                <option value="">{t.trade.placeholder}</option>
                {trades.map((trade) => (
                  <option key={trade.code} value={trade.code}>
                    {trade.label}
                  </option>
                ))}
              </Select>
              {!saved.tradeCode && <Hint>{t.trade.help}</Hint>}
            </Card>

            <Card
              region={t.address.title}
              title={saved.adresse ? t.address.title : t.summaryPlace}
              badge={detected.city && !saved.adresse ? t.detectedFeminine : null}
              wide={editing === "address"}
            >
              {editing === "address" ? (
                <Editor
                  onCancel={cancel}
                  onSave={() => persist(draft, () => setEditing(null))}
                  pending={pending}
                  error={editorError("address")}
                >
                  <AddressEditor draft={draft} setDraft={setDraft} />
                </Editor>
              ) : (
                <div className="rq-field flex min-h-12 flex-wrap items-center justify-between gap-x-3 rounded-input border border-border-strong bg-input px-3">
                  <span className="rq-value py-2 text-base font-semibold">
                    {saved.adresse?.label ?? cityLabel ?? (
                      <span className="font-medium text-muted-foreground">{t.notSet}</span>
                    )}
                  </span>
                  <InlineAction
                    label={saved.adresse ? t.edit : saved.ville ? t.address.specify : t.add}
                    aria={saved.adresse || !saved.ville ? t.editLabel(t.address.title) : undefined}
                    onClick={() => edit("address")}
                    disabled={locked}
                  />
                </div>
              )}
            </Card>
          </div>

          <section aria-label={t.date.title} className="flex flex-col gap-2.5">
            <p id={delayLabel} className="text-[0.8125rem] font-semibold text-muted-foreground">
              {t.date.legend}
            </p>
            <div
              role="radiogroup"
              aria-labelledby={delayLabel}
              className="grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-4"
            >
              {DELAYS.map(({ value, title, help }) => {
                const checked = delay === value;
                return (
                  <label
                    key={value}
                    className={`rq-delay relative flex min-h-16 cursor-pointer flex-col justify-center gap-[3px] rounded-[0.875rem] border-[1.5px] p-3 transition-colors has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/20 sm:rounded-2xl sm:p-3.5 ${
                      checked
                        ? "border-primary bg-primary-softer"
                        : "border-border bg-surface hover:bg-background"
                    }`}
                  >
                    <input
                      type="radio"
                      name="delay"
                      value={value}
                      checked={checked}
                      disabled={delayLocked}
                      onChange={() => chooseDelay(value)}
                      className="sr-only"
                    />
                    <span className="text-sm leading-tight font-bold text-foreground sm:text-[0.9375rem]">
                      {title}
                    </span>
                    <span className="text-xs leading-snug text-muted-foreground">{help}</span>
                  </label>
                );
              })}
            </div>
            {editing === "date" ? (
              <div className="mt-2 flex flex-col gap-3">
                <div className="flex max-w-xs flex-col gap-1.5">
                  <label htmlFor="dateSouhaitee" className="text-sm font-medium">
                    {t.date.pick}
                  </label>
                  <input
                    id="dateSouhaitee"
                    type="date"
                    min={today}
                    value={draft.dateSouhaitee ?? ""}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, dateSouhaitee: e.target.value || null }))
                    }
                    className={`${inputClasses} bg-surface`}
                  />
                </div>
                {error && <Alert tone="error">{error}</Alert>}
                <EditorButtons onCancel={cancel} onSave={saveDate} pending={pending} />
              </div>
            ) : (
              delay === "date" &&
              startLabel && (
                <p className="flex flex-wrap items-center gap-x-3 text-[0.9375rem] font-semibold">
                  {startLabel}
                  <InlineAction
                    label={t.edit}
                    aria={t.editLabel(t.date.title)}
                    onClick={() => edit("date")}
                    disabled={delayLocked}
                  />
                </p>
              )
            )}
          </section>
        </Group>

        <Group title={t.groups.site.title} description={t.groups.site.description}>
          <div className="grid sm:grid-cols-2 sm:gap-3">
            <Card title={t.site.works} flat wide={editing === "works"}>
              {editing === "works" ? (
                <Editor
                  onCancel={cancel}
                  onSave={() => persist(draft, () => setEditing(null))}
                  pending={pending}
                  error={editorError("works")}
                >
                  {draft.tradeCode ? (
                    <TokenPicker
                      label={t.site.works}
                      description={t.site.worksHelp}
                      placeholder={t.site.worksFilter}
                      options={workTypes.filter((w) => w.trade === draft.tradeCode)}
                      selected={draft.workTypeCodes}
                      onChange={(workTypeCodes) => setDraft((d) => ({ ...d, workTypeCodes }))}
                    />
                  ) : (
                    <Hint>{t.site.worksNeedTrade}</Hint>
                  )}
                </Editor>
              ) : (
                <div className="flex flex-wrap items-center gap-1.5">
                  {workTags.map((tag) => (
                    <Pill key={tag}>{tag}</Pill>
                  ))}
                  <AddPill
                    label={t.add}
                    aria={t.editLabel(t.site.works)}
                    onClick={() => edit("works")}
                    disabled={locked}
                  />
                </div>
              )}
            </Card>

            <Card title={t.site.place} flat wide={editing === "rooms"}>
              {editing === "rooms" ? (
                <Editor
                  onCancel={cancel}
                  onSave={() => persist(draft, () => setEditing(null))}
                  pending={pending}
                  error={editorError("rooms")}
                >
                  <TokenPicker
                    label={t.site.rooms}
                    description={t.site.roomsHelp}
                    placeholder={t.site.roomsFilter}
                    options={rooms}
                    selected={draft.roomCodes}
                    onChange={(roomCodes) => setDraft((d) => ({ ...d, roomCodes }))}
                  />
                </Editor>
              ) : (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {roomTags.map((tag) => (
                      <Pill key={tag}>{tag}</Pill>
                    ))}
                    <AddPill
                      label={t.add}
                      aria={t.addRooms}
                      onClick={() => edit("rooms")}
                      disabled={locked}
                    />
                  </div>
                  <div role="group" aria-label={t.site.lieu} className="flex flex-wrap gap-1.5">
                    {LIEU_TYPES.map((lieu) => {
                      const on = saved.lieuType === lieu;
                      return (
                        <ChoicePill
                          key={lieu}
                          on={on}
                          disabled={locked}
                          onClick={() => persist({ ...saved, lieuType: on ? null : lieu })}
                        >
                          {t.lieuxShort[lieu] ?? fr.search.lieux[lieu]}
                        </ChoicePill>
                      );
                    })}
                  </div>
                </div>
              )}
            </Card>

            <Card title={t.surfaceTitle} flat>
              <div role="group" aria-label={t.site.surface} className="flex flex-wrap gap-1.5">
                {SURFACE_TRANCHES.map((surface) => {
                  const on = saved.surface === surface;
                  return (
                    <ChoicePill
                      key={surface}
                      on={on}
                      disabled={locked}
                      onClick={() => persist({ ...saved, surface: on ? null : surface })}
                    >
                      {fr.search.surfacesShort[surface]}
                    </ChoicePill>
                  );
                })}
              </div>
            </Card>

            <Card title={t.budgetTitle} flat>
              <label htmlFor="budget" className="sr-only">
                {t.site.budget}
              </label>
              <select
                id="budget"
                value={saved.budget ?? ""}
                disabled={locked}
                onChange={(e) =>
                  persist({ ...saved, budget: (e.target.value || null) as Criteria["budget"] })
                }
                className={`rq-field min-h-11 w-full cursor-pointer rounded-input border px-3 text-sm focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-60 sm:min-h-10 ${
                  saved.budget
                    ? "border-border-strong bg-input font-semibold text-foreground"
                    : "border-dashed border-border-strong bg-surface text-muted-foreground"
                }`}
              >
                <option value="">{t.budgetPlaceholder}</option>
                {BUDGET_TRANCHES.map((b) => (
                  <option key={b} value={b}>
                    {fr.search.budgets[b]}
                  </option>
                ))}
              </select>
            </Card>
          </div>

          <PhotosZone
            projectId={projectId}
            photos={photos}
            advise={advisePhotos}
            disabled={editing !== null}
            onChange={() => router.refresh()}
          />
        </Group>

        {saved.tradeCode && (
          <LotsCard
            projectId={projectId}
            mainTrade={saved.tradeCode}
            trades={trades}
            suggested={suggestedLots}
            selected={lots}
            onSelected={setLots}
          />
        )}
      </div>

      {/* Ordinateur : « Votre projet », collé en haut au défilement. */}
      <aside className="hidden flex-col gap-3.5 lg:sticky lg:top-24 lg:col-span-4 lg:col-start-9 lg:mt-[5.75rem] lg:flex">
        <div className="rq-sheet rq-clipped flex flex-col gap-3.5 rounded-3xl border border-border bg-surface p-[1.375rem] shadow-[0_18px_48px_rgb(17_23_40/0.08)]">
          <h2 className="text-xl font-bold">{t.summaryTitle}</h2>
          <Gauge percent={completion.percent} />
          <dl className="flex flex-col text-sm">
            <SummaryRow term={t.trade.title} value={tradeLabel ?? "—"} />
            <SummaryRow term={t.summaryPlace} value={saved.ville?.nom ?? "—"} />
            <SummaryRow
              term={t.summaryDelay}
              value={
                <span className={`inline-flex items-center gap-1.5 ${urgent ? "text-danger" : ""}`}>
                  {urgent && <Siren aria-hidden="true" className="size-4" />}
                  {delayText}
                </span>
              }
            />
            <SummaryRow
              term={t.summaryLots}
              value={chosenLots.length ? chosenLots.join(", ") : t.summaryNoLots}
            />
          </dl>
          <SearchButton label={searchLabel} onClick={search} disabled={searchDisabled} />
          {!ready && <p className="text-sm text-muted-foreground">{t.submitHint}</p>}
          <p className="flex items-center justify-center gap-2 text-[0.8125rem] text-muted-foreground">
            <CircleCheck aria-hidden="true" className="size-4 text-success" />
            {t.free}
          </p>
        </div>
        {urgent && (
          <p className="rq-on flex items-start gap-2 px-1 text-[0.8125rem] leading-snug text-muted-foreground">
            <TriangleAlert aria-hidden="true" className="mt-px size-4 shrink-0" />
            {fr.search.urgency.danger}
          </p>
        )}
      </aside>

      {/* Téléphone : résumé, jauge et bouton fixés en bas de l'écran. */}
      <div className="rq-bar fixed inset-x-0 bottom-0 z-30 flex flex-col gap-2.5 rounded-t-[1.25rem] border-t border-border bg-surface px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgb(17_23_40/0.08)] lg:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <p className="truncate text-sm font-bold">
              {tradeLabel ?? "—"} · {saved.ville?.nom ?? "—"}
            </p>
            <p className="truncate text-xs text-muted-foreground">
              {delayText} ·{" "}
              {chosenLots.length ? t.summaryPlus(chosenLots.join(", ")) : t.summarySingle}
            </p>
          </div>
          <span aria-hidden="true" className="text-[0.8125rem] font-bold text-primary-strong">
            {completion.percent}&nbsp;%
          </span>
        </div>
        <Bar percent={completion.percent} thin />
        {!ready && <p className="text-xs text-muted-foreground">{t.submitHint}</p>}
        <SearchButton label={searchLabel} onClick={search} disabled={searchDisabled} />
      </div>

      <LaunchDialog
        open={closedNotice}
        onClose={() => setClosedNotice(false)}
        opensAt={opensAt}
        projectId={projectId}
      />
    </div>
  );
}

/** Groupe de cartes : « L'essentiel », « Votre chantier ». */
function Group({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="rq-sheet flex flex-col gap-3.5 rounded-[1.375rem] border border-border bg-surface p-[1.125rem] sm:gap-[1.125rem] sm:rounded-3xl sm:p-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
        <h2 className="text-xl font-bold sm:text-[1.375rem]">{title}</h2>
        <p className="text-[0.8125rem] text-muted-foreground">{description}</p>
      </div>
      {children}
    </div>
  );
}

/**
 * Carte d'une information : titre, badge éventuel (« Détecté »), contenu. `flat` : sur téléphone,
 * simple filet entre les informations (maquette) ; `wide` : toute la largeur (édition).
 */
function Card({
  title,
  region = title,
  badge = null,
  flat = false,
  wide = false,
  children,
}: {
  title: string;
  /** Nom de la région pour les lecteurs d'écran, s'il diffère du titre. */
  region?: string;
  badge?: string | null;
  flat?: boolean;
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={region}
      className={`rq-cell flex min-w-0 flex-col gap-2 sm:gap-2.5 sm:rounded-[1.125rem] sm:border sm:border-border sm:p-4 ${
        flat
          ? "border-t border-border py-3 first:border-t-0 first:pt-0 sm:py-4 sm:first:border-t sm:first:pt-4"
          : ""
      } ${wide ? "sm:col-span-2" : ""}`}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-[0.8125rem] font-semibold text-muted-foreground">{title}</p>
        {badge && (
          <span className="rq-found rounded-full bg-success-soft px-2 py-0.5 text-[0.6875rem] font-bold text-success sm:text-xs">
            {badge}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

/** Éditeur ouvert dans une carte : contenu, erreur, Annuler / Enregistrer. */
function Editor({
  onCancel,
  onSave,
  pending,
  error,
  children,
}: {
  onCancel: () => void;
  onSave: () => void;
  pending: boolean;
  error: string | null;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4">
      {children}
      {error && <Alert tone="error">{error}</Alert>}
      <EditorButtons onCancel={onCancel} onSave={onSave} pending={pending} />
    </div>
  );
}

function EditorButtons({
  onCancel,
  onSave,
  pending,
  savingLabel = t.saving,
}: {
  onCancel: () => void;
  onSave: () => void;
  pending: boolean;
  savingLabel?: string;
}) {
  return (
    <div className="flex items-center justify-end gap-2">
      <Button type="button" variant="ghost" size="sm" block={false} onClick={onCancel}>
        {t.cancel}
      </Button>
      <Button type="button" size="sm" block={false} onClick={onSave} disabled={pending}>
        {pending ? savingLabel : t.save}
      </Button>
    </div>
  );
}

/** Lien d'action dans un champ (« Préciser l'adresse »), cible de 44 px au toucher. */
function InlineAction({
  label,
  aria,
  onClick,
  disabled,
}: {
  label: string;
  aria?: string;
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={aria}
      className="inline-flex min-h-11 shrink-0 items-center rounded-lg px-1 text-[0.8125rem] font-semibold text-primary-strong hover:underline disabled:opacity-40"
    >
      {label}
    </button>
  );
}

function Pill({ children }: { children: ReactNode }) {
  return (
    <span className="rq-pill rounded-full bg-primary-soft px-2.5 py-1.5 text-[0.8125rem] font-semibold text-primary-strong">
      {children}
    </span>
  );
}

/** Choix enregistré aussitôt (surface, lieu) : pastille pleine quand elle est choisie. */
function ChoicePill({
  on,
  disabled,
  onClick,
  children,
}: {
  on: boolean;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={`min-h-11 rounded-full border px-3 text-[0.8125rem] transition-colors focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-60 sm:min-h-8 ${
        on
          ? "border-primary bg-primary font-bold text-primary-foreground"
          : "border-border bg-surface font-semibold text-foreground hover:bg-background"
      }`}
    >
      {children}
    </button>
  );
}

/** « + Ajouter » en pointillés, qui ouvre l'éditeur d'une carte. */
function AddPill({
  label,
  aria,
  onClick,
  disabled,
}: {
  label: string;
  aria: string;
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={aria}
      className="inline-flex min-h-11 items-center gap-1 rounded-full border border-dashed border-primary/30 px-2.5 text-[0.8125rem] font-semibold text-primary-strong transition-colors hover:border-primary hover:bg-primary-softer focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none disabled:opacity-50 sm:min-h-8"
    >
      <Plus aria-hidden="true" className="size-3.5" />
      {label}
    </button>
  );
}

function SummaryRow({ term, value }: { term: string; value: ReactNode }) {
  return (
    <div className="rq-row flex justify-between gap-3 border-t border-border py-2.5">
      <dt className="text-muted-foreground">{term}</dt>
      <dd className="text-right font-bold">{value}</dd>
    </div>
  );
}

function Bar({ percent, thin = false }: { percent: number; thin?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={`rq-gauge overflow-hidden rounded-full bg-border/70 ${thin ? "h-1.5" : "h-2"}`}
    >
      <div
        className="h-full rounded-full bg-primary transition-[width] duration-500 motion-reduce:transition-none"
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}

/** Jauge « Demande complétée » (calcul : `requestCompletion`, packages/core). */
function Gauge({ percent }: { percent: number }) {
  const id = useId();
  return (
    <div
      role="progressbar"
      aria-labelledby={id}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={`${percent} %`}
      className="flex flex-col gap-1.5"
    >
      <div className="flex justify-between text-[0.8125rem]">
        <span id={id} className="text-muted-foreground">
          {t.completion}
        </span>
        <span aria-hidden="true" className="font-bold">
          {percent}&nbsp;%
        </span>
      </div>
      <Bar percent={percent} />
    </div>
  );
}

function SearchButton({
  label,
  onClick,
  disabled,
}: {
  label: string;
  onClick: () => void;
  disabled: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex min-h-[3.25rem] w-full items-center justify-center gap-2 rounded-full bg-primary px-5 text-base font-bold text-primary-foreground transition-colors hover:bg-primary-hover focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60"
    >
      {label}
      <ArrowRight aria-hidden="true" className="hidden size-[1.125rem] lg:block" />
    </button>
  );
}

/**
 * Autres métiers du chantier (ADR 0167) : ceux proposés d'après la description, cochés par le
 * particulier, ou ajoutés par lui. Enregistrés aussitôt ; chacun devient un lot au lancement de la
 * recherche.
 */
function LotsCard({
  projectId,
  mainTrade,
  trades,
  suggested,
  selected,
  onSelected,
}: {
  projectId: string;
  mainTrade: string;
  trades: Labeled[];
  suggested: string[];
  selected: string[];
  onSelected: (next: string[]) => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [pending, startTransition] = useTransition();
  const label = (code: string) => trades.find((tr) => tr.code === code)?.label ?? code;
  const proposed = suggested.filter((c) => c !== mainTrade);
  const listed = [...proposed, ...selected.filter((c) => !proposed.includes(c) && c !== mainTrade)];
  const chosen = selected.filter((c) => c !== mainTrade);
  const full = chosen.length >= MAX_PROJECT_LOTS;
  const addable = trades.filter((tr) => tr.code !== mainTrade && !listed.includes(tr.code));

  function save(next: string[]) {
    const previous = selected;
    onSelected(next);
    startTransition(async () => {
      const result = await saveProjectLots(projectId, next);
      if (result.ok) return setError(null);
      onSelected(previous);
      setError(result.error);
    });
  }

  return (
    <section
      aria-label={t.lots.title}
      className="rq-sheet flex flex-col gap-3 rounded-[1.375rem] border border-border bg-surface p-[1.125rem] sm:gap-3.5 sm:rounded-3xl sm:p-6"
    >
      <h2 className="text-xl font-bold sm:text-[1.375rem]">{t.lots.title}</h2>
      <p className="text-sm leading-normal text-muted-foreground sm:text-[0.9375rem]">
        {proposed.length ? t.lots.suggested : t.lots.none}
      </p>
      <ul className="flex flex-wrap gap-2">
        {listed.map((code) => {
          const checked = selected.includes(code);
          return (
            <li key={code}>
              <label
                className={`relative inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border-[1.5px] px-3.5 text-sm font-semibold transition-colors has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/20 sm:px-4 ${
                  checked
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-surface text-label hover:bg-background"
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  disabled={pending || (!checked && full)}
                  onChange={(e) =>
                    save(
                      e.target.checked ? [...selected, code] : selected.filter((c) => c !== code),
                    )
                  }
                  className="absolute inset-0 size-full cursor-pointer appearance-none rounded-full opacity-0 disabled:cursor-not-allowed"
                />
                {checked ? (
                  <Check aria-hidden="true" strokeWidth={3} className="size-4" />
                ) : (
                  <Plus aria-hidden="true" className="size-4" />
                )}
                {label(code)}
              </label>
            </li>
          );
        })}
        {!full && addable.length > 0 && !adding && (
          <li>
            <button
              type="button"
              onClick={() => setAdding(true)}
              aria-expanded={false}
              className="inline-flex min-h-11 items-center rounded-full border border-dashed border-border-strong px-3.5 text-sm font-semibold text-primary-strong transition-colors hover:border-primary focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none sm:px-4"
            >
              <span className="sm:hidden">{t.lots.otherShort}</span>
              <span className="hidden sm:inline">{t.lots.other}</span>
            </button>
          </li>
        )}
      </ul>
      {!full && addable.length > 0 && adding && (
        <div className="flex max-w-xs flex-col gap-1.5">
          <label htmlFor="lot-add" className="text-sm font-medium">
            {t.lots.add}
          </label>
          <Select
            id="lot-add"
            value=""
            disabled={pending}
            onChange={(e) => {
              if (!e.target.value) return;
              save([...selected, e.target.value]);
              setAdding(false);
            }}
          >
            <option value="">{t.lots.addPlaceholder}</option>
            {addable.map((tr) => (
              <option key={tr.code} value={tr.code}>
                {tr.label}
              </option>
            ))}
          </Select>
        </div>
      )}
      <p className="text-xs text-muted-foreground sm:text-[0.8125rem]">
        {full ? t.lots.limit : t.lots.independent}
      </p>
      {error && <Alert tone="error">{error}</Alert>}
    </section>
  );
}

/**
 * Description du particulier, entre guillemets : les textes longs sont repliés sur quatre lignes.
 * `known`, `alarming` : mots reconnus, soulignés au crayon sur la fiche des visiteurs (`rq-mark`).
 */
function DescriptionText({
  text,
  known,
  alarming,
}: {
  text: string;
  known: (string | null | undefined)[];
  alarming: string | null;
}) {
  const [open, setOpen] = useState(false);
  const long = text.length > 280 || text.split("\n").length > 4;
  const parts = highlightParts(text, [
    { term: alarming, tone: "urgent" as const },
    ...known.map((term) => ({ term: term?.trim(), tone: "info" as const })),
  ]);
  return (
    <div className="flex w-full flex-col items-start gap-1">
      <p
        className={`text-[0.9375rem] leading-normal whitespace-pre-line sm:text-base sm:leading-[1.55] ${long && !open ? "line-clamp-4" : ""}`}
      >
        «{" "}
        {parts.map((part, i) =>
          part.tone ? (
            <span key={i} className="rq-mark" data-tone={part.tone}>
              {part.text}
            </span>
          ) : (
            part.text
          ),
        )}{" "}
        »
      </p>
      {long && (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          className="inline-flex min-h-11 items-center text-sm font-semibold text-[#9fb3ff] hover:underline"
        >
          {open ? t.text.less : t.text.more}
        </button>
      )}
    </div>
  );
}

/** Sous-partie de l'éditeur d'adresse, séparée par un filet. */
function Subsection({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-2 border-t border-border py-4 first:border-t-0 first:pt-0 last:pb-0">
      {children}
    </div>
  );
}

function AddressEditor({
  draft,
  setDraft,
}: {
  draft: Criteria;
  setDraft: React.Dispatch<React.SetStateAction<Criteria>>;
}) {
  const citycode = draft.ville?.code;
  const searchInCity = useCallback(
    (q: string, signal: AbortSignal) => searchAddresses(q, signal, citycode),
    [citycode],
  );
  return (
    <div className="flex flex-col">
      <Subsection>
        <Autocomplete<CommuneSuggestion>
          label={t.address.city}
          hint={t.address.cityHint}
          defaultQuery={draft.ville?.nom ?? ""}
          search={searchCommunes}
          getKey={(c) => c.code}
          getLabel={(c) => (c.postcode ? `${c.nom} (${c.postcode})` : c.nom)}
          onSelect={(c) =>
            setDraft((d) => ({
              ...d,
              ville: {
                code: c.code,
                nom: c.nom,
                codePostal: c.postcode ?? null,
                lon: c.lon,
                lat: c.lat,
              },
              adresse: d.ville?.code === c.code ? d.adresse : null,
            }))
          }
        />
      </Subsection>
      <Subsection>
        {citycode ? (
          <div className="flex flex-col gap-2">
            <Autocomplete<AddressSuggestion>
              key={citycode}
              label={t.address.street}
              hint={t.address.streetHint}
              placeholder={t.address.streetPlaceholder}
              searchIcon
              defaultQuery={draft.adresse?.label ?? ""}
              search={searchInCity}
              getKey={(a) => `${a.label}-${a.lon}-${a.lat}`}
              getLabel={(a) => a.label}
              onSelect={(a) =>
                setDraft((d) => ({
                  ...d,
                  adresse: { label: a.label, citycode: a.citycode, lon: a.lon, lat: a.lat },
                }))
              }
            />
            {draft.adresse && (
              <button
                type="button"
                onClick={() => setDraft((d) => ({ ...d, adresse: null }))}
                className="inline-flex min-h-11 items-center self-start text-xs font-medium text-primary-strong hover:underline"
              >
                {t.address.clear}
              </button>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <p className="text-sm font-medium">{t.address.street}</p>
            <Hint>{t.address.streetNeedCity}</Hint>
          </div>
        )}
      </Subsection>
    </div>
  );
}

/**
 * Photos du chantier : zone de dépôt toujours visible (glisser-déposer ou choix), envoi aussitôt ;
 * chaque vignette se retire.
 */
function PhotosZone({
  projectId,
  photos,
  advise,
  disabled,
  onChange,
}: {
  projectId: string;
  photos: { id: string; url: string | null }[];
  advise: boolean;
  disabled: boolean;
  onChange: () => void;
}) {
  const headingId = useId();
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const full = photos.length >= MAX_PROJECT_PHOTOS;

  async function add(files: File[]) {
    const selection = selectPhotos(files, photos.length, fr.search.photos);
    setErrors(selection.errors);
    if (!selection.accepted.length) return;
    setBusy(true);
    const session = await ensureSession();
    const failures: string[] = [];
    for (const file of selection.accepted) {
      const status = session ? await uploadProjectPhoto(session, projectId, file) : "unavailable";
      if (status === "unreadable") failures.push(fr.search.photos.unreadable(file.name));
      else if (status !== "ok") failures.push(fr.search.upload[status]);
    }
    setErrors((prev) => [...new Set([...prev, ...failures])]);
    setBusy(false);
    onChange();
  }

  async function remove(photoId: string) {
    setBusy(true);
    const result = await deleteProjectPhoto(projectId, photoId);
    if (!result.ok) setErrors([result.error]);
    setBusy(false);
    onChange();
  }

  const off = busy || disabled || full;

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          if (!off) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          if (!off) void add(Array.from(e.dataTransfer.files));
        }}
        className={`rq-photos relative flex items-center gap-3 rounded-2xl border-[1.5px] border-dashed p-3.5 transition-colors has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/20 sm:gap-3.5 sm:rounded-[1.125rem] sm:p-[1.125rem] ${
          off ? "cursor-not-allowed opacity-70" : "cursor-pointer"
        } ${over ? "border-primary bg-primary-soft" : "border-primary/30 bg-primary-softer"}`}
      >
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface text-primary-strong sm:size-11 sm:rounded-[0.875rem]"
        >
          <Camera className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span id={headingId} className="text-[0.9375rem] font-bold text-foreground">
            {t.photos.zone}
          </span>
          <span className="text-xs text-muted-foreground sm:text-[0.8125rem]">
            {busy ? (
              t.photos.sending
            ) : full ? (
              t.photos.limit
            ) : (
              <>
                <span className="sm:hidden">{t.photos.zoneHelpMobile}</span>
                <span className="hidden sm:inline">{t.photos.zoneHelp}</span>
              </>
            )}
          </span>
        </span>
        <span
          aria-hidden="true"
          className="hidden h-10 shrink-0 items-center rounded-full bg-surface px-4 text-sm font-bold text-primary-strong sm:inline-flex"
        >
          {t.photos.choose}
        </span>
        <input
          type="file"
          accept={PHOTO_ACCEPT}
          multiple
          disabled={off}
          aria-label={t.photos.choose}
          className="sr-only"
          onChange={(e) => {
            void add(Array.from(e.target.files ?? []));
            e.target.value = "";
          }}
        />
      </label>
      {photos.length > 0 && (
        <ul className="flex flex-wrap gap-3">
          {photos.map((photo, index) => (
            <li key={photo.id} className="relative">
              {photo.url && (
                // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire
                <img
                  src={photo.url}
                  alt={t.photos.alt(index + 1)}
                  className="rq-print size-16 rounded-lg object-cover sm:size-[4.5rem]"
                />
              )}
              <button
                type="button"
                disabled={busy || disabled}
                onClick={() => remove(photo.id)}
                aria-label={`${t.photos.delete} — ${t.photos.alt(index + 1)}`}
                className="absolute -top-2.5 -right-2.5 inline-flex size-11 items-center justify-center rounded-full disabled:opacity-50"
              >
                <span className="inline-flex size-6 items-center justify-center rounded-full bg-foreground text-white shadow-raised">
                  <X aria-hidden="true" className="size-3.5" />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {advise && photos.length === 0 && <Alert tone="info">{t.photos.advice}</Alert>}
      {errors.map((message) => (
        <Alert key={message} tone="error">
          {message}
        </Alert>
      ))}
    </section>
  );
}
