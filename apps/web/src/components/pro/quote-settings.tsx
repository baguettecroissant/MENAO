"use client";

import { settingsHref } from "@/lib/artisan/settings-paths";
import {
  DOCUMENT_COLORS,
  DOCUMENT_COLOR_KEYS,
  DOCUMENT_TEMPLATES,
  INSTALLMENT_COUNTS,
  QUOTE_NOTE_MAX_LENGTH,
  QUOTE_VALIDITY_CHOICES,
  RETENTION_DEFAULT_PERCENT,
  RETENTION_MAX_PERCENT,
  RETENTION_MIN_PERCENT,
  formatEurosInput,
  installmentFeeCents,
  parisToday,
  parseCoefficient,
  parseEuros,
  parseRatePercent,
  paymentScheduleError,
  type DocumentColor,
  type DocumentTemplate,
  type QuoteRetention,
} from "@menao/core";
import { sampleQuoteData, type QuotePdfData } from "@menao/documents";
import { useQueryClient } from "@tanstack/react-query";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Euro,
  Eye,
  FileText,
  Loader2,
  Palette,
  Plus,
  Trash2,
  ZoomIn,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  PreviewDialog,
  PreviewSheet,
  downloadSamplePdf,
  usePreviewLogo,
  useQuotePreview,
  type PreviewLogoSource,
} from "@/components/pro/document-preview";
import { ScheduleBar, TrancheDot, percentOf } from "@/components/pro/payment-schedule";
import { inputClasses } from "@/components/ui";
import { ProSpaceContext } from "@/components/pro/app/space-context";
import { fr } from "@/i18n/fr";
import { MONEY_KEY } from "@/lib/artisan/money-data";
import { QUOTE_SETTINGS_KEY } from "@/lib/artisan/quote-settings-queries";
import {
  saveDocumentStyle,
  saveInstallments,
  savePricing,
  saveQuotePresentation,
  saveReminders,
  saveRetentionDefault,
  saveSchedule,
  saveStandardLines,
  setAutoDraft,
  type QuoteSettingsResult,
} from "@/lib/artisan/quote-settings-actions";
import type { QuoteSettingsView, StandardDraftLine } from "@/lib/artisan/quote-settings-view";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.quoteSettings;
const lib = fr.pro.library.settings;
const MAX_LINES = 10;
const TYPING_DELAY = 700;
/** Exemple des frais du paiement en plusieurs fois (F-447) : 1 500 €. */
const INSTALLMENTS_EXAMPLE_CENTS = 150_000;
const BLOCKS = ["prix", "conditions", "document"] as const;
type BlockKey = (typeof BLOCKS)[number];
type Trigger = "signature" | "demarrage" | "reception";

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100).replace(/,00(?=\s*€)/, "");

const BLOCK_ICONS: Record<BlockKey, LucideIcon> = {
  prix: Euro,
  conditions: FileText,
  document: Palette,
};

// ---------------------------------------------------------------------------
// Enregistrement automatique (décision 8 du lot 116) : chaque changement part tout seul.
// ---------------------------------------------------------------------------

type SaveTask = () => Promise<QuoteSettingsResult>;
type SaveFn = (key: string, task: SaveTask, delay?: number) => void;
type SaveStatus = "saving" | "saved" | "error";

function useAutosave() {
  const queryClient = useQueryClient();
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const queued = useRef(new Map<string, SaveTask>());
  const mounted = useRef(true);
  const [running, setRunning] = useState(0);
  const [waiting, setWaiting] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const execute = useCallback(
    async (key: string, task: SaveTask) => {
      if (mounted.current) setRunning((n) => n + 1);
      const result = await task().catch((): QuoteSettingsResult => ({
        ok: false,
        error: fr.errors.generic,
      }));
      if (result.ok) {
        // Relu à la prochaine visite, sans recharger l'écran en cours.
        void queryClient.invalidateQueries({ queryKey: QUOTE_SETTINGS_KEY, refetchType: "none" });
        void queryClient.invalidateQueries({ queryKey: MONEY_KEY, refetchType: "none" });
      }
      if (!mounted.current) return;
      setRunning((n) => n - 1);
      setErrors((current) => {
        const next = { ...current };
        if (result.ok) delete next[key];
        else next[key] = result.error;
        return next;
      });
    },
    [queryClient],
  );

  const save = useCallback<SaveFn>(
    (key, task, delay = 0) => {
      const timer = timers.current.get(key);
      if (timer) clearTimeout(timer);
      queued.current.set(key, task);
      setWaiting(queued.current.size);
      timers.current.set(
        key,
        setTimeout(() => {
          timers.current.delete(key);
          queued.current.delete(key);
          setWaiting(queued.current.size);
          void execute(key, task);
        }, delay),
      );
    },
    [execute],
  );

  /** Saisie incomplète : rien n'est envoyé, et l'enregistrement en attente est annulé. */
  const hold = useCallback((key: string) => {
    const timer = timers.current.get(key);
    if (timer) clearTimeout(timer);
    timers.current.delete(key);
    queued.current.delete(key);
    setWaiting(queued.current.size);
  }, []);

  // En quittant l'écran, ce qui attendait la fin de la saisie part tout de suite.
  useEffect(() => {
    mounted.current = true;
    const pendingTimers = timers.current;
    const pendingTasks = queued.current;
    return () => {
      mounted.current = false;
      pendingTimers.forEach(clearTimeout);
      pendingTasks.forEach((task, key) => void execute(key, task));
      pendingTimers.clear();
      pendingTasks.clear();
    };
  }, [execute]);

  const status: SaveStatus =
    running + waiting > 0 ? "saving" : Object.keys(errors).length ? "error" : "saved";
  return { save, hold, errors, status };
}

function StatusLine({ status, className = "" }: { status: SaveStatus; className?: string }) {
  return (
    <p
      role="status"
      aria-live="polite"
      className={`flex items-center gap-1.5 text-sm font-semibold ${
        status === "error"
          ? "text-danger"
          : status === "saving"
            ? "text-muted-foreground"
            : "text-success"
      } ${className}`}
    >
      {status === "saving" ? (
        <Loader2 aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
      ) : status === "error" ? (
        <AlertCircle aria-hidden="true" className="size-4" />
      ) : (
        <Check aria-hidden="true" className="size-4" />
      )}
      {t.status[status]}
    </p>
  );
}

