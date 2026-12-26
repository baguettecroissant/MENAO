"use client";

import {
  Check,
  ChevronRight,
  DraftingCompass,
  FileSpreadsheet,
  FolderOpen,
  HelpCircle,
  Image as ImageIcon,
  Loader2,
  Map as MapIcon,
  Plus,
  Ruler,
  Sheet,
  Sparkles,
  X,
} from "lucide-react";
import { MAX_PLAN_BYTES, MAX_SYMBOL_ZONE_IMAGES, MAX_TILES_PER_READING } from "@menao/core";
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
import { ReadingScreen } from "@/components/pro/reading-screen";
import { Alert, Button, Field, FieldError } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { readDpgfInBrowser, readPlansInBrowser } from "@/lib/artisan/plan-reading-client";
import { createPlanTender, createTender, type NewTenderState } from "@/lib/artisan/tender-actions";
import { type FormState, initialFormState } from "@/lib/auth/form";
import { drawingPdf, isDrawing, readDrawing } from "@/lib/cad";
import { createClient } from "@/lib/supabase/client";
import { pdfPageViews, photoSymbolZones, planViews } from "@/lib/upload/client";

const t = fr.pro.tenders;
const TYPES = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
} as const;
const MAX_BYTES = 15 * 1024 * 1024;
const MAX_PLANS = 10;
/** Photo d'un plan : réduite et réencodée en JPEG avant l'envoi (5 Mo au plus pour le modèle). */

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
}: {
  artisanId: string;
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
      <div role="radiogroup" aria-label={t.modes.legend} className="grid gap-3.5 sm:grid-cols-2">
        <ModeCard
          selected={mode === "dpgf"}
          title={t.modes.dpgf}
          hint={t.modes.dpgfHint}
          icon={<Sheet className="size-[1.375rem]" />}
          onSelect={() => setMode("dpgf")}
        />
        <ModeCard
          selected={mode === "plans"}
          title={t.modes.plans}
          hint={t.modes.plansHint}
          badge={t.modes.new}
          icon={<Ruler className="size-[1.375rem]" />}
          onSelect={() => setMode("plans")}
        />
      </div>
      {mode === null ? (
        <p className="text-sm text-muted-foreground">{t.newChoose}</p>
      ) : (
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
  onSelect,
}: {
  selected: boolean;
  title: string;
  hint: string;
  badge?: string;
  icon: ReactNode;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex items-center gap-3.5 rounded-[1.25rem] p-4 text-left transition-colors focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none sm:px-[1.125rem] ${
        selected
          ? "border-2 border-primary bg-primary-soft"
          : "border-[1.5px] border-dashed border-border-strong bg-surface hover:border-primary/50 hover:bg-background"
      }`}
    >
      <span
        aria-hidden="true"
        className={`flex size-12 shrink-0 items-center justify-center rounded-2xl text-label ${selected ? "bg-surface" : "bg-background"}`}
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-[0.97rem] font-semibold">{title}</span>
          {badge && (
            <span className="rounded-chip bg-foreground px-2 py-0.5 text-xs font-bold text-surface">
              {badge}
            </span>
          )}
        </span>
        <span className="text-sm text-muted-foreground">{hint}</span>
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

/** Zone de dépôt en pointillés (maquette) : clic ou glisser-déposer. */
function DropZone({
  id,
  label,
  multiple,
  accept,
  title,
  hint,
  onFiles,
}: {
  id: string;
  /** Nom du champ de fichier (lecteurs d'écran). */
  label: string;
  multiple: boolean;
  accept: string;
  title: string;
  hint: string;
  onFiles: (files: File[]) => void;
}) {
  const [over, setOver] = useState(false);
  return (
    <label
      htmlFor={id}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onFiles([...e.dataTransfer.files]);
      }}
      className={`flex cursor-pointer items-center justify-center gap-2 rounded-input border-[1.5px] border-dashed px-4 py-4 text-sm text-muted-foreground transition-colors hover:border-primary/60 ${
        over ? "border-primary bg-primary-softer" : "border-border-strong"
      }`}
    >
      <FolderOpen aria-hidden="true" className="size-5 shrink-0" />
      <span>
        <span className="font-semibold text-primary-strong">{title}</span> · {hint}
      </span>
      <input
        id={id}
        type="file"
        aria-label={label}
        multiple={multiple}
        accept={accept}
        className="sr-only"
        onChange={(e) => {
          onFiles([...(e.target.files ?? [])]);
          e.target.value = "";
        }}
      />
    </label>
  );
}

function FileItem({
  icon,
  name,
  info,
  warn = false,
  onRemove,
  removeLabel,
}: {
  icon: ReactNode;
  name: string;
  info: string;
  warn?: boolean;
  onRemove: () => void;
  removeLabel: string;
}) {
  return (
    <li className="flex items-center gap-3 rounded-input border border-border bg-surface px-3.5 py-2.5">
      <span
        aria-hidden="true"
        className={`flex size-9 shrink-0 items-center justify-center rounded-xl ${
          warn ? "bg-warning-soft text-warning" : "bg-primary-soft text-primary-strong"
        }`}
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-semibold">{name}</span>
        <span
          className={`text-xs ${warn ? "font-semibold text-warning" : "text-muted-foreground"}`}
        >
          {info}
        </span>
      </span>
      <button
        type="button"
        aria-label={removeLabel}
        onClick={onRemove}
        className="rounded-full p-1.5 text-muted-foreground hover:bg-background hover:text-foreground"
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </li>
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

const sizeLabel = (bytes: number) =>
  bytes >= 1024 * 1024
    ? `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} Mo`
    : `${Math.max(1, Math.round(bytes / 1024))} Ko`;

function DpgfTenderForm({ artisanId }: { artisanId: string }) {
  const id = useId();
  const router = useRouter();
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
    void readDpgfInBrowser(tenderId).then((href) => router.push(href as Route));
  }, [state.tenderId, router]);
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const busy = pending || uploading || reading;

  async function submit(formData: FormData) {
    setFileError(null);
    const extension = file ? file.name.toLowerCase().split(".").pop() : null;
    // Excel, ou PDF lu par l'IA (ADR 0288).
    const kind = extension === "xlsx" || extension === "pdf" ? extension : null;
    if (!file || file.size === 0 || !kind) {
      setFileError(t.errors.file ?? null);
      return;
    }
    if (file.size > MAX_BYTES) {
      setFileError(t.errors.tooLarge ?? null);
      return;
    }
    setUploading(true);
    const path = `${artisanId}/${crypto.randomUUID()}.${kind}`;
    const { error } = await createClient()
      .storage.from("tender-files")
      .upload(path, file, { contentType: TYPES[kind], upsert: false });
    setUploading(false);
    if (error) {
      setFileError(t.errors.upload ?? null);
      return;
    }
    formData.set("path", path);
    formData.set("fileName", file.name.slice(0, 200));
    // Après l'envoi du fichier (await) : on repasse dans une transition pour l'action.
    startTransition(() => formAction(formData));
  }

  return (
    <form onSubmit={submitNow(submit)} className="flex flex-col gap-5">
      {/* Un PDF est lu par l'IA (environ une minute) ; un Excel est repris en quelques secondes. */}
      {busy && (
        <ReadingScreen
          kind="dpgf"
          uploading={uploading}
          quick={!file?.name.toLowerCase().endsWith(".pdf")}
        />
      )}
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <ProjectFields state={state} />
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold">{t.fields.file}</span>
        {file ? (
          <ul>
            <FileItem
              icon={<FileSpreadsheet className="size-4" />}
              name={file.name}
              info={`${file.name.toLowerCase().endsWith(".pdf") ? t.drop.pdfDpgf : t.drop.xlsx} · ${sizeLabel(file.size)}`}
              onRemove={() => setFile(null)}
              removeLabel={t.drop.remove(file.name)}
            />
          </ul>
        ) : (
          <DropZone
            id={`${id}-dpgf`}
            label={t.fields.file}
            multiple={false}
            accept=".xlsx,.pdf,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/pdf"
            title={t.drop.choose}
            hint={t.drop.dpgfHint}
            onFiles={(files) => setFile(files[0] ?? null)}
          />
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

/** Un dessin AutoCAD est lu sur l'ordinateur : son poids n'est pas celui d'un envoi. */
const MAX_DRAWING_BYTES = 60 * 1024 * 1024;

type DrawingResult = { pdf: File; info: string } | { error: string };
/** Lecture lancée au dépôt ; `result` une fois finie. */
type DrawingState = { reading: Promise<DrawingResult>; result?: DrawingResult };

/** Ce qu'un dessin a donné : pages, pièces mesurées, fichiers liés absents. */
function drawingResult(file: File, answer: Awaited<ReturnType<typeof readDrawing>>): DrawingResult {
  if (!answer.ok) return { error: t.drop.drawing.errors[answer.code] };
  const { drawing } = answer;
  const pdf = drawingPdf(file, drawing);
  if (pdf.size > MAX_BYTES) return { error: t.drop.drawing.errors.tooHeavy };
  return {
    pdf,
    info: [
      t.drop.drawing.read(drawing.pages, drawing.rooms),
      ...(drawing.missing.length ? [t.drop.drawing.missing(drawing.missing)] : []),
    ].join(" "),
  };
}

/** Genre d'un plan : dessin AutoCAD converti en PDF, PDF tel quel, photo réencodée en JPEG. */
function planKind(file: File): "drawing" | "pdf" | "jpg" | null {
  if (isDrawing(file)) return "drawing";
  const extension = file.name.toLowerCase().split(".").pop() ?? "";
  if (extension === "pdf" || file.type === "application/pdf") return "pdf";
  if (["jpg", "jpeg", "png"].includes(extension) || /^image\/(jpeg|png)$/.test(file.type)) {
    return "jpg";
  }
  return null;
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
  const id = useId();
  const router = useRouter();
  const [state, formAction, pending] = useActionState<NewTenderState, FormData>(
    createPlanTender,
    initialFormState,
  );
  // Appel d'offres créé : la lecture part du navigateur, puis la page du résultat s'ouvre (F-264).
  const reading = Boolean(state.tenderId);
  const readFor = useRef<string | null>(null);
  useEffect(() => {
    const tenderId = state.tenderId;
    if (!tenderId || readFor.current === tenderId) return;
    readFor.current = tenderId;
    void readPlansInBrowser(tenderId, state.comparedTo).then((href) => {
      router.push(href as Route);
      // Même page rouverte (DPGF contrôlé) : ses données viennent de changer.
      if (state.comparedTo) router.refresh();
    });
  }, [state.tenderId, state.comparedTo, router]);
  const [files, setFiles] = useState<File[]>([]);
  // Dessins AutoCAD : lus dès leur dépôt, l'artisan voit tout de suite ce qu'ils contiennent.
  const [drawings, setDrawings] = useState<ReadonlyMap<File, DrawingState>>(new Map());
  const [chosen, setChosen] = useState<string[]>(() => [...myTrades]);
  const [showOthers, setShowOthers] = useState(myTrades.length === 0);
  const [uploading, setUploading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const busy = pending || uploading || reading;
  const mine = trades.filter((tr) => myTrades.includes(tr.code));
  const others = trades.filter((tr) => !myTrades.includes(tr.code));

  function addFiles(added: File[]) {
    setFileError(null);
    const valid = added.filter((f) => planKind(f));
    if (valid.length < added.length) setFileError(t.plan.errors.files);
    setFiles((current) => [...current, ...valid].slice(0, MAX_PLANS));
    if (files.length + valid.length > MAX_PLANS) setFileError(t.plan.errors.tooMany);
    for (const file of valid.slice(0, MAX_PLANS - files.length)) {
      if (planKind(file) === "drawing") void openDrawing(file);
    }
  }

  async function openDrawing(file: File) {
    const reading: Promise<DrawingResult> =
      file.size > MAX_DRAWING_BYTES
        ? Promise.resolve({ error: t.drop.drawing.errors.tooLarge })
        : readDrawing(file).then(
            (answer) => drawingResult(file, answer),
            () => ({ error: t.drop.drawing.errors.unreadable }),
          );
    setDrawings((map) => new Map(map).set(file, { reading }));
    const result = await reading;
    setDrawings((map) => new Map(map).set(file, { reading, result }));
  }

  async function submit(formData: FormData) {
    setFileError(null);
    if (files.length === 0) {
      setFileError(t.plan.errors.files);
      return;
    }
    if (files.some((f) => planKind(f) !== "drawing" && f.size > MAX_BYTES)) {
      setFileError(t.plan.errors.tooLarge);
      return;
    }
    if (chosen.length === 0) {
      setFileError(t.plan.errors.trades);
      return;
    }
    setUploading(true);
    // Fichiers à envoyer : chaque dessin est remplacé par le PDF qui en est tiré.
    const plans: { kind: "pdf" | "jpg"; body: File; name: string }[] = [];
    for (const file of files) {
      const kind = planKind(file);
      if (!kind) continue;
      if (kind !== "drawing") {
        plans.push({ kind, body: file, name: file.name });
        continue;
      }
      const drawing = await drawings.get(file)?.reading;
      if (!drawing || "error" in drawing) {
        setUploading(false);
        setFileError(t.drop.drawing.remove(file.name));
        return;
      }
      plans.push({ kind: "pdf", body: drawing.pdf, name: file.name });
    }
    // Les photos sont réduites avant l'envoi : seuls les PDF partent avec leur poids d'origine.
    const pdfBytes = plans.reduce((sum, p) => sum + (p.kind === "pdf" ? p.body.size : 0), 0);
    if (pdfBytes > MAX_PLAN_BYTES) {
      setUploading(false);
      setFileError(t.plan.errors.tooLargeTogether);
      return;
    }
    const supabase = createClient();
    type Tile = { path: string; col: number; row: number; cols: number; rows: number };
    type PdfPage = { path: string; page: number };
    type Zone = { path: string; page: number; x: number; y: number; w: number; h: number };
    const uploaded: {
      path: string;
      name: string;
      tiles: Tile[];
      pages: PdfPage[];
      symbolZones: Zone[];
    }[] = [];
    // Images de plan découpées en zones agrandies pour la seconde lecture des symboles (ADR 0338).
    let zoneImages = MAX_SYMBOL_ZONE_IMAGES;
    const sent: string[] = [];
    // Fichiers déjà envoyés retirés : rien ne reste sans appel d'offres.
    const abort = async () => {
      if (sent.length) await supabase.storage.from("tender-files").remove(sent);
      setUploading(false);
      setFileError(t.errors.upload ?? null);
    };
    const send = async (kind: "pdf" | "jpg", body: Blob) => {
      const path = `${artisanId}/${crypto.randomUUID()}.${kind}`;
      const { error } = await supabase.storage.from("tender-files").upload(path, body, {
        contentType: kind === "pdf" ? "application/pdf" : "image/jpeg",
        upsert: false,
      });
      if (error) return null;
      sent.push(path);
      return path;
    };
    const sendZones = async (
      page: number,
      zones: { zone: { x: number; y: number; w: number; h: number }; blob: Blob }[],
    ) => {
      const out: Zone[] = [];
      for (const z of zones) {
        const zonePath = await send("jpg", z.blob);
        if (!zonePath) return null;
        out.push({ path: zonePath, page, ...z.zone });
      }
      return out;
    };
    let tileBudget = MAX_TILES_PER_READING;
    for (const { kind, body: file, name } of plans) {
      if (kind === "pdf") {
        const path = await send("pdf", file);
        if (!path) return abort();
        // Pages rendues en images (ADR 0328) : tracées et mesurées comme une photo.
        const pages: PdfPage[] = [];
        const symbolZones: Zone[] = [];
        const rendered = await pdfPageViews(file, 0.85, zoneImages);
        zoneImages -= rendered.filter((v) => v.zones.length).length;
        for (const view of rendered) {
          const pagePath = await send("jpg", view.blob);
          if (!pagePath) return abort();
          pages.push({ path: pagePath, page: view.page });
          const zones = await sendZones(view.page, view.zones);
          if (!zones) return abort();
          symbolZones.push(...zones);
        }
        uploaded.push({ path, name: name.slice(0, 200), tiles: [], pages, symbolZones });
        continue;
      }
      // Photo : vue d'ensemble, puis zones agrandies lues en haute définition (ADR 0325).
      let views;
      try {
        views = await planViews(file);
      } catch {
        return abort();
      }
      const [overview, ...zones] = views;
      const path = overview ? await send("jpg", overview.blob) : null;
      if (!path) return abort();
      const tiles: Tile[] = [];
      // Zones au plus par lecture : au-delà, les plans suivants gardent leur vue d'ensemble.
      if (zones.length <= tileBudget) {
        for (const zone of zones) {
          const tilePath = zone.tile ? await send("jpg", zone.blob) : null;
          if (!tilePath || !zone.tile) return abort();
          tiles.push({ path: tilePath, ...zone.tile });
        }
        tileBudget -= zones.length;
      }
      let symbolZones: Zone[] = [];
      if (zoneImages > 0) {
        const zones = await sendZones(1, await photoSymbolZones(file));
        if (!zones) return abort();
        if (zones.length) zoneImages--;
        symbolZones = zones;
      }
      uploaded.push({ path, name: name.slice(0, 200), tiles, pages: [], symbolZones });
    }
    setUploading(false);
    formData.set("files", JSON.stringify(uploaded));
    formData.delete("trades");
    for (const code of chosen) formData.append("trades", code);
    startTransition(() => formAction(formData));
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
  const message = fileError ?? state.fieldErrors?.files?.[0] ?? state.fieldErrors?.trades?.[0];

  return (
    <form onSubmit={submitNow(submit)} className="flex flex-col gap-5">
      {busy && <ReadingScreen kind="plan" uploading={uploading} />}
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
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold">{t.plan.files}</span>
        {files.length > 0 && (
          <ul className="flex flex-col gap-2">
            {files.map((file, i) => {
              const kind = planKind(file);
              const drawing = drawings.get(file)?.result;
              const reading = kind === "drawing" && !drawing;
              const failed = drawing !== undefined && "error" in drawing;
              const info = reading
                ? t.drop.drawing.reading
                : drawing
                  ? "error" in drawing
                    ? drawing.error
                    : drawing.info
                  : kind === "pdf"
                    ? `${t.drop.pdfPlan} · ${sizeLabel(file.size)}`
                    : t.drop.photo;
              return (
                <FileItem
                  key={`${file.name}-${i}`}
                  icon={
                    reading ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : kind === "drawing" ? (
                      <DraftingCompass className="size-4" />
                    ) : kind === "pdf" ? (
                      <MapIcon className="size-4" />
                    ) : (
                      <ImageIcon className="size-4" />
                    )
                  }
                  name={file.name}
                  info={info}
                  warn={failed || kind === "jpg"}
                  onRemove={() => setFiles((list) => list.filter((_, j) => j !== i))}
                  removeLabel={t.drop.remove(file.name)}
                />
              );
            })}
          </ul>
        )}
        <DropZone
          id={`${id}-plans`}
          label={t.plan.files}
          multiple
          accept=".pdf,.dwg,.dxf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          title={files.length ? t.drop.addPlan : t.drop.choosePlans}
          hint={t.drop.plansHint}
          onFiles={addFiles}
        />
      </div>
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
