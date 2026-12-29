"use client";

import {
  type CatalogueWork,
  DEFAULT_UNIT,
  type LibraryQuoteLine,
  type LineOrigin,
  type LineSuggestion,
  QUOTE_LINE_TYPES,
  QUOTE_SECTION_MAX_LENGTH,
  QUOTE_UNITS,
  QUOTE_UNIT_LABEL_MAX_LENGTH,
  type QuickLine,
  type QuoteLineType,
  type QuoteUnit,
  catalogueQuoteLine,
  formatEurosInput,
  formatQuantity,
  guessLineType,
  isQuantityFormula,
  lineOriginSays,
  lineTotalHtCents,
  lineTtcCents,
  parseEuros,
  parseQuantity,
  parseQuickLine,
  suggestQuoteLines,
} from "@menao/core";
import { type QuoteLineInput, messages, quoteLineFormSchema } from "@menao/validation";
import {
  BookOpen,
  Check,
  ChevronDown,
  Copy,
  CornerDownLeft,
  EyeOff,
  FileText,
  LibraryBig,
  type LucideIcon,
  Minus,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import {
  type ComponentProps,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  type RefObject,
  useEffect,
  useId,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Button, FieldError, Hint, Select, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { QuoteWork } from "@/lib/artisan/quote-articles-query";
import {
  LineOriginNote,
  type PastLines,
  Segmented,
  knownUnit,
  money,
  quantityText,
  unitText,
  vatLabel,
} from "./quote-ui";
import type { QuoteShelf } from "./use-menao-catalogue";

const t = fr.pro.quote;
const te = t.elite;

/** Coût privé d'une ligne : ce que l'artisan la paie, jamais montré au client. */
export type PrivateCost = { unitCostCents: number | null; workId: string | null };

/** Suite donnée à une ligne validée : fermer, en taper une autre, ou en faire une copie. */
export type AfterLine = "close" | "next" | "duplicate";

export type LineFormHandle = {
  /**
   * Passe à autre chose en gardant ce qui est tapé : la ligne entre au devis. Faux : il reste une
   * erreur, montrée sous son champ.
   */
  commit: () => boolean;
};

type Form = {
  type: QuoteLineType;
  typeChosen: boolean;
  designation: string;
  description: string;
  quantity: string;
  unit: QuoteUnit;
  unitChosen: boolean;
  price: string;
  vat: number;
  section: string;
  isOption: boolean;
  unitLabel: string;
  freeUnit: boolean;
  cost: string;
  workId: string | null;
};

/** Dernier choix de la liste des unités : une unité à soi (« le lot »). */
const OTHER_UNIT = "autre";

/**
 * Morceaux d'une ligne dite (« Peinture mate 32 m² à 28 € »), chacun dans son champ. Une quantité
 * qui ne se lit pas reste à donner ; le type et l'unité choisis à la main ne bougent pas, sauf si le
 * texte dit une autre unité.
 */
const quickFields = (line: QuickLine, form: Form): Partial<Form> => ({
  designation: line.designation,
  quantity: line.quantityMilli === null ? "" : formatQuantity(line.quantityMilli),
  ...(form.typeChosen ? {} : { type: line.type }),
  ...(line.unitSaid
    ? { unit: line.unit, unitChosen: true, freeUnit: false }
    : form.unitChosen || form.typeChosen
      ? {}
      : { unit: line.unit }),
  ...(line.unitPriceHtCents === null ? {} : { price: formatEurosInput(line.unitPriceHtCents) }),
});

type FieldName = "designation" | "quantity" | "unitPrice" | "cost";

/**
 * Formulaire d'une ligne (F-377), le même pour un devis, un avenant et une facture libre. La ligne
 * se tape comme on la dit : la désignation propose les articles déjà chiffrés, la quantité accepte
 * un calcul ; le reste (type, TVA, partie, option, coût) se remplit tout seul et se replie. Tout se
 * fait au clavier : Entrée passe au champ suivant, puis à la ligne suivante.
 */
export function QuoteLineForm({
  initial,
  initialCost = null,
  origin = null,
  section = "",
  isOption = false,
  rates,
  defaultVat,
  sections = [],
  works = [],
  past = [],
  menao = null,
  showCost = false,
  startAtCost = false,
  kind = "quote",
  title,
  header,
  canDuplicate = false,
  handleRef,
  onSubmit,
  onAddMany,
  onDelete,
  onCancel,
}: {
  /** Ligne à modifier ; null : nouvelle ligne. */
  initial: QuoteLineInput | null;
  initialCost?: PrivateCost | null;
  /** Ligne préparée par MENAO, pas encore relue : d'où viennent son prix et sa quantité. */
  origin?: LineOrigin | null;
  /** Nouvelle ligne : partie choisie d'avance. */
  section?: string;
  /** Nouvelle ligne : option choisie d'avance. */
  isOption?: boolean;
  rates: readonly number[];
  defaultVat: number;
  /** Parties déjà au devis. */
  sections?: readonly string[];
  works?: readonly QuoteWork[];
  past?: PastLines;
  /** Bibliothèque MENAO (F-378), proposée après ses propres articles. */
  menao?: QuoteShelf | null;
  /** Coût privé de la ligne (« Vous seul ») : proposé à qui voit la marge. */
  showCost?: boolean;
  /** « Ajouter leur coût » : le formulaire s'ouvre sur ce champ. */
  startAtCost?: boolean;
  /**
   * Avenant (F-295) : ni partie, ni option, ni unité libre, ni coût. Facture libre : ni type ni
   * description non plus, la facture n'en garde pas ; la TVA reste visible.
   */
  kind?: "quote" | "amendment" | "invoice";
  title: string;
  /** Au-dessus des champs : le choix « En plus / En moins » d'un avenant. */
  header?: ReactNode;
  canDuplicate?: boolean;
  handleRef?: Ref<LineFormHandle>;
  /** `next` : « Ligne suivante », le formulaire reste ouvert sur une ligne vide. */
  onSubmit: (line: QuoteLineInput, cost: PrivateCost, after: AfterLine) => void;
  /** Ouvrage détaillé : ses fournitures et sa main d'œuvre ajoutées d'un coup. */
  onAddMany?: (lines: readonly LibraryQuoteLine[]) => void;
  onDelete?: () => void;
  onCancel: () => void;
}) {
  const id = useId();
  const amendment = kind === "amendment";
  const invoice = kind === "invoice";
  const formRef = useRef<HTMLFormElement>(null);
  const designationRef = useRef<HTMLTextAreaElement>(null);
  const quantityRef = useRef<HTMLInputElement>(null);
  const priceRef = useRef<HTMLInputElement>(null);
  const costRef = useRef<HTMLInputElement>(null);
  const blank = (keptSection: string): Form => ({
    type: "materiel",
    typeChosen: false,
    designation: "",
    description: "",
    quantity: "1",
    unit: DEFAULT_UNIT.materiel,
    unitChosen: false,
    price: "",
    vat: defaultVat,
    section: keptSection,
    isOption,
    unitLabel: "",
    freeUnit: false,
    cost: "",
    workId: null,
  });
  const [form, setForm] = useState<Form>(() =>
    initial
      ? {
          type: initial.type,
          typeChosen: true,
          designation: initial.designation,
          description: initial.description,
          quantity: formatQuantity(initial.quantityMilli),
          unit: initial.unit,
          unitChosen: true,
          // Un prix à chiffrer s'ouvre vide : il reste juste à le taper.
          price: initial.unitPriceHtCents > 0 ? formatEurosInput(initial.unitPriceHtCents) : "",
          vat: rates.includes(initial.vatRateBp) ? initial.vatRateBp : defaultVat,
          section: initial.section ?? "",
          isOption: initial.isOption ?? false,
          unitLabel: initial.unitLabel ?? "",
          freeUnit: Boolean(initial.unitLabel),
          cost:
            initialCost?.unitCostCents != null ? formatEurosInput(initialCost.unitCostCents) : "",
          workId: initialCost?.workId ?? null,
        }
      : blank(section),
  );
  /** Ligne telle qu'elle a été ouverte, pour savoir si quelque chose a bougé. */
  const [opened] = useState(() => JSON.stringify(form));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [suggesting, setSuggesting] = useState(false);
  /** Proposition choisie au clavier ; −1 : aucune. */
  const [active, setActive] = useState(-1);
  const [described, setDescribed] = useState(Boolean(initial?.description));
  const [open, setOpen] = useState(startAtCost);
  /** Lignes ajoutées d'affilée depuis l'ouverture. */
  const [added, setAdded] = useState(0);
  /** Champ à viser après le prochain rendu, tout sélectionné. */
  const [target, setTarget] = useState<{ name: FieldName; at: number } | null>(() => {
    if (startAtCost) return { name: "cost", at: 0 };
    if (initial === null) return { name: "designation", at: 0 };
    if (initial.unitPriceHtCents === 0) return { name: "unitPrice", at: 0 };
    // Au doigt, ouvrir une ligne ne fait pas sauter le clavier par-dessus : on touche son champ.
    return window.matchMedia("(pointer: coarse)").matches ? null : { name: "quantity", at: 0 };
  });

  useLayoutEffect(() => {
    // Tout le formulaire sous les yeux, boutons compris ; au doigt, en haut de l'écran : le clavier
    // prendra le bas.
    const touch = window.matchMedia("(pointer: coarse)").matches;
    formRef.current?.scrollIntoView({ block: touch ? "start" : "nearest" });
    if (!target) {
      formRef.current?.focus({ preventScroll: true });
      return;
    }
    const field = {
      designation: designationRef,
      quantity: quantityRef,
      unitPrice: priceRef,
      cost: costRef,
    }[target.name].current;
    field?.focus();
    if (target.name !== "designation") field?.select();
  }, [target]);
  const aim = (name: FieldName) => setTarget((current) => ({ name, at: (current?.at ?? 0) + 1 }));

  function change(patch: Partial<Form>) {
    // On corrige : le reproche s'efface, il reviendra à la validation s'il tient toujours.
    if (Object.keys(errors).length > 0) setErrors({});
    setForm((current) => ({ ...current, ...patch }));
  }

  const quantityMilli = parseQuantity(form.quantity);
  const unitPrice = parseEuros(form.price);
  const complete = quantityMilli !== null && unitPrice !== null;
  const shownUnit = unitText({ unit: form.unit, unitLabel: form.freeUnit ? form.unitLabel : "" });
  const priceLabel =
    form.type === "autre"
      ? t.price
      : form.type === "main_oeuvre" && form.unit === "h"
        ? t.hourlyRate
        : t.unitPrice;
  const suggestions =
    suggesting && initial === null
      ? suggestQuoteLines(form.designation, { works, past, menao: menao?.index ?? null })
      : [];

  function typeDesignation(text: string) {
    const designation = text.replace(/\s*\n\s*/g, " ");
    setSuggesting(true);
    setActive(-1);
    if (form.typeChosen) return change({ designation });
    // Type deviné d'après les mots (« Pose de… » : main d'œuvre) tant qu'il n'a pas été choisi ;
    // l'unité suit le type de la même façon.
    const type = guessLineType(designation) ?? "materiel";
    change({ designation, type, ...(form.unitChosen ? {} : { unit: DEFAULT_UNIT[type] }) });
  }

  /** Article repris : au taux du devis, pas à celui de l'ouvrage ou de l'ancien devis (F-265). */
  function fill(
    line: Pick<
      QuoteLineInput,
      "type" | "designation" | "description" | "unitPriceHtCents" | "unitLabel"
    > & { unit: string },
    cost: PrivateCost,
  ) {
    change({
      type: line.type,
      typeChosen: true,
      designation: line.designation,
      description: line.description,
      ...(knownUnit(line.unit) ? { unit: line.unit, unitChosen: true } : {}),
      unitLabel: amendment ? "" : (line.unitLabel ?? ""),
      freeUnit: !amendment && Boolean(line.unitLabel),
      price: line.unitPriceHtCents > 0 ? formatEurosInput(line.unitPriceHtCents) : "",
      vat: defaultVat,
      cost: cost.unitCostCents === null ? "" : formatEurosInput(cost.unitCostCents),
      workId: cost.workId,
    });
    setDescribed(!invoice && Boolean(line.description));
    setSuggesting(false);
    // Il ne reste que la quantité : elle est sélectionnée, prête à être remplacée.
    aim("quantity");
  }

  /** Ligne tapée comme on la dit : chaque morceau va dans son champ. */
  function takeQuick(line: QuickLine) {
    change(quickFields(line, form));
    setSuggesting(false);
    aim(line.unitPriceHtCents === null ? "unitPrice" : "quantity");
  }

  function pickWork(work: QuoteWork) {
    if (work.lines.length > 1 && onAddMany) {
      onAddMany(work.lines);
      restart(work.lines.length);
      return;
    }
    const line = work.lines[0];
    if (line) fill(line, { unitCostCents: line.unitCostCents, workId: line.workId });
  }

  /** Ouvrage MENAO à ses prix ; sans prix de l'heure réglé, il reste le prix à taper. */
  function pickMenao(work: CatalogueWork) {
    const priced = menao?.priced.get(work.code);
    const line = priced ? catalogueQuoteLine(priced) : null;
    fill(
      line ?? {
        type: "autre",
        designation: work.designation,
        description: work.description ?? "",
        unit: work.unit,
        unitPriceHtCents: 0,
      },
      { unitCostCents: line?.unitCostCents ?? null, workId: null },
    );
    if (!line) aim("unitPrice");
  }

  function pick(suggestion: (typeof suggestions)[number]) {
    if (suggestion.kind === "quick") takeQuick(suggestion.line);
    else if (suggestion.kind === "work") pickWork(suggestion.work);
    else if (suggestion.kind === "menao") pickMenao(suggestion.work);
    else fill(suggestion.line, { unitCostCents: null, workId: null });
  }

  /** Ligne tapée d'un trait dans la désignation, tant que ni la quantité ni le prix n'ont bougé. */
  function spoken(current: Form): QuickLine | null {
    if (initial !== null || current.price.trim() || current.quantity.trim() !== "1") return null;
    const line = parseQuickLine(current.designation);
    return line && line.unitPriceHtCents !== null ? line : null;
  }

  function restart(count: number) {
    setForm(blank(form.section));
    setErrors({});
    setSuggesting(false);
    setDescribed(false);
    setAdded((n) => n + count);
    aim("designation");
  }

  /** Enregistre la ligne ; faux, avec les erreurs sous les champs, si elle n'est pas complète. */
  function submit(after: AfterLine): boolean {
    const line = spoken(form);
    if (line && !line.complete) {
      // Quantité à donner ou à confirmer : rien n'entre au devis sans avoir été vu.
      takeQuick(line);
      return false;
    }
    const values = line ? { ...form, ...quickFields(line, form) } : form;
    const parsed = quoteLineFormSchema.safeParse({
      type: values.type,
      designation: values.designation,
      description: values.description,
      quantity: values.quantity,
      unit: values.unit,
      unitPrice: values.price,
      vatRateBp: values.vat,
      section: values.section,
      isOption: values.isOption,
      unitLabel: values.freeUnit ? values.unitLabel : "",
    });
    const unitCostCents = values.cost.trim() ? parseEuros(values.cost) : null;
    const costInvalid = values.cost.trim() !== "" && unitCostCents === null;
    if (!parsed.success || costInvalid) {
      const found: Record<string, string> = {
        ...(costInvalid ? { cost: messages.amountInvalid } : {}),
        ...(parsed.success
          ? {}
          : Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message]))),
      };
      setErrors(found);
      setSuggesting(false);
      if (found.section || found.cost) setOpen(true);
      if (found.description) setDescribed(true);
      if (found.designation) aim("designation");
      else if (found.quantity) aim("quantity");
      else if (found.unitPrice) aim("unitPrice");
      else if (found.cost) aim("cost");
      return false;
    }
    onSubmit(parsed.data, { unitCostCents, workId: values.workId }, after);
    if (after === "next") restart(1);
    return true;
  }

  useImperativeHandle(handleRef, () => ({
    commit() {
      const untouched =
        initial === null
          ? !form.designation.trim() && !form.price.trim()
          : JSON.stringify(form) === opened;
      if (!untouched) return submit("close");
      onCancel();
      return true;
    },
  }));

  function onDesignationKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.nativeEvent.isComposing) return;
    const count = suggestions.length;
    if (count > 0 && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      setActive((i) => (event.key === "ArrowDown" ? (i + 1) % count : i <= 0 ? count - 1 : i - 1));
      return;
    }
    if (event.key === "Escape" && count > 0) {
      // Une première fois pour la liste, une seconde pour le formulaire.
      event.preventDefault();
      event.stopPropagation();
      setSuggesting(false);
      return;
    }
    if (event.key !== "Enter" || event.metaKey || event.ctrlKey) return;
    event.preventDefault();
    event.stopPropagation();
    const chosen = suggestions[active];
    if (chosen) pick(chosen);
    // « 3 prises Legrand à 22,50 € » : la ligne entre au devis d'un trait. Si sa quantité se lit de
    // deux façons, chaque morceau va dans son champ et la quantité attend sa confirmation.
    else if (spoken(form)) submit("next");
    else aim("quantity");
  }

  function onKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === "Escape") {
      // Dans un tiroir, Échap ferme la ligne, pas le tiroir.
      event.preventDefault();
      event.stopPropagation();
      onCancel();
      return;
    }
    if (event.key !== "Enter") return;
    const from = event.target as HTMLElement;
    if (event.metaKey || event.ctrlKey) {
      event.preventDefault();
      submit("close");
    } else if (from instanceof HTMLInputElement && from.type !== "checkbox") {
      event.preventDefault();
      if (from === quantityRef.current && !form.price.trim()) aim("unitPrice");
      else submit(initial === null ? "next" : "close");
    }
  }

  function step(delta: number) {
    change({
      quantity: formatQuantity(Math.max(1000, (quantityMilli ?? 0) + delta)),
    });
  }

  const field = (name: string) => ({
    id: `${id}-${name}`,
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${id}-${name}-error` : undefined,
  });
  const error = (name: string) =>
    errors[name] ? <FieldError id={`${id}-${name}-error`}>{errors[name]}</FieldError> : null;
  const label = "text-sm font-medium";
  const link =
    "inline-flex items-center gap-1.5 self-start rounded-md text-sm font-semibold text-primary-strong hover:underline focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";
  /** Sur téléphone, les deux boutons se partagent la rangée sans couper leurs mots. */
  const narrow = "whitespace-nowrap @max-md:min-w-max @max-md:flex-1 @max-md:px-3";

  const vatField =
    rates.length > 1 ? (
      <div className="flex flex-col gap-1.5">
        <span className={label}>{t.vat}</span>
        <Segmented
          label={t.vat}
          options={rates.map((value) => ({ value, label: vatLabel(value) }))}
          value={form.vat}
          onChange={(vat) => change({ vat })}
        />
        {/* TODO(legal) : conditions des taux réduits à faire valider par l'expert-comptable. */}
        {form.vat !== 2000 && <Hint>{t.vatHint}</Hint>}
        {error("vatRateBp")}
      </div>
    ) : null;
  const summary = [
    invoice ? null : t.types[form.type],
    rates.length > 1 ? `${t.vat} ${vatLabel(form.vat)}` : null,
    form.section.trim() || null,
    form.isOption ? te.optionBadge : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <form
      ref={formRef}
      aria-label={title}
      noValidate
      onSubmit={(event: FormEvent) => {
        event.preventDefault();
        submit("close");
      }}
      onKeyDown={onKeyDown}
      tabIndex={-1}
      className="@container scroll-mt-20 scroll-mb-4 flex flex-col gap-4 rounded-card border border-primary/30 bg-surface p-4 shadow-raised outline-none sm:p-5"
    >
      <div className="flex items-center gap-3 text-sm">
        <p className="flex-1 font-semibold text-muted-foreground">{title}</p>
        <p aria-live="polite" className="font-semibold text-success">
          {added > 0 && (
            <span className="inline-flex items-center gap-1.5">
              <Check aria-hidden="true" className="size-4" strokeWidth={2.6} />
              {t.articles.added(added)}
            </span>
          )}
        </p>
        <button
          type="button"
          onClick={onCancel}
          aria-label={t.cancelLine}
          className="-my-2 -mr-1.5 inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none @md:hidden"
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>
      {header}
      {origin && initial && lineOriginSays(initial, origin) && (
        <LineOriginNote line={initial} origin={origin} />
      )}

      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-designation`} className={label}>
          {t.designation}
        </label>
        <div className="relative">
          <DesignationInput
            {...field("designation")}
            inputRef={designationRef}
            value={form.designation}
            listId={`${id}-articles`}
            activeId={suggestions[active] ? `${id}-article-${active}` : undefined}
            onChange={typeDesignation}
            onKeyDown={onDesignationKey}
            onBlur={() => setSuggesting(false)}
          />
          {suggestions.length > 0 && (
            <ul
              id={`${id}-articles`}
              role="listbox"
              aria-label={fr.pro.sheet.quick.articles}
              // Le champ garde le focus : le clic choisit sans refermer la liste avant.
              onMouseDown={(event) => event.preventDefault()}
              className="absolute inset-x-0 top-full z-30 mt-1.5 flex flex-col gap-0.5 rounded-card border border-border bg-surface p-1.5 shadow-raised"
            >
              {suggestions.map((suggestion, i) => (
                <Suggestion
                  key={i}
                  id={`${id}-article-${i}`}
                  active={i === active}
                  onPick={() => pick(suggestion)}
                  {...suggestionView(suggestion, menao)}
                />
              ))}
            </ul>
          )}
        </div>
        {error("designation")}
        {described ? (
          <div className="mt-1 flex flex-col gap-1.5">
            <label htmlFor={`${id}-description`} className={label}>
              {t.description}
            </label>
            <textarea
              {...field("description")}
              value={form.description}
              onChange={(event) => change({ description: event.target.value })}
              maxLength={1000}
              rows={2}
              className={`${inputClasses} field-sizing-content py-3`}
            />
            {error("description")}
          </div>
        ) : invoice ? null : (
          <button type="button" className={link} onClick={() => setDescribed(true)}>
            <Plus aria-hidden="true" className="size-4" />
            {t.description}
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 items-start gap-3 @xl:grid-cols-[9.5rem_minmax(7rem,9rem)_minmax(8.5rem,11rem)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor={`${id}-quantity`} className={label}>
            {t.quantity}
          </label>
          <div
            className={`flex min-h-12 items-stretch rounded-input border bg-input transition-colors focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/20 ${errors.quantity ? "border-danger" : "border-border"}`}
          >
            <StepButton icon={Minus} onStep={() => step(-1000)} />
            <input
              {...field("quantity")}
              ref={quantityRef}
              value={form.quantity}
              onChange={(event) => change({ quantity: event.target.value })}
              onFocus={(event) => event.currentTarget.select()}
              onBlur={() => {
                // Un métré tapé en calcul devient son résultat en quittant le champ.
                if (quantityMilli !== null && isQuantityFormula(form.quantity))
                  change({ quantity: formatQuantity(quantityMilli) });
              }}
              onKeyDown={(event) => {
                if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                event.preventDefault();
                step(event.key === "ArrowUp" ? 1000 : -1000);
              }}
              inputMode="decimal"
              autoComplete="off"
              className="w-full min-w-0 bg-transparent text-center text-base font-semibold tabular-nums outline-none"
            />
            <StepButton icon={Plus} onStep={() => step(1000)} />
          </div>
          {quantityMilli !== null && isQuantityFormula(form.quantity) && (
            <p className="text-sm font-semibold text-primary-strong tabular-nums">
              = {formatQuantity(quantityMilli)}
              {"\u00a0"}
              {shownUnit}
            </p>
          )}
          {error("quantity")}
        </div>

        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor={`${id}-unit`} className={label}>
            {form.freeUnit ? te.unitLabel : t.unit}
          </label>
          {form.freeUnit ? (
            <>
              <input
                {...field("unit")}
                value={form.unitLabel}
                onChange={(event) => change({ unitLabel: event.target.value })}
                maxLength={QUOTE_UNIT_LABEL_MAX_LENGTH}
                placeholder={te.unitLabelPlaceholder}
                autoFocus={!initial?.unitLabel}
                autoComplete="off"
                className={inputClasses}
              />
              <button
                type="button"
                className={link}
                onClick={() => change({ freeUnit: false, unitLabel: "" })}
              >
                {te.unitList}
              </button>
            </>
          ) : (
            // Fermée, la liste montre « m² » ; ouverte, « Mètres carrés (m²) ».
            <div className="relative">
              <Select
                id={`${id}-unit`}
                value={form.unit}
                onChange={(event) =>
                  event.target.value === OTHER_UNIT
                    ? change({ freeUnit: true })
                    : change({ unit: event.target.value as QuoteUnit, unitChosen: true })
                }
                className="text-transparent [&>option]:text-foreground"
              >
                {QUOTE_UNITS.map((value) => (
                  <option key={value} value={value}>
                    {t.units[value]}
                  </option>
                ))}
                {!amendment && <option value={OTHER_UNIT}>{te.unitOther}</option>}
              </Select>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-[0.9375rem] forced-colors:hidden"
              >
                {t.unitsShort[form.unit]}
              </span>
            </div>
          )}
          {error("unitLabel")}
        </div>

        <div className="flex min-w-0 flex-col gap-1.5">
          <label htmlFor={`${id}-unitPrice`} className={label}>
            {priceLabel}
          </label>
          <AmountInput
            {...field("unitPrice")}
            inputRef={priceRef}
            value={form.price}
            onChange={(price) => change({ price })}
          />
          {error("unitPrice")}
        </div>

        <dl className="flex min-w-0 flex-col items-end justify-end self-stretch pb-1 text-right @xl:pt-7 @xl:pb-0">
          {rates.length > 1 && (
            <div className="flex flex-wrap justify-end gap-x-2 text-sm text-muted-foreground">
              <dt>{t.totalHt}</dt>
              <dd className="tabular-nums">
                {complete ? money(lineTotalHtCents(quantityMilli, unitPrice)) : t.none}
              </dd>
            </div>
          )}
          <div className="flex flex-wrap items-baseline justify-end gap-x-2">
            <dt className="text-sm font-medium">{rates.length > 1 ? t.totalTtc : t.totalHt}</dt>
            <dd className="font-display text-xl font-bold tracking-[-0.02em] tabular-nums">
              {complete
                ? money(
                    lineTtcCents({
                      quantityMilli,
                      unitPriceHtCents: unitPrice,
                      vatRateBp: form.vat,
                    }),
                  )
                : t.none}
            </dd>
          </div>
        </dl>
      </div>

      {/* Facture libre : seul le taux de la ligne s'y change, et une franchise n'en a pas. */}
      {invoice && !vatField ? null : (
        <div className="flex flex-col rounded-input border border-border">
          <button
            type="button"
            aria-expanded={open}
            aria-controls={`${id}-details`}
            onClick={() => setOpen(!open)}
            className="flex min-h-11 items-center gap-3 rounded-input px-3.5 text-left text-sm hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <span className="font-semibold">{t.details}</span>
            <span className="min-w-0 flex-1 truncate text-muted-foreground">
              {open ? null : summary}
            </span>
            <ChevronDown
              aria-hidden="true"
              className={`size-4 shrink-0 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`}
            />
          </button>
          <div
            id={`${id}-details`}
            hidden={!open}
            className="grid gap-4 border-t border-border p-3.5 @xl:grid-cols-2"
          >
            {!invoice && (
              <div className="flex flex-col gap-1.5">
                <span className={label}>{t.lineType}</span>
                <Segmented
                  label={t.lineType}
                  options={QUOTE_LINE_TYPES.map((value) => ({ value, label: t.types[value] }))}
                  value={form.type}
                  onChange={(type) =>
                    // L'unité suit le type tant que l'artisan ne l'a pas changée.
                    change({
                      type,
                      typeChosen: true,
                      ...(form.unit === DEFAULT_UNIT[form.type]
                        ? { unit: DEFAULT_UNIT[type] }
                        : {}),
                    })
                  }
                />
              </div>
            )}
            {vatField}
            {!amendment && !invoice && (
              <>
                <div className="flex flex-col gap-1.5">
                  <label htmlFor={`${id}-section`} className={label}>
                    {te.section}
                  </label>
                  <input
                    {...field("section")}
                    value={form.section}
                    onChange={(event) => change({ section: event.target.value })}
                    maxLength={QUOTE_SECTION_MAX_LENGTH}
                    list={sections.length ? `${id}-sections` : undefined}
                    placeholder={te.sectionPlaceholder}
                    autoComplete="off"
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
                {showCost && (
                  <div className="flex flex-col gap-1.5">
                    <span className="flex items-baseline justify-between gap-2">
                      <label htmlFor={`${id}-cost`} className={label}>
                        {t.library.cost}
                      </label>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-muted-foreground">
                        <EyeOff aria-hidden="true" className="size-3.5" />
                        {t.library.private}
                      </span>
                    </span>
                    <AmountInput
                      {...field("cost")}
                      inputRef={costRef}
                      value={form.cost}
                      // Coût tapé à la main : il ne suit plus l'ouvrage de la bibliothèque.
                      onChange={(cost) => change({ cost, workId: null })}
                    />
                    {error("cost")}
                  </div>
                )}
                <label className="flex min-h-12 items-center gap-3 self-end rounded-input border border-border px-3.5 py-2">
                  <input
                    type="checkbox"
                    checked={form.isOption}
                    onChange={(event) => change({ isOption: event.target.checked })}
                    className="size-5 shrink-0 accent-violet"
                  />
                  <span className="flex flex-col">
                    <span className={label}>{te.option}</span>
                    <span className="text-xs text-muted-foreground">{te.optionHint}</span>
                  </span>
                </label>
              </>
            )}
          </div>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" block={false} className={narrow}>
          {t.validate}
        </Button>
        {initial === null && (
          <Button
            type="button"
            variant="outline"
            block={false}
            className={narrow}
            onClick={() => submit("next")}
          >
            {t.nextLine}
            <CornerDownLeft
              aria-hidden="true"
              className="hidden size-4 text-muted-foreground pointer-fine:block"
            />
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          block={false}
          className="@max-md:hidden"
          onClick={onCancel}
        >
          {t.cancelLine}
        </Button>
        {(canDuplicate || onDelete) && (
          <span className="flex items-center justify-between gap-1 @max-md:w-full @md:ml-auto">
            {canDuplicate && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                block={false}
                onClick={() => submit("duplicate")}
              >
                <Copy aria-hidden="true" className="size-4" />
                {t.duplicate}
              </Button>
            )}
            {onDelete && (
              <Button
                type="button"
                variant="danger-text"
                size="sm"
                block={false}
                onClick={onDelete}
              >
                <Trash2 aria-hidden="true" className="size-4" />
                {t.removeConfirm}
              </Button>
            )}
          </span>
        )}
      </div>
    </form>
  );
}

/** Désignation : une ligne qui grandit avec le texte, propositions suivies aux flèches. */
function DesignationInput({
  inputRef,
  listId,
  activeId,
  value,
  onChange,
  ...props
}: {
  inputRef: RefObject<HTMLTextAreaElement | null>;
  listId: string;
  activeId: string | undefined;
  value: string;
  onChange: (value: string) => void;
} & Omit<ComponentProps<"textarea">, "onChange" | "value" | "ref">) {
  // Safari ne sait pas encore faire grandir un champ tout seul (`field-sizing`).
  useEffect(() => {
    const input = inputRef.current;
    if (!input || CSS.supports("field-sizing", "content")) return;
    input.style.height = "auto";
    input.style.height = `${input.scrollHeight + 2}px`;
  }, [inputRef, value]);
  return (
    <textarea
      {...props}
      ref={inputRef}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      rows={1}
      maxLength={200}
      autoComplete="off"
      enterKeyHint="next"
      aria-autocomplete="list"
      aria-controls={listId}
      aria-activedescendant={activeId}
      className={`${inputClasses} field-sizing-content resize-none overflow-hidden py-3 text-base leading-snug font-semibold`}
    />
  );
}

/** Montant en euros, tout sélectionné en entrant. */
function AmountInput({
  inputRef,
  value,
  onChange,
  ...props
}: {
  inputRef: RefObject<HTMLInputElement | null>;
  value: string;
  onChange: (value: string) => void;
} & Omit<ComponentProps<"input">, "onChange" | "value" | "ref">) {
  return (
    <div className="relative">
      <input
        {...props}
        ref={inputRef}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onFocus={(event) => event.currentTarget.select()}
        inputMode="decimal"
        autoComplete="off"
        placeholder="0,00"
        className={`${inputClasses} pr-9 text-right text-base font-semibold tabular-nums`}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-muted-foreground"
      >
        €
      </span>
    </div>
  );
}

/** « − » et « + » autour de la quantité ; au clavier, ce sont les flèches du champ. */
function StepButton({ icon: Icon, onStep }: { icon: LucideIcon; onStep: () => void }) {
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      onClick={onStep}
      className="flex w-10 shrink-0 items-center justify-center rounded-input text-label hover:bg-background"
    >
      <Icon className="size-4" strokeWidth={2.4} />
    </button>
  );
}

type SuggestionView = {
  /** Article de la bibliothèque ou d'un ancien devis ; faux : la ligne dite. */
  article: boolean;
  icon: LucideIcon;
  title: string;
  detail: string;
  price: string | null;
};

function suggestionView(
  suggestion: LineSuggestion<QuoteWork, PastLines[number]["lines"][number], CatalogueWork>,
  menao: QuoteShelf | null,
): SuggestionView {
  if (suggestion.kind === "quick") {
    const { quantityMilli, unitPriceHtCents: price, designation: title, unit } = suggestion.line;
    const quick = { article: false, icon: Check, title };
    // Quantité à donner : le prix seul, comme pour un article.
    if (quantityMilli === null)
      return { ...quick, detail: `${money(price ?? 0)} / ${unitText({ unit })}`, price: null };
    const quantity = quantityText({ quantityMilli, unit });
    if (price === null) return { ...quick, detail: quantity, price: null };
    return {
      ...quick,
      detail: t.lineAmount(quantity, money(price)),
      price: money(lineTotalHtCents(quantityMilli, price)),
    };
  }
  if (suggestion.kind === "work") {
    const { work } = suggestion;
    return {
      article: true,
      icon: BookOpen,
      title: work.designation,
      detail:
        work.lines.length > 1 ? `${t.library.heading} · ${t.library.detailed}` : t.library.heading,
      price: `${money(work.priceCents)} / ${unitText(work)}`,
    };
  }
  if (suggestion.kind === "menao") {
    const { work } = suggestion;
    const price = menao?.priced.get(work.code)?.pricing.priceCents ?? null;
    return {
      article: true,
      icon: LibraryBig,
      title: work.designation,
      detail: fr.pro.library.views.menao,
      price: price === null ? null : `${money(price)} / ${unitText(work)}`,
    };
  }
  const { line, count } = suggestion;
  return {
    article: true,
    icon: FileText,
    title: line.designation,
    detail: t.articles.inQuotes(count),
    price: `${money(line.unitPriceHtCents)} / ${unitText(line)}`,
  };
}

/** Article proposé sous la désignation : son nom, d'où il vient et son prix. */
function Suggestion({
  id,
  active,
  icon: Icon,
  title,
  detail,
  price,
  article,
  onPick,
}: SuggestionView & { id: string; active: boolean; onPick: () => void }) {
  const item = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (active) item.current?.scrollIntoView({ block: "nearest" });
  }, [active]);
  return (
    <li
      ref={item}
      id={id}
      role="option"
      aria-selected={active}
      onClick={onPick}
      className="flex cursor-pointer items-center gap-3 rounded-input px-3 py-2 hover:bg-primary-softer aria-selected:bg-primary-soft"
    >
      <Icon aria-hidden="true" className="size-4 shrink-0 text-primary-strong" />
      {/* Sur téléphone, le prix d'un article passe sous son nom, comme dans « Mes articles ». */}
      <span
        className={`grid min-w-0 flex-1 items-center gap-x-1.5 @md:grid-cols-[minmax(0,1fr)_auto] @md:gap-x-3 ${article ? "grid-cols-[auto_minmax(0,1fr)]" : "grid-cols-[minmax(0,1fr)_auto]"}`}
      >
        <span
          className={`line-clamp-2 text-sm font-semibold ${article ? "col-span-2 @md:col-span-1" : ""}`}
        >
          {title}
        </span>
        {price && (
          <span
            className={`text-sm font-semibold whitespace-nowrap tabular-nums @md:col-start-2 @md:row-span-2 @md:row-start-1 ${article ? "" : "col-start-2 row-span-2 row-start-1"}`}
          >
            {price}
          </span>
        )}
        <span className="truncate text-[0.8125rem] text-muted-foreground @md:col-start-1">
          {article && <span className="@md:hidden">· </span>}
          {detail}
        </span>
      </span>
    </li>
  );
}