function ErrorText({ children }: { children: ReactNode }) {
  return <p className="text-sm font-medium text-danger">{children}</p>;
}

// ---------------------------------------------------------------------------
// Petites briques : section, boutons segmentés, interrupteur, « Plus d'options ».
// ---------------------------------------------------------------------------

function Section({
  title,
  aside,
  children,
  id,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  id?: string;
}) {
  return (
    <section className="flex flex-col gap-3 border-t border-border pt-5 first:border-t-0 first:pt-0">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 id={id} className="text-[0.9375rem] font-bold">
          {title}
        </h3>
        {aside && <span className="text-[0.8125rem] text-muted-foreground">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

type SegmentOption<T> = { value: T; title: ReactNode; hint?: string; label: string };

function Segments<T extends string | number | null>({
  label,
  options,
  value,
  onChange,
  disabled = false,
  className = "grid-cols-4",
  cards = false,
}: {
  label: string;
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
  /** Sur téléphone : des cartes séparées (TVA en deux rangées). */
  cards?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={`grid gap-1 rounded-[0.875rem] bg-background p-1 ${
        cards ? "max-sm:gap-2 max-sm:bg-transparent max-sm:p-0" : ""
      } ${className}`}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={option.label}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={`flex flex-col items-center justify-center rounded-[0.625rem] px-2.5 py-2 text-center transition-colors disabled:opacity-50 ${
              option.hint ? "min-h-14" : "min-h-11"
            } ${on ? "bg-ink text-surface" : "hover:bg-surface"} ${
              cards && !on ? "max-sm:border max-sm:border-border max-sm:bg-surface" : ""
            }`}
          >
            <span className="text-[0.9375rem] font-bold">{option.title}</span>
            {option.hint && (
              <span
                className={`text-[0.75rem] ${on ? "text-surface/80" : "text-muted-foreground"}`}
              >
                {option.hint}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function Switch({
  checked,
  onChange,
  disabled = false,
  labelledBy,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  labelledBy: string;
}) {
  return (
    <label className="relative inline-flex shrink-0 cursor-pointer items-center">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        aria-labelledby={labelledBy}
        onChange={(event) => onChange(event.currentTarget.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className="h-[1.625rem] w-11 rounded-full bg-border-strong transition-colors peer-checked:bg-success peer-focus-visible:ring-4 peer-focus-visible:ring-primary/20 peer-disabled:opacity-60"
      />
      <span
        aria-hidden="true"
        className="absolute top-[3px] left-[3px] size-5 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-[18px] motion-reduce:transition-none"
      />
    </label>
  );
}

function MoreOptions({ label, children }: { label: string; children: ReactNode }) {
  return (
    <details className="group border-t border-border pt-4">
      <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold text-primary-strong hover:underline [&::-webkit-details-marker]:hidden">
        <Plus
          aria-hidden="true"
          className="size-4 transition-transform group-open:rotate-45 motion-reduce:transition-none"
        />
        {label}
      </summary>
      <div className="flex flex-col gap-4 pt-4">{children}</div>
    </details>
  );
}

function UnitInput({
  id,
  label,
  hint,
  value,
  onChange,
  unit,
  placeholder,
  invalid,
}: {
  id: string;
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  unit?: string;
  placeholder?: string;
  invalid?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[0.9375rem] font-bold">
        {label}
      </label>
      <span className="relative">
        <input
          id={id}
          inputMode="decimal"
          value={value}
          placeholder={placeholder}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={`${id}-aide`}
          onChange={(event) => onChange(event.currentTarget.value)}
          className={`${inputClasses} text-right font-bold tabular-nums ${unit ? "pr-14" : ""}`}
        />
        {unit && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-sm text-muted-foreground"
          >
            {unit}
          </span>
        )}
      </span>
      <span id={`${id}-aide`} className="text-[0.8125rem] text-muted-foreground">
        {hint}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// « Ajouté à chaque brouillon » : enregistré dès que les lignes sont complètes.
// ---------------------------------------------------------------------------

type EditableLine = StandardDraftLine & { key: number; price: string };

function StandardLines({
  initial,
  save,
  hold,
  error,
}: {
  initial: StandardDraftLine[];
  save: SaveFn;
  hold: (key: string) => void;
  error?: string;
}) {
  const [counter, setCounter] = useState(initial.length);
  const [incomplete, setIncomplete] = useState(false);
  const [lines, setLines] = useState<EditableLine[]>(() =>
    initial.map((l, i) => ({ ...l, key: i, price: formatEurosInput(l.unitPriceHtCents) })),
  );

  function commit(next: EditableLine[], delay: number) {
    setLines(next);
    const payload = next.map((line) => ({
      designation: line.designation.trim(),
      type: line.type,
      unit: line.unit,
      quantityMilli: line.quantityMilli,
      unitPriceHtCents: parseEuros(line.price) ?? -1,
      unitCostCents: line.unitCostCents,
      active: line.active,
    }));
    const bad = payload.some((l) => !l.designation || l.unitPriceHtCents < 0);
    setIncomplete(bad);
    if (bad) hold("lignes");
    else save("lignes", () => saveStandardLines(payload), delay);
  }

  const update = (key: number, patch: Partial<EditableLine>, delay = TYPING_DELAY) =>
    commit(
      lines.map((l) => (l.key === key ? { ...l, ...patch } : l)),
      delay,
    );

  function add() {
    setLines((current) => [
      ...current,
      {
        key: counter,
        designation: "",
        type: "autre",
        unit: "forfait",
        quantityMilli: 1000,
        unitPriceHtCents: 0,
        unitCostCents: null,
        active: true,
        price: "",
      },
    ]);
    setCounter((c) => c + 1);
    setIncomplete(true);
    hold("lignes");
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-[0.8125rem] text-muted-foreground">{t.linesText}</p>
      {lines.length > 0 && (
        <ul className="flex flex-col divide-y divide-border rounded-input border border-border">
          {lines.map((line) => (
            <li key={line.key} className="flex flex-wrap items-center gap-2 px-3 py-2.5">
              <input
                type="checkbox"
                checked={line.active}
                onChange={(e) => update(line.key, { active: e.currentTarget.checked }, 0)}
                aria-label={t.lineActive(line.designation || t.lineDesignation)}
                className="size-4.5 accent-primary"
              />
              <input
                value={line.designation}
                maxLength={200}
                onChange={(e) => update(line.key, { designation: e.currentTarget.value })}
                aria-label={t.lineDesignation}
                placeholder={t.lineDesignation}
                className={`${inputClasses} min-w-0 flex-1 basis-48`}
              />
              <span className="flex items-center gap-1.5">
                <input
                  value={line.price}
                  inputMode="decimal"
                  onChange={(e) => update(line.key, { price: e.currentTarget.value })}
                  aria-label={t.linePrice}
                  placeholder="0,00"
                  className={`${inputClasses} w-28 text-right tabular-nums`}
                />
                <span className="text-sm text-muted-foreground">€</span>
              </span>
              <button
                type="button"
                onClick={() =>
                  commit(
                    lines.filter((l) => l.key !== line.key),
                    0,
                  )
                }
                aria-label={t.lineRemove(line.designation || t.lineDesignation)}
                className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-danger-soft hover:text-danger"
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {incomplete && <p className="text-sm text-muted-foreground">{t.linesInvalid}</p>}
      {error && <ErrorText>{error}</ErrorText>}
      {lines.length < MAX_LINES ? (
        <button
          type="button"
          onClick={add}
          className="flex min-h-11 w-full items-center justify-center gap-2 rounded-input border-[1.5px] border-dashed border-border-strong text-[0.9375rem] font-semibold text-primary-strong hover:bg-background"
        >
          <Plus aria-hidden="true" className="size-4" />
          {t.addLine}
        </button>
      ) : (
        <p className="text-sm text-muted-foreground">{t.max}</p>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bloc repliable (ordinateur) ; sur téléphone, un bloc ouvert prend tout l'écran.
// ---------------------------------------------------------------------------

function Block({
  id,
  title,
  summary,
  open,
  onToggle,
  hidden,
  status,
  children,
}: {
  id: BlockKey;
  title: string;
  summary: string;
  open: boolean;
  onToggle: () => void;
  /** Téléphone : un autre bloc est ouvert. */
  hidden: boolean;
  status: SaveStatus;
  children: ReactNode;
}) {
  const Icon = BLOCK_ICONS[id];
  const panel = `bloc-${id}`;
  return (
    <section
      id={id}
      aria-label={title}
      className={`scroll-mt-24 rounded-[1.25rem] border border-border bg-surface shadow-[0_1px_2px_rgb(15_23_42/0.04)] ${
        hidden ? "max-lg:hidden" : ""
      } ${open ? "max-lg:border-0 max-lg:bg-transparent max-lg:shadow-none" : ""}`}
    >
      {open && (
        <div className="flex flex-col gap-1 pb-4 lg:hidden">
          <button
            type="button"
            onClick={onToggle}
            className="inline-flex items-center gap-1 self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
            {t.backToList}
          </button>
          <div className="flex items-end justify-between gap-3">
            <h2 className="text-[1.75rem] leading-[1.05]">{title}</h2>
            <StatusLine status={status} className="pb-1" />
          </div>
        </div>
      )}
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={open ? panel : undefined}
        className={`flex w-full items-center gap-3.5 rounded-[1.25rem] p-4 text-left hover:bg-background/60 sm:p-5 ${
          open ? "max-lg:hidden" : ""
        }`}
      >
        <span
          aria-hidden="true"
          className="flex size-11 shrink-0 items-center justify-center rounded-[0.875rem] bg-background text-label"
        >
          <Icon className="size-5" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-[1.125rem] leading-tight font-bold tracking-tight lg:text-[1.25rem]">
            {title}
          </span>
          <span className="text-[0.875rem] text-muted-foreground">{summary}</span>
        </span>
        <ChevronRight aria-hidden="true" className="size-5 text-muted-foreground lg:hidden" />
        <ChevronDown
          aria-hidden="true"
          className={`size-5 text-muted-foreground transition-transform max-lg:hidden motion-reduce:transition-none ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {open && (
        <div
          id={panel}
          className="flex flex-col gap-5 lg:mx-5 lg:border-t lg:border-border lg:pt-5 lg:pb-5"
        >
          {children}
        </div>
      )}
    </section>
  );
}

/** Vignette d'un modèle, dessinée comme le PDF avec la couleur choisie. */
function TemplateThumb({
  sample,
  template,
  logo,
}: {
  sample: QuotePdfData;
  template: DocumentTemplate;
  logo: PreviewLogoSource | null;
}) {
  const data = useMemo(
    () => ({ ...sample, style: { template, color: sample.style?.color ?? "bleu" } }),
    [sample, template],
  );
  const pages = useQuotePreview(data, logo);
  return <PreviewSheet pages={pages} logoUrl={logo?.url ?? null} />;
}

const nameOfTemplate = (template: DocumentTemplate) => t.document.templates[template].name;
const nameOfColor = (color: DocumentColor) => t.document.colors[color];

// ---------------------------------------------------------------------------
// L'écran
// ---------------------------------------------------------------------------

/**
 * « Mes réglages de devis » (lot 116, F-307, ADR 0499 ; avant : F-235, F-236, F-285) : trois
 * blocs sur une page — Mes prix, Mes conditions (avec l'échéancier), Mon document — enregistrés
 * à chaque changement, et à côté le vrai devis, dessiné comme le PDF.
 */
export function QuoteSettings({ view }: { view: QuoteSettingsView }) {
  const software = use(ProSpaceContext)?.software;
  const uid = useId();
  const { save, hold, errors, status } = useAutosave();
  // Lien direct vers un bloc : /pro/devis/reglages?bloc=conditions (ancien /pro/paiements).
  const search = useSearchParams();
  const [open, setOpen] = useState<BlockKey | null>(() => {
    const wanted = search.get("bloc");
    return BLOCKS.find((block) => block === wanted) ?? null;
  });
  const [previewOpen, setPreviewOpen] = useState(false);

  // Mes prix
  const [hourPrice, setHourPrice] = useState(
    view.settings.hourPriceCents === null ? "" : formatEurosInput(view.settings.hourPriceCents),
  );
  const [hourCost, setHourCost] = useState(
    view.settings.hourCostCents === null ? "" : formatEurosInput(view.settings.hourCostCents),
  );
  const [coef, setCoef] = useState(view.settings.coef);
  const [alert, setAlert] = useState(
    view.settings.alertBp === null ? "" : String(view.settings.alertBp / 100).replace(".", ","),
  );
  const [autoDraft, setAutoDraftOn] = useState(view.allowed && view.autoDraft);

  // Mes conditions
  const [vatBp, setVatBp] = useState<number | null>(view.presentation.defaultVatBp);
  const [validityDays, setValidityDays] = useState(view.presentation.validityDays);
  const [deposit, setDeposit] = useState(String(view.schedule.deposit));
  const [start, setStart] = useState(String(view.schedule.start));
  const [days, setDays] = useState(view.reminders.days);
  const [lastDays, setLastDays] = useState(view.reminders.days || 3);
  const [beforeEnd, setBeforeEnd] = useState(view.reminders.beforeEnd);
  const [message, setMessage] = useState(view.reminders.message);
  const [retention, setRetention] = useState<QuoteRetention>(view.retention);
  const [installments, setInstallments] = useState(view.installments?.enabled === true);

  // Mon document
  const [template, setTemplate] = useState<DocumentTemplate>(view.document.style.template);
  const [color, setColor] = useState<DocumentColor>(view.document.style.color);
  const [note, setNote] = useState(view.presentation.note);

  function toggle(block: BlockKey) {
    setOpen((current) => (current === block ? null : block));
    if (window.matchMedia("(max-width: 1023px)").matches) window.scrollTo({ top: 0 });
  }

  // ----- Enregistrements -----
  const badEuros = (value: string) => value.trim() !== "" && parseEuros(value.trim()) === null;
  const badCoef = (value: string) => value.trim() !== "" && parseCoefficient(value.trim()) === null;
  const badRate = (value: string) => value.trim() !== "" && parseRatePercent(value.trim()) === null;
  const prices = { hourPrice, hourCost, coef, alert };
  const priceInvalid = badEuros(hourPrice) || badEuros(hourCost) || badCoef(coef) || badRate(alert);
  function pricing(next: typeof prices) {
    if (
      badEuros(next.hourPrice) ||
      badEuros(next.hourCost) ||
      badCoef(next.coef) ||
      badRate(next.alert)
    ) {
      hold("prix");
      return;
    }
    save("prix", () => savePricing(next), TYPING_DELAY);
  }

  function presentation(next: { vat: number | null; validity: number; note: string }, delay = 0) {
    save(
      "presentation",
      () =>
        saveQuotePresentation({
          defaultVatBp: next.vat === null ? "" : String(next.vat),
          validityDays: String(next.validity),
          note: next.note,
        }),
      delay,
    );
  }

  const d = percentOf(deposit);
  const s = percentOf(start);
  const scheduleProblem = paymentScheduleError(d, s);
  function schedule(nextDeposit: string, nextStart: string, delay = 0) {
    setDeposit(nextDeposit);
    setStart(nextStart);
    if (paymentScheduleError(percentOf(nextDeposit), percentOf(nextStart))) {
      hold("echeancier");
      return;
    }
    save(
      "echeancier",
      () => saveSchedule({ depositPercent: nextDeposit || "0", startPercent: nextStart || "0" }),
      delay,
    );
  }

  function reminders(next: { days: number; beforeEnd: boolean; message: string }, delay = 0) {
    setDays(next.days);
    setBeforeEnd(next.beforeEnd);
    setMessage(next.message);
    save("relances", () => saveReminders(next), delay);
  }

  function retentionDefault(next: QuoteRetention) {
    setRetention(next);
    save("retenue", () => saveRetentionDefault(next));
  }

  function installmentsChange(on: boolean) {
    setInstallments(on);
    save("fois", () => saveInstallments(on));
  }

  function documentStyle(next: { template: DocumentTemplate; color: DocumentColor }) {
    setTemplate(next.template);
    setColor(next.color);
    save("document", () => saveDocumentStyle(next));
  }

  // ----- Exemple : le vrai devis, avec les réglages en cours -----
  const sampleDeposit = scheduleProblem ? view.schedule.deposit : d;
  const sampleStart = scheduleProblem ? view.schedule.start : s;
  const today = useMemo(() => parisToday(), []);
  const sample = useMemo(
    () =>
      sampleQuoteData({
        issuer: view.sampleIssuer,
        vatBp: view.presentation.vatExempt ? null : vatBp,
        validityDays,
        note,
        depositPercent: sampleDeposit,
        startPercent: sampleStart,
        style: { template, color },
        retention,
        today,
      }),
    [
      view.sampleIssuer,
      view.presentation.vatExempt,
      vatBp,
      validityDays,
      note,
      sampleDeposit,
      sampleStart,
      template,
      color,
      retention,
      today,
    ],
  );
  const sampleTotal = sample.schedule.reduce((sum, tranche) => sum + tranche.amountCents, 0);
  const trancheOf = (trigger: Trigger) =>
    sample.schedule.find((tranche) => tranche.trigger === trigger);
  const logo = usePreviewLogo(view.document.logoUrl);
  const logoUrl = logo?.url ?? null;
  const pages = useQuotePreview(sample, logo);
  const [downloading, setDownloading] = useState(false);
  async function download() {
    setDownloading(true);
    try {
      await downloadSamplePdf(sample, view.document.logoUrl);
    } finally {
      setDownloading(false);
    }
  }

  // ----- Résumés -----
  const hourCents = parseEuros(hourPrice.trim());
  const prixSummary = [
    hourCents === null ? t.summary.hourMissing : t.summary.hour(money(hourCents)),
    t.summary.coef(coef.trim() || "1,00"),
    ...(view.allowed ? [t.summary.auto(autoDraft)] : []),
  ].join(" · ");
  const vatChoice = t.conditions.vatChoices.find((choice) => choice.bp === vatBp);
  const conditionsSummary = [
    view.presentation.vatExempt
      ? t.summary.vatExempt
      : vatBp === null
        ? t.summary.vatNone
        : t.summary.vat(vatChoice?.rate ?? `${vatBp / 100} %`),
    t.summary.validity(fr.pro.quote.send.validityLabel(validityDays)),
    sample.schedule.map((tranche) => tranche.percent).join("\u00a0/\u00a0"),
    t.summary.reminder(days),
    ...(retention
      ? [t.summary.retention(retention.mode === "retenue" ? retention.percent : null)]
      : []),
  ].join(" · ");
  const documentSummary = [
    nameOfTemplate(template),
    nameOfColor(color),
    t.summary.logo(Boolean(view.document.logoUrl)),
  ].join(" · ");

  const presetIndex =
    scheduleProblem === null
      ? t.conditions.presets.findIndex((preset) => preset.deposit === d && preset.start === s)
      : -1;
  const reminderChoices = [2, 3, 7].includes(lastDays)
    ? [2, 3, 7]
    : [2, 3, 7, lastDays].sort((a, b) => a - b);

  const ids = {
    hourPrice: `${uid}-heure`,
    coef: `${uid}-coef`,
    hourCost: `${uid}-cout`,
    alert: `${uid}-alerte`,
    auto: `${uid}-auto`,
    deposit: `${uid}-acompte`,
    start: `${uid}-demarrage`,
    reminder: `${uid}-relance`,
    beforeEnd: `${uid}-avant-fin`,
    message: `${uid}-mot`,
    installments: `${uid}-fois`,
    installmentsToggle: `${uid}-fois-choix`,
  };
  const modalTitle = t.preview.modalTitle(nameOfTemplate(template), nameOfColor(color));

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <header
        className={`flex flex-wrap items-end justify-between gap-x-6 gap-y-2 ${
          open ? "max-lg:hidden" : ""
        }`}
      >
        <div className="flex flex-col gap-1">
          <Link
            href={"/pro/devis" as AnyRoute}
            className="inline-flex items-center gap-1 self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            <ChevronLeft aria-hidden="true" className="size-4" />
            {t.back}
          </Link>
          <h1 className="text-[1.75rem] leading-[1.05] sm:text-[2.25rem]">{t.title}</h1>
          <p className="text-[0.9375rem] text-muted-foreground">{t.lead}</p>
        </div>
        <StatusLine status={status} className="max-lg:hidden" />
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_17.5rem] xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="flex min-w-0 flex-col gap-4">
          {/* ---------------- Mes prix ---------------- */}
          <Block
            id="prix"
            title={t.blocks.prix}
            summary={prixSummary}
            open={open === "prix"}
            hidden={open !== null && open !== "prix"}
            onToggle={() => toggle("prix")}
            status={status}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <UnitInput
                id={ids.hourPrice}
                label={t.prices.hourPrice}
                hint={t.prices.hourPriceHint}
                value={hourPrice}
                unit={t.prices.perHour}
                placeholder="55"
                invalid={badEuros(hourPrice)}
                onChange={(value) => {
                  setHourPrice(value);
                  pricing({ ...prices, hourPrice: value });
                }}
              />
              <UnitInput
                id={ids.coef}
                label={t.prices.coef}
                hint={t.prices.coefHint}
                value={coef}
                unit="×"
                placeholder="1,30"
                invalid={badCoef(coef)}
                onChange={(value) => {
                  setCoef(value);
                  pricing({ ...prices, coef: value });
                }}
              />
            </div>
            {(priceInvalid || errors.prix) && <ErrorText>{errors.prix ?? lib.invalid}</ErrorText>}

            {/* Logiciel seul (F-515) : aucune demande à accepter, rien à régler. */}
            {!software && (
              <Section title={t.autoTitle} id={ids.auto}>
                <div className="flex items-start justify-between gap-4">
                  <p className="text-[0.8125rem] text-muted-foreground">
                    {view.allowed ? t.autoText : t.autoLocked}{" "}
                    {!view.allowed && (
                      <Link
                        href={settingsHref("formule")}
                        className="font-semibold text-primary-strong hover:underline"
                      >
                        {t.plans}
                      </Link>
                    )}
                  </p>
                  <Switch
                    checked={autoDraft}
                    disabled={!view.allowed}
                    labelledBy={ids.auto}
                    onChange={(on) => {
                      setAutoDraftOn(on);
                      save("brouillon", () => setAutoDraft(on));
                    }}
                  />
                </div>
                {errors.brouillon && <ErrorText>{errors.brouillon}</ErrorText>}
              </Section>
            )}

            <Section title={t.linesTitle}>
              <StandardLines
                initial={view.standard}
                save={save}
                hold={hold}
                error={errors.lignes}
              />
            </Section>

            <MoreOptions label={t.prices.more}>
              <div className="grid gap-4 sm:grid-cols-2">
                <UnitInput
                  id={ids.hourCost}
                  label={t.prices.hourCost}
                  hint={t.prices.hourCostHint}
                  value={hourCost}
                  unit={t.prices.perHour}
                  invalid={badEuros(hourCost)}
                  onChange={(value) => {
                    setHourCost(value);
                    pricing({ ...prices, hourCost: value });
                  }}
                />
                <UnitInput
                  id={ids.alert}
                  label={t.prices.alert}
                  hint={t.prices.alertHint}
                  value={alert}
                  unit="%"
                  invalid={badRate(alert)}
                  onChange={(value) => {
                    setAlert(value);
                    pricing({ ...prices, alert: value });
                  }}
                />
              </div>
            </MoreOptions>
          </Block>

          {/* ---------------- Mes conditions ---------------- */}
          <Block
            id="conditions"
            title={t.blocks.conditions}
            summary={conditionsSummary}
            open={open === "conditions"}
            hidden={open !== null && open !== "conditions"}
            onToggle={() => toggle("conditions")}
            status={status}
          >
            <Section title={t.conditions.vatTitle}>
              {view.presentation.vatExempt ? (
                <div className="flex flex-col gap-1 rounded-input bg-background p-4 text-sm">
                  <p className="font-semibold">{t.presentation.vatExempt}</p>
                  <p className="text-muted-foreground">{t.presentation.vatExemptText}</p>
                  <Link
                    href={"/pro/entreprise#tva" as AnyRoute}
                    className="self-start font-semibold text-primary-strong hover:underline"
                  >
                    {t.presentation.vatExemptLink}
                  </Link>
                </div>
              ) : (
                <>
                  <Segments
                    label={t.conditions.vatTitle}
                    cards
                    className="grid-cols-2 sm:grid-cols-4"
                    value={vatBp}
                    options={t.conditions.vatChoices.map((choice) => ({
                      value: choice.bp,
                      title: choice.rate,
                      hint: choice.hint,
                      label: `${choice.rate}, ${choice.hint}`,
                    }))}
                    onChange={(value) => {
                      setVatBp(value);
                      presentation({ vat: value, validity: validityDays, note });
                    }}
                  />
                  <p className="text-[0.8125rem] text-muted-foreground">{t.conditions.vatHint}</p>
                  {/* Régime et numéro de TVA : dans « Mon entreprise » (F-332, ADR 0515). */}
                  <Link
                    href={"/pro/entreprise#tva" as AnyRoute}
                    className="self-start text-[0.8125rem] font-semibold text-primary-strong hover:underline"
                  >
                    {fr.pro.company.vat.rowTitle}
                  </Link>
                </>
              )}
            </Section>

            <Section title={t.conditions.validityTitle} aside={t.conditions.validityAside}>
              <Segments
                label={t.conditions.validityTitle}
                value={validityDays}
                options={QUOTE_VALIDITY_CHOICES.map((choice) => ({
                  value: choice,
                  label: fr.pro.quote.send.validityLabel(choice),
                  title: (
                    <>
                      <span className="sm:hidden">{t.conditions.validityShort(choice)}</span>
                      <span className="max-sm:hidden">
                        {fr.pro.quote.send.validityLabel(choice)}
                      </span>
                    </>
                  ),
                }))}
                onChange={(value) => {
                  setValidityDays(value);
                  presentation({ vat: vatBp, validity: value, note });
                }}
              />
              {errors.presentation && <ErrorText>{errors.presentation}</ErrorText>}
            </Section>

            <Section
              title={t.conditions.scheduleTitle}
              aside={
                <span className="max-sm:hidden">
                  {t.conditions.scheduleAside(money(sampleTotal))}
                </span>
              }
            >
              <div
                role="radiogroup"
                aria-label={t.conditions.presetsLabel}
                className="flex flex-wrap items-center gap-2"
              >
                {t.conditions.presets.map((preset, index) => {
                  const on = index === presetIndex;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => schedule(String(preset.deposit), String(preset.start))}
                      className={`min-h-10 rounded-pill border px-3.5 text-sm font-semibold transition-colors ${
                        on
                          ? "border-ink bg-ink text-surface"
                          : "border-border-strong bg-surface hover:bg-background"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  role="radio"
                  aria-checked={presetIndex === -1}
                  onClick={() => document.getElementById(ids.deposit)?.focus()}
                  className={`min-h-10 rounded-pill px-2.5 text-sm font-semibold text-primary-strong ${
                    presetIndex === -1 ? "bg-primary-soft px-3.5" : "hover:underline"
                  }`}
                >
                  {t.conditions.custom}
                </button>
              </div>
              <ScheduleBar tranches={sample.schedule} height="h-2" />
              <div className="flex flex-col">
                {(["signature", "demarrage", "reception"] as const).map((trigger) => {
                  const row = t.conditions.rows[trigger];
                  const inputId = trigger === "signature" ? ids.deposit : ids.start;
                  const value = trigger === "signature" ? deposit : start;
                  const invalid =
                    trigger === "signature"
                      ? scheduleProblem === "acompte"
                      : scheduleProblem === "demarrage" || scheduleProblem === "solde";
                  return (
                    <div key={trigger} className="flex items-center gap-3 py-2">
                      <TrancheDot trigger={trigger} />
                      <span className="flex min-w-0 flex-1 flex-col">
                        {trigger === "reception" ? (
                          <span className="text-[0.9375rem] font-semibold">{row.title}</span>
                        ) : (
                          <label htmlFor={inputId} className="text-[0.9375rem] font-semibold">
                            {row.title}
                          </label>
                        )}
                        <span className="text-[0.8125rem] text-muted-foreground max-sm:hidden">
                          {row.hint}
                        </span>
                      </span>
                      <span className="text-[0.9375rem] tabular-nums max-sm:hidden">
                        {money(trancheOf(trigger)?.amountCents ?? 0)}
                      </span>
                      {trigger === "reception" ? (
                        <span className="flex h-11 w-[4.75rem] shrink-0 items-center justify-end rounded-input bg-background px-2.5 text-base font-bold text-label tabular-nums">
                          {trancheOf(trigger)?.percent ?? 0} %
                        </span>
                      ) : (
                        <span className="relative shrink-0">
                          <input
                            id={inputId}
                            inputMode="numeric"
                            maxLength={2}
                            value={value}
                            aria-invalid={invalid ? true : undefined}
                            onChange={(event) => {
                              const next = event.currentTarget.value.replace(/\D/g, "");
                              if (trigger === "signature") schedule(next, start, TYPING_DELAY);
                              else schedule(deposit, next, TYPING_DELAY);
                            }}
                            className="h-11 w-[4.75rem] rounded-input border border-border-strong bg-surface pr-7 pl-2 text-right text-base font-bold tabular-nums outline-none focus-visible:border-primary focus-visible:ring-4 focus-visible:ring-primary/20 aria-invalid:border-danger"
                          />
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-muted-foreground"
                          >
                            %
                          </span>
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
              {scheduleProblem && <ErrorText>{fr.pro.payments.total}</ErrorText>}
              {errors.echeancier && <ErrorText>{errors.echeancier}</ErrorText>}
            </Section>

            {view.installments && (
              <Section
                title={t.conditions.installments.title}
                id={ids.installments}
                aside={
                  <span className="max-sm:hidden">
                    {t.conditions.installments.example(money(INSTALLMENTS_EXAMPLE_CENTS))}
                  </span>
                }
              >
                <div className="flex items-start gap-3">
                  <Switch
                    checked={installments}
                    onChange={installmentsChange}
                    disabled={view.installments.step !== "pret"}
                    labelledBy={ids.installmentsToggle}
                  />
                  <span className="flex min-w-0 flex-col gap-1">
                    <span id={ids.installmentsToggle} className="text-[0.9375rem] font-semibold">
                      {t.conditions.installments.toggle}
                    </span>
                    <span className="text-[0.8125rem] leading-relaxed text-pretty text-muted-foreground">
                      {t.conditions.installments.hint}
                    </span>
                    {view.installments.step !== "pret" && (
                      <span className="text-[0.8125rem] font-semibold text-label">
                        {t.conditions.installments.steps[view.installments.step]}
                      </span>
                    )}
                  </span>
                </div>
                <div className="flex flex-col gap-2 rounded-[0.875rem] bg-background p-3.5">
                  <span className="text-[0.8125rem] font-semibold text-label">
                    {t.conditions.installments.fees}
                    <span className="sm:hidden">
                      {" · "}
                      {t.conditions.installments.example(money(INSTALLMENTS_EXAMPLE_CENTS))}
                    </span>
                  </span>
                  <dl className="grid grid-cols-3 gap-2">
                    {INSTALLMENT_COUNTS.map((count) => (
                      <div key={count} className="flex flex-col">
                        <dt className="text-[0.8125rem] text-muted-foreground">
                          {t.conditions.installments.times(count)}
                        </dt>
                        <dd className="text-[0.9375rem] font-bold tabular-nums">
                          {money(installmentFeeCents(INSTALLMENTS_EXAMPLE_CENTS, count))}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
                {errors.fois && <ErrorText>{errors.fois}</ErrorText>}
              </Section>
            )}

            <Section title={t.conditions.remindersTitle} aside={t.conditions.remindersAside}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <Switch
                  checked={days > 0}
                  labelledBy={ids.reminder}
                  onChange={(on) => reminders({ days: on ? lastDays : 0, beforeEnd, message })}
                />
                <span id={ids.reminder} className="text-[0.9375rem]">
                  {t.conditions.reminderAfter}
                </span>
                <Segments
                  label={t.conditions.reminderAfter}
                  className="auto-cols-fr grid-flow-col"
                  disabled={days === 0}
                  value={days === 0 ? lastDays : days}
                  options={reminderChoices.map((choice) => ({
                    value: choice,
                    title: t.conditions.reminderDays(choice),
                    label: t.conditions.reminderDaysLabel(choice),
                  }))}
                  onChange={(value) => {
                    setLastDays(value);
                    reminders({ days: value, beforeEnd, message });
                  }}
                />
              </div>
              <div className="flex items-center gap-3">
                <Switch
                  checked={beforeEnd}
                  labelledBy={ids.beforeEnd}
                  onChange={(on) => reminders({ days, beforeEnd: on, message })}
                />
                <span id={ids.beforeEnd} className="text-[0.9375rem]">
                  {t.conditions.beforeEnd}
                </span>
              </div>
              {errors.relances && <ErrorText>{errors.relances}</ErrorText>}
            </Section>

            <MoreOptions label={t.conditions.more}>
              <div className="flex flex-col gap-1.5">
                <label htmlFor={ids.message} className="text-[0.9375rem] font-bold">
                  {t.conditions.message}
                </label>
                <textarea
                  id={ids.message}
                  rows={3}
                  maxLength={500}
                  value={message}
                  aria-describedby={`${ids.message}-aide`}
                  onChange={(event) =>
                    reminders({ days, beforeEnd, message: event.currentTarget.value }, TYPING_DELAY)
                  }
                  className={`${inputClasses} py-3`}
                />
                <span id={`${ids.message}-aide`} className="text-[0.8125rem] text-muted-foreground">
                  {t.conditions.messageHint}
                </span>
              </div>
              <div className="flex flex-col gap-2.5 border-t border-border pt-4">
                <span className="flex flex-col gap-0.5">
                  <b className="text-[0.9375rem] font-bold">{t.conditions.retentionTitle}</b>
                  <span className="text-[0.8125rem] text-muted-foreground">
                    {t.conditions.retentionHint}
                  </span>
                </span>
                <Segments
                  label={t.conditions.retentionChoiceLabel}
                  className="grid-cols-3"
                  value={retention?.mode ?? null}
                  options={(["none", "retenue", "caution"] as const).map((choice) => ({
                    value: choice === "none" ? null : choice,
                    title: t.conditions.retentionChoices[choice],
                    label: t.conditions.retentionChoices[choice],
                  }))}
                  onChange={(mode) =>
                    retentionDefault(
                      mode === "retenue"
                        ? {
                            mode,
                            percent:
                              retention?.mode === "retenue"
                                ? retention.percent
                                : RETENTION_DEFAULT_PERCENT,
                          }
                        : mode === "caution"
                          ? { mode }
                          : null,
                    )
                  }
                />
                {retention?.mode === "retenue" && (
                  <>
                    <Segments
                      label={t.conditions.retentionPercent}
                      className="grid-cols-5"
                      value={retention.percent}
                      options={Array.from(
                        { length: RETENTION_MAX_PERCENT - RETENTION_MIN_PERCENT + 1 },
                        (_, i) => RETENTION_MIN_PERCENT + i,
                      ).map((percent) => ({
                        value: percent,
                        title: t.conditions.retentionPercentLabel(percent),
                        label: t.conditions.retentionPercentLabel(percent),
                      }))}
                      onChange={(percent) => retentionDefault({ mode: "retenue", percent })}
                    />
                    <span className="text-[0.8125rem] text-muted-foreground">
                      {t.conditions.retentionPercentMax}
                    </span>
                  </>
                )}
                {retention?.mode === "caution" && (
                  <span className="text-[0.8125rem] text-muted-foreground">
                    {t.conditions.retentionCaution}
                  </span>
                )}
                {errors.retenue && <ErrorText>{errors.retenue}</ErrorText>}
              </div>
            </MoreOptions>
          </Block>

          {/* ---------------- Mon document ---------------- */}
          <Block
            id="document"
            title={t.blocks.document}
            summary={documentSummary}
            open={open === "document"}
            hidden={open !== null && open !== "document"}
            onToggle={() => toggle("document")}
            status={status}
          >
            <Section title={t.document.templateTitle}>
              <div
                role="radiogroup"
                aria-label={t.document.templateTitle}
                className="grid grid-cols-3 gap-2.5 sm:gap-3"
              >
                {DOCUMENT_TEMPLATES.map((value) => {
                  const on = value === template;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={nameOfTemplate(value)}
                      onClick={() => documentStyle({ template: value, color })}
                      className={`flex flex-col items-center gap-2 rounded-[0.875rem] p-2.5 text-center transition-colors sm:p-3 ${
                        on
                          ? "border-2 border-ink bg-surface"
                          : "border border-border bg-background/60 hover:border-border-strong"
                      }`}
                    >
                      <span className="w-full max-w-[7.5rem]">
                        <TemplateThumb sample={sample} template={value} logo={logo} />
                      </span>
                      <span className="text-[0.875rem] font-bold">{nameOfTemplate(value)}</span>
                      <span className="text-[0.75rem] leading-snug text-muted-foreground max-sm:hidden">
                        {t.document.templates[value].hint}
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[0.8125rem] text-muted-foreground">{t.document.templateHint}</p>
            </Section>

            <Section title={t.document.colorTitle} aside={t.document.colorAside}>
              <div
                role="radiogroup"
                aria-label={t.document.colorTitle}
                className="flex flex-wrap gap-x-2 gap-y-3"
              >
                {DOCUMENT_COLOR_KEYS.map((value) => {
                  const on = value === color;
                  return (
                    <button
                      key={value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => documentStyle({ template, color: value })}
                      className="flex w-[4.25rem] flex-col items-center gap-1.5 text-center"
                    >
                      <span
                        aria-hidden="true"
                        className={`flex size-9 items-center justify-center rounded-full ring-offset-2 ring-offset-surface ${
                          on ? "ring-2 ring-ink" : ""
                        }`}
                        style={{ background: DOCUMENT_COLORS[value].hex }}
                      >
                        {on && <Check className="size-4 text-white" />}
                      </span>
                      <span className="text-[0.75rem] leading-tight">{nameOfColor(value)}</span>
                    </button>
                  );
                })}
              </div>
              {errors.document && <ErrorText>{errors.document}</ErrorText>}
            </Section>

            <Section title={t.document.logoTitle}>
              <div className="flex items-center gap-3">
                <span className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-[0.75rem] border border-border bg-surface">
                  {view.document.logoUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- URL signée, pas d'optimisation d'images (règle 13)
                    <img
                      src={view.document.logoUrl}
                      alt=""
                      className="size-full object-contain p-1"
                    />
                  ) : (
                    <FileText aria-hidden="true" className="size-5 text-muted-foreground" />
                  )}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[0.9375rem] font-semibold">
                    {view.document.logoUrl ? t.document.logoName : t.document.logoNone}
                  </span>
                  <span className="text-[0.8125rem] text-muted-foreground">
                    {t.document.logoHint}
                  </span>
                </span>
                <Link
                  href={settingsHref("logo")}
                  className="inline-flex min-h-9 shrink-0 items-center rounded-pill border border-border-strong px-3.5 text-sm font-semibold hover:bg-background"
                >
                  {view.document.logoUrl ? t.document.logoChange : t.document.logoAdd}
                </Link>
              </div>
            </Section>

            <Section
              title={t.document.noteTitle}
              aside={t.document.noteAside(note.length, QUOTE_NOTE_MAX_LENGTH)}
            >
              <textarea
                rows={3}
                maxLength={QUOTE_NOTE_MAX_LENGTH}
                value={note}
                aria-label={t.document.noteTitle}
                placeholder={t.document.noteHint}
                onChange={(event) => {
                  const next = event.currentTarget.value;
                  setNote(next);
                  presentation({ vat: vatBp, validity: validityDays, note: next }, TYPING_DELAY);
                }}
                className={`${inputClasses} py-3`}
              />
              {errors.presentation && <ErrorText>{errors.presentation}</ErrorText>}
            </Section>
          </Block>

          {/* Téléphone : l'aperçu d'un geste. */}
          {open === null ? (
            <div className="flex items-center gap-4 rounded-[1.25rem] bg-background p-4 lg:hidden">
              <span className="w-20 shrink-0">
                <PreviewSheet pages={pages} logoUrl={logoUrl} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="text-[1rem] font-bold">{t.preview.mobileTitle}</span>
                <span className="text-[0.8125rem] text-muted-foreground">
                  {t.preview.mobileLead}
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewOpen(true)}
                  className="mt-1.5 inline-flex min-h-11 items-center justify-center gap-2 rounded-pill bg-ink px-4 text-sm font-semibold text-surface"
                >
                  <Eye aria-hidden="true" className="size-4" />
                  {t.preview.open}
                </button>
              </span>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              // Au-dessus de la barre du bas (F-454).
              className="fixed inset-x-4 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-20 inline-flex min-h-13 items-center justify-center gap-2 rounded-pill bg-ink text-[0.9375rem] font-semibold text-surface shadow-lg lg:hidden"
            >
              <Eye aria-hidden="true" className="size-4.5" />
              {t.preview.open}
            </button>
          )}

          <p className={`text-[0.8125rem] text-muted-foreground ${open ? "max-lg:pb-24" : ""}`}>
            {t.footer}
          </p>
        </div>

        {/* Ordinateur : l'aperçu toujours à côté. */}
        <aside
          aria-label={t.preview.title}
          className="sticky top-6 hidden flex-col gap-3 rounded-[1.25rem] bg-background p-4 lg:flex"
        >
          <div className="flex items-center gap-2">
            <Eye aria-hidden="true" className="size-4 text-muted-foreground" />
            <h2 className="flex-1 text-[0.75rem] font-bold tracking-[0.08em] text-muted-foreground uppercase">
              {t.preview.title}
            </h2>
            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-pill bg-surface px-3 text-[0.8125rem] font-semibold shadow-sm hover:bg-surface/80"
            >
              <ZoomIn aria-hidden="true" className="size-3.5" />
              {t.preview.enlarge}
            </button>
            <button
              type="button"
              onClick={() => void download()}
              disabled={downloading}
              aria-label={t.preview.download}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-pill bg-surface px-3 text-[0.8125rem] font-semibold shadow-sm hover:bg-surface/80 disabled:opacity-60"
            >
              <Download aria-hidden="true" className="size-3.5" />
              {t.preview.pdf}
            </button>
          </div>
          <PreviewSheet pages={pages} logoUrl={logoUrl} />
          <p className="text-center text-[0.75rem] text-muted-foreground">
            {t.preview.caption(pages?.length ?? 1)}
          </p>
        </aside>
      </div>

      <PreviewDialog
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        label={modalTitle}
        title={
          <>
            <span className="sm:hidden">{t.preview.mobileTitle}</span>
            <span className="max-sm:hidden">{modalTitle}</span>
          </>
        }
        pages={pages}
        logoUrl={logoUrl}
        onDownload={() => void download()}
        footer={
          <>
            <p className="text-[0.8125rem] text-white/75">{t.preview.pinch(pages?.length ?? 1)}</p>
            <div role="radiogroup" aria-label={t.preview.templatesLabel} className="flex gap-2">
              {DOCUMENT_TEMPLATES.map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={value === template}
                  onClick={() => documentStyle({ template: value, color })}
                  className={`min-h-10 rounded-pill px-4 text-sm font-semibold ${
                    value === template ? "bg-white text-foreground" : "bg-white/15 text-white"
                  }`}
                >
                  {nameOfTemplate(value)}
                </button>
              ))}
            </div>
          </>
        }
      />
    </div>
  );
}
