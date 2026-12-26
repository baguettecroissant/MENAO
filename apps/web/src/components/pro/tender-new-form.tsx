"use client";

import {
  Check,
  ChevronRight,
  FileSpreadsheet,
  HelpCircle,
  Plus,
  Ruler,
  Sheet,
  Sparkles,
} from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import {
  startTransition,
  useActionState,
  useEffect,
  useId,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { DropZone, FileItem, sizeLabel } from "@/components/pro/file-drop";
import { PlanPicker, usePlanPicker } from "@/components/pro/plan-picker";
import { ReadingScreen } from "@/components/pro/reading-screen";
import { usePlanReading } from "@/components/pro/use-plan-reading";
import { Alert, Button, Field, FieldError } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { readDpgfInBrowser, readPlansInBrowser } from "@/lib/artisan/plan-reading-client";
import { createPlanTender, createTender, type NewTenderState } from "@/lib/artisan/tender-actions";
import { type FormState, initialFormState } from "@/lib/auth/form";
import { DPGF_ACCEPT, dpgfKind, uploadDpgf } from "@/lib/upload/dpgf-upload";
import { isZip, openZip, type OpenZip } from "@/lib/upload/plan-zip";
import { MAX_PLANS, type PlanPreparation, uploadPlans } from "@/lib/upload/plan-upload";

const t = fr.pro.tenders;

export type TradeOption = { code: string; label: string };
type Mode = "dpgf" | "plans";

/**
 * Nouvel appel d'offres (ADR 0287, 0288, 0291), maquettes du lot 35 : le choix « J'ai le DPGF de
 * l'architecte » ou « J'ai seulement les plans » en deux cartes, les champs du projet, les fichiers
 * déposés (photo signalée), les lots à préparer en pastilles, et « Comment ça marche » à côté.
 * Les fichiers partent directement du navigateur dans le dossier privé de l'entreprise
 * (tender-files), puis la Server Action crée l'appel d'offres et fait lire le DPGF ou les plans.
 */
export function TenderNewForm({
  artisanId,
  trades = [],
  myTrades = [],
  compact = false,
}: {
  artisanId: string;
  /** Des dossiers suivent : sur téléphone, les deux tuiles se réduisent pour les laisser voir. */
  compact?: boolean;
  /** Métiers proposés pour les lots du DPGF créé depuis les plans. */
  trades?: readonly TradeOption[];
  /** Métiers de l'entreprise, cochés d'office. */
  myTrades?: readonly string[];
}) {
  // Lot 103 (ADR 0445) : deux grandes tuiles d'abord ; le formulaire s'ouvre dessous après le choix.
  const [mode, setMode] = useState<Mode | null>(null);
  return (
    <section aria-labelledby="ao-nouveau" className="flex flex-col gap-3">
      <h2 id="ao-nouveau" className="text-[0.9375rem] font-semibold">
        {t.newTitle}
      </h2>
      <div
        role="radiogroup"
        aria-label={t.modes.legend}
        className={`grid gap-3.5 sm:grid-cols-2 ${compact ? "max-sm:gap-2" : ""}`}
      >
        <ModeCard
          selected={mode === "dpgf"}
          title={t.modes.dpgf}
          hint={t.modes.dpgfHint}
          icon={<Sheet className="size-[1.375rem]" />}
          compact={compact}
          onSelect={() => setMode("dpgf")}
        />
        <ModeCard
          selected={mode === "plans"}
          title={t.modes.plans}
          hint={t.modes.plansHint}
          badge={t.modes.new}
          icon={<Ruler className="size-[1.375rem]" />}
          compact={compact}
          onSelect={() => setMode("plans")}
        />
      </div>
      {mode !== null && (
        <div className="grid items-start gap-6 motion-safe:animate-menao-fade-up lg:grid-cols-[minmax(0,1fr)_21rem]">
          <div className="flex flex-col gap-5 rounded-card border border-border bg-surface p-5 shadow-card sm:p-6">
            {mode === "dpgf" ? (
              <DpgfTenderForm artisanId={artisanId} />
            ) : (
              <PlanTenderForm artisanId={artisanId} trades={trades} myTrades={myTrades} />
            )}
          </div>
          <HowItWorks mode={mode} />
        </div>
      )}
    </section>
  );
}

function ModeCard({
  selected,
  title,
  hint,
  badge,
  icon,
  compact,
  onSelect,
}: {
  selected: boolean;
  title: string;
  hint: string;
  badge?: string;
  icon: ReactNode;
  compact: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex items-center gap-3.5 rounded-[1.25rem] p-4 text-left transition-colors focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none sm:px-[1.125rem] ${compact ? "max-sm:py-2.5" : ""} ${
        selected
          ? "border-2 border-primary bg-primary-soft"
          : "border-[1.5px] border-dashed border-border-strong bg-surface hover:border-primary/50 hover:bg-background"
      }`}
    >
      <span
        aria-hidden="true"
        className={`flex size-12 shrink-0 items-center justify-center rounded-2xl text-label ${compact ? "max-sm:size-10" : ""} ${selected ? "bg-surface" : "bg-background"}`}
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-[0.97rem] font-semibold">{title}</span>
          {badge && (
            <span
              className={`rounded-chip bg-foreground px-2 py-0.5 text-xs font-bold text-surface ${compact ? "max-sm:hidden" : ""}`}
            >
              {badge}
            </span>
          )}
        </span>
        <span className={`text-sm text-muted-foreground ${compact ? "max-sm:hidden" : ""}`}>
          {hint}
        </span>
      </span>
      <ChevronRight
        aria-hidden="true"
        className={`size-5 shrink-0 transition-transform ${selected ? "rotate-90 text-primary" : "text-muted-foreground"}`}
      />
    </button>
  );
}

/** « Comment ça marche » (maquette du lot 35), selon ce que l'architecte a envoyé. */
function HowItWorks({ mode }: { mode: Mode }) {
  const steps = mode === "plans" ? t.how.plans : t.how.dpgf;
  return (
    <aside className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5 shadow-card">
      <h3 className="text-lg font-semibold">{t.how.title}</h3>
      <ol className="flex flex-col gap-3 text-sm">
        {steps.map((step, i) => (
          <li key={step} className="flex gap-3">
            <span className="w-4 shrink-0 font-bold text-primary-strong">{i + 1}</span>
            <span>{step}</span>
          </li>
        ))}
      </ol>
      <p className="flex items-start gap-2 text-sm text-muted-foreground">
        <HelpCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>{mode === "plans" ? t.how.plansNote : t.responsibility}</span>
      </p>
    </aside>
  );
}

function ProjectFields({ state }: { state: FormState }) {
  const v = state.values;
  return (
    <div className="grid gap-3 sm:grid-cols-[2fr_1.6fr_1.1fr]">
      <Field
        label={t.fields.name}
        name="name"
        required
        maxLength={160}
        placeholder={t.fields.namePlaceholder}
        defaultValue={v?.name}
        errors={state.fieldErrors?.name}
      />
      <Field label={t.fields.client} name="client" maxLength={160} defaultValue={v?.client} />
      <Field label={t.fields.dueShort} name="due" type="date" defaultValue={v?.due} />
    </div>
  );
}

/**
 * Envoi d'un formulaire avec dépôt de fichiers (F-269, point P2-59) : l'écran d'attente s'affiche
 * dès le clic. Passé en action de formulaire, le dépôt tournait dans une transition : React ne
 * montrait « Lecture… » qu'à la fin des envois, et le premier clic semblait sans effet. L'action
 * serveur part ensuite dans sa propre transition.
 */
function submitNow(submit: (formData: FormData) => Promise<void>) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void submit(new FormData(event.currentTarget));
  };
}

function DpgfTenderForm({ artisanId }: { artisanId: string }) {
  const id = useId();
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  // PDF dont le tableau ne se découpe pas sûrement : lu par l'IA, plus lentement (F-393).
  const [slow, setSlow] = useState(false);
  const [state, formAction, pending] = useActionState<NewTenderState, FormData>(
    createTender,
    initialFormState,
  );
  // Appel d'offres créé : la lecture part du navigateur, puis la page du résultat s'ouvre (F-384).
  const reading = Boolean(state.tenderId);
  const readFor = useRef<string | null>(null);
  useEffect(() => {
    const tenderId = state.tenderId;
    if (!tenderId || readFor.current === tenderId) return;
    readFor.current = tenderId;
    void readDpgfInBrowser(tenderId, { file, onModel: () => setSlow(true) }).then((href) =>
      router.push(href as Route),
    );
  }, [state.tenderId, router, file]);
  const [uploading, setUploading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  // Plusieurs DPGF dans un ZIP : l'artisan dit lequel (F-411).
  const [zip, setZip] = useState<OpenZip | null>(null);
  const [opening, setOpening] = useState(false);
  const busy = pending || uploading || reading;

  async function choose(added: File | undefined) {
    setFileError(null);
    setZip(null);
    if (!added || !isZip(added)) return setFile(added ?? null);
    setOpening(true);
    const opened = await openZip(added);
    const dpgfs = opened?.dpgf.filter((path) => dpgfKind({ name: path })) ?? [];
    if (!opened) setFileError(t.drop.zip.closed);
    else if (dpgfs.length > 1) setZip({ ...opened, dpgf: dpgfs });
    else if (dpgfs[0]) await take(opened, dpgfs[0]);
    else setFileError(t.drop.zip.noDpgf);
    setOpening(false);
  }

  async function take(opened: OpenZip, path: string) {
    const taken = await opened.extract(path);
    if (!taken) return setFileError(t.drop.zip.closed);
    setZip(null);
    setFile(taken);
  }

  async function submit(formData: FormData) {
    setFileError(null);
    setUploading(true);
    const upload = await uploadDpgf(artisanId, file);
    setUploading(false);
    if ("error" in upload) {
      setFileError(upload.error);
      return;
    }
    formData.set("path", upload.path);
    formData.set("fileName", file?.name.slice(0, 200) ?? "");
    // Après l'envoi du fichier (await) : on repasse dans une transition pour l'action.
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={submitNow(submit)} className="flex flex-col gap-5">
      {/* Un tableau se lit en quelques secondes ; un PDF confié à l'IA, en une minute environ. */}
      {busy && <ReadingScreen kind="dpgf" uploading={uploading} quick={!slow} />}
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <ProjectFields state={state} />
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold">{t.fields.file}</span>
        {file ? (
          <ul>
            <FileItem
              icon={<FileSpreadsheet className="size-4" />}
              name={file.name}
              info={`${dpgfKind(file) === "pdf" ? t.drop.pdfDpgf : t.drop.xlsx} · ${sizeLabel(file.size)}`}
              onRemove={() => setFile(null)}
              removeLabel={t.drop.remove(file.name)}
            />
          </ul>
        ) : (
          <DropZone
            id={`${id}-dpgf`}
            label={t.fields.file}
            multiple={false}
            accept={`${DPGF_ACCEPT},.zip,application/zip`}
            title={opening ? t.drop.zip.opening : t.drop.choose}
            hint={t.drop.dpgfZipHint}
            onFiles={(files) => void choose(files[0])}
          />
        )}
        {zip && (
          <div role="group" aria-label={t.drop.zip.choose} className="flex flex-col gap-2">
            <p className="text-sm font-semibold">{t.drop.zip.choose}</p>
            {zip.dpgf.map((path) => (
              <Button
                key={path}
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void take(zip, path)}
              >
                <span className="truncate">{path.split("/").at(-1)}</span>
              </Button>
            ))}
          </div>
        )}
        {(fileError ?? state.fieldErrors?.file?.[0]) && (
          <FieldError>{fileError ?? state.fieldErrors?.file?.[0]}</FieldError>
        )}
        <p className="text-sm text-muted-foreground">{t.fields.fileHint}</p>
      </div>
      <div className="flex justify-end">
        <Button type="submit" disabled={busy} block={false}>
          <Sparkles aria-hidden="true" className="size-4" />
          {busy ? t.reading : t.submit}
        </Button>
      </div>
    </form>
  );
}

export function PlanTenderForm({
  artisanId,
  trades,
  myTrades,
  dpgf,
}: {
  artisanId: string;
  trades: readonly TradeOption[];
  myTrades: readonly string[];
  /** DPGF à contrôler avec ces plans (F-387) : le projet est connu, rien à ressaisir. */
  dpgf?: { id: string; name: string; client: string | null; due: string | null };
}) {
  const [state, setState] = useState<NewTenderState>(initialFormState);
  const [sending, setSending] = useState<"files" | "tender" | null>(null);
  const { reading, read, progress } = usePlanReading();
  const picker = usePlanPicker(MAX_PLANS);
  const [preparing, setPreparing] = useState<PlanPreparation | null>(null);
  const [chosen, setChosen] = useState<string[]>(() => [...myTrades]);
  const [showOthers, setShowOthers] = useState(myTrades.length === 0);
  const busy = sending !== null || reading;
  const mine = trades.filter((tr) => myTrades.includes(tr.code));
  const others = trades.filter((tr) => !myTrades.includes(tr.code));

  async function submit(formData: FormData) {
    picker.setError(null);
    if (picker.files.length > 0 && chosen.length === 0) {
      picker.setError(t.plan.errors.trades);
      return;
    }
    setSending("files");
    const upload = await uploadPlans(artisanId, picker.files, picker.ready, setPreparing);
    setPreparing(null);
    if ("error" in upload) {
      setSending(null);
      picker.setError(upload.error);
      return;
    }
    setSending("tender");
    formData.set("files", JSON.stringify(upload.files));
    formData.delete("trades");
    for (const code of chosen) formData.append("trades", code);
    const created = await createPlanTender(state, formData);
    setSending(null);
    setState(created);
    const { tenderId, comparedTo } = created;
    // Appel d'offres créé : la lecture part du navigateur, puis la page du résultat s'ouvre (F-264).
    if (tenderId) read((options) => readPlansInBrowser(tenderId, comparedTo, options));
    // Refusé : les fichiers envoyés ne restent pas dans le dossier de l'entreprise.
    else await upload.discard();
  }

  const toggle = (code: string) =>
    setChosen((list) => (list.includes(code) ? list.filter((c) => c !== code) : [...list, code]));
  const tradeChip = (tr: TradeOption) => {
    const on = chosen.includes(tr.code);
    return (
      <button
        key={tr.code}
        type="button"
        role="checkbox"
        aria-checked={on}
        onClick={() => toggle(tr.code)}
        className={`inline-flex min-h-10 items-center gap-2 rounded-input border px-3 text-sm font-semibold transition-colors ${
          on ? "border-primary/30 bg-primary-soft" : "border-border bg-surface hover:bg-background"
        }`}
      >
        <span
          aria-hidden="true"
          className={`flex size-5 items-center justify-center rounded-md ${
            on ? "bg-primary text-white" : "border-[1.5px] border-border-strong bg-surface"
          }`}
        >
          {on && <Check className="size-3.5" strokeWidth={3} />}
        </span>
        {tr.label}
      </button>
    );
  };
  const message = picker.error ?? state.fieldErrors?.files?.[0] ?? state.fieldErrors?.trades?.[0];

  return (
    <form onSubmit={submitNow(submit)} className="flex flex-col gap-5">
      {busy && (
        <ReadingScreen
          kind="plan"
          uploading={sending !== null}
          preparing={preparing}
          {...progress}
        />
      )}
      {state.error && <Alert tone="error">{state.error}</Alert>}
      {dpgf ? (
        <>
          <input type="hidden" name="dpgf" value={dpgf.id} />
          <input type="hidden" name="name" value={dpgf.name} />
          <input type="hidden" name="client" value={dpgf.client ?? ""} />
          <input type="hidden" name="due" value={dpgf.due ?? ""} />
        </>
      ) : (
        <ProjectFields state={state} />
      )}
      <PlanPicker picker={picker} seekDpgf={!dpgf} />
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">{t.plan.trades}</legend>
        <p className="text-sm text-muted-foreground">{t.plan.tradesHint}</p>
        <div className="flex flex-wrap gap-2">
          {mine.map(tradeChip)}
          {showOthers && others.map(tradeChip)}
          {!showOthers && others.length > 0 && (
            <button
              type="button"
              onClick={() => setShowOthers(true)}
              className="inline-flex min-h-10 items-center gap-1.5 px-2 text-sm font-semibold text-primary-strong"
            >
              <Plus aria-hidden="true" className="size-4" />
              {t.plan.otherTrades}
            </button>
          )}
        </div>
      </fieldset>
      {message && <FieldError>{message}</FieldError>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className="text-sm text-muted-foreground">{t.plan.duration}</span>
        <Button type="submit" disabled={busy} block={false}>
          <Sparkles aria-hidden="true" className="size-4" />
          {busy ? t.plan.reading : t.plan.submit}
        </Button>
      </div>
    </form>
  );
}
