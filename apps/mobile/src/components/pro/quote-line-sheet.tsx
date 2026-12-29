import {
  type CatalogueWork,
  DEFAULT_UNIT,
  type LibraryQuoteLine,
  type LineOrigin,
  QUOTE_LINE_TYPES,
  QUOTE_SECTION_MAX_LENGTH,
  QUOTE_UNITS,
  QUOTE_UNIT_LABEL_MAX_LENGTH,
  type QuoteLineType,
  type QuoteUnit,
  catalogueQuoteLine,
  formatQuantity,
  guessLineType,
  lineOriginSays,
  lineTotalHtCents,
  lineTtcCents,
  parseEuros,
  parseQuantity,
  suggestQuoteLines,
  type QuickLine,
  parseQuickLine,
} from "@menao/core";
import { type QuoteLineInput, messages, quoteLineFormSchema } from "@menao/validation";
import {
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  LibraryBig,
  Plus,
  Trash2,
} from "lucide-react-native";
import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  type TextInputInstance,
  View,
} from "react-native";
import { BottomSheet, SHEET_OPENED_MS } from "@/components/bottom-sheet";
import { FicheButton, FicheLink } from "@/components/pro/fiche-kit";
import { AmountInput, QuantityKeys, QuantityStepper } from "@/components/pro/quote-quantity";
import { ToolField, ToolSwitch } from "@/components/pro/tools-kit";
import { Segmented } from "@/components/segmented";
import { fr } from "@/i18n/fr";
import { formatCents, formatVatRate } from "@/lib/format";
import { haptic } from "@/lib/haptics";
import type { AppWork } from "@/lib/library";
import type { QuoteShelf } from "@/lib/menao-catalogue";
import { Chip } from "@/ui";
import { FramedInput } from "@/ui/framed-input";
import { theme } from "@/ui/theme";

const t = fr.proQuote;
const te = t.elite;
const td = fr.proQuoteDraft;
const { colors, font, radius, spacing } = theme;
const priceInput = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, useGrouping: false });

/** Coût privé d'une ligne : ce que l'artisan la paie, jamais montré au client. */
export type PrivateCost = { unitCostCents: number | null; workId: string | null };

/** Brouillon de MENAO relu ligne par ligne : où l'on en est, et d'où vient la ligne. */
export type LineReview = { position: number; total: number; origin: LineOrigin | null };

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

const knownUnit = (unit: string): unit is QuoteUnit =>
  (QUOTE_UNITS as readonly string[]).includes(unit);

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
  ...(line.unitPriceHtCents === null ? {} : { price: priceInput(line.unitPriceHtCents) }),
});

/** Dernière valeur donnée : la feuille garde son contenu pendant qu'elle redescend. */
function useLast<T>(value: T | null): T | null {
  const [last, setLast] = useState(value);
  if (value !== null && value !== last) setLast(value);
  return value ?? last;
}

export type LineSheetTarget = {
  /** Change à chaque ligne ouverte : le formulaire repart de zéro. */
  key: string;
  initial: QuoteLineInput | null;
  initialCost?: PrivateCost | null;
  /** Partie proposée pour une nouvelle ligne. */
  section?: string;
  /** « Option » : la nouvelle ligne est montrée au client, hors du total. */
  isOption?: boolean;
  review?: LineReview;
};

type LineFormProps = {
  target: LineSheetTarget;
  rates: readonly number[];
  defaultVat: number;
  /** Parties déjà au devis. */
  sections?: readonly string[];
  works?: readonly AppWork[];
  past?: readonly { sentOn: string; lines: readonly QuoteLineInput[] }[];
  /** Bibliothèque MENAO (F-378), proposée après ses propres articles. */
  menao?: QuoteShelf | null;
  /** Coût privé de la ligne (« Vous seul ») : proposé à qui voit la marge. */
  showCost?: boolean;
  /**
   * Ligne d'avenant (F-295) : ni partie, ni option, ni unité libre, ni coût. Ligne de facture libre
   * (F-377) : ni type, ni description non plus, la facture n'en garde pas ; la TVA reste visible.
   */
  kind?: "quote" | "amendment" | "invoice";
  /** Au-dessus du formulaire : le choix « En plus / En moins » d'un avenant. */
  header?: ReactNode;
  /** `next` : « Ligne suivante », la feuille reste ouverte sur une ligne vide. */
  onSubmit: (line: QuoteLineInput, cost: PrivateCost, next: boolean) => void;
  /** Ouvrage détaillé : ses fournitures et sa main d'œuvre ajoutées d'un coup. */
  onAddMany?: (lines: readonly LibraryQuoteLine[]) => void;
  onDuplicate?: () => void;
  onDelete?: () => void;
  /** Relecture : passer à la ligne suivante sans valider celle-ci. */
  onSkip?: () => void;
};

/**
 * Feuille d'une ligne de devis (F-377) : la ligne se tape comme on la dit. La désignation propose
 * les articles déjà chiffrés, la quantité se règle au doigt ou se calcule, l'unité se touche ; le
 * reste (type, TVA, partie, option, coût) est rempli tout seul et se replie. Mêmes contrôles que le
 * site (`quoteLineFormSchema`), totaux de @menao/core. Une saisie commencée ne se perd pas en
 * touchant à côté : seul « Annuler » la jette.
 */
export function QuoteLineSheet({
  target,
  onClose,
  ...form
}: Omit<LineFormProps, "target"> & {
  /** Ligne ouverte ; null : feuille fermée. */
  target: LineSheetTarget | null;
  onClose: () => void;
}) {
  const shown = useLast(target);
  const dirty = useRef(false);
  const setDirty = useCallback((value: boolean) => {
    dirty.current = value;
  }, []);
  const review = shown?.review;
  return (
    <BottomSheet
      visible={target !== null}
      onClose={onClose}
      onBackdrop={() => {
        if (!dirty.current) onClose();
      }}
      title={
        review && review.total > 1
          ? td.position(review.position, review.total)
          : shown?.initial
            ? t.editLine
            : shown?.isOption
              ? t.add.addOption
              : t.addLine
      }
      closeLabel={t.cancelLine}
    >
      {shown ? <LineForm key={shown.key} target={shown} onDirty={setDirty} {...form} /> : null}
    </BottomSheet>
  );
}

function LineForm({
  target,
  onDirty,
  rates,
  defaultVat,
  sections = [],
  works = [],
  past = [],
  menao = null,
  showCost = false,
  kind = "quote",
  header,
  onSubmit,
  onAddMany,
  onDuplicate,
  onDelete,
  onSkip,
}: LineFormProps & {
  /** Saisie commencée : la feuille ne se ferme plus en touchant à côté. */
  onDirty: (dirty: boolean) => void;
}) {
  const { initial, initialCost = null, review } = target;
  const amendment = kind === "amendment";
  const invoice = kind === "invoice";
  const scroller = useRef<ScrollViewInstance>(null);
  const designationRef = useRef<TextInputInstance>(null);
  const quantityRef = useRef<TextInputInstance>(null);
  const priceRef = useRef<TextInputInstance>(null);
  const tops = useRef<Record<string, number>>({});
  const blank = (section: string): Form => ({
    type: "materiel",
    typeChosen: false,
    designation: "",
    description: "",
    quantity: "1",
    unit: DEFAULT_UNIT.materiel,
    unitChosen: false,
    price: "",
    vat: defaultVat,
    section,
    isOption: false,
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
          price: initial.unitPriceHtCents > 0 ? priceInput(initial.unitPriceHtCents) : "",
          vat: rates.includes(initial.vatRateBp) ? initial.vatRateBp : defaultVat,
          section: initial.section ?? "",
          isOption: initial.isOption ?? false,
          unitLabel: initial.unitLabel ?? "",
          freeUnit: Boolean(initial.unitLabel),
          cost: initialCost?.unitCostCents != null ? priceInput(initialCost.unitCostCents) : "",
          workId: initialCost?.workId ?? null,
        }
      : { ...blank(target.section ?? ""), isOption: target.isOption ?? false },
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [suggesting, setSuggesting] = useState(false);
  const [calculating, setCalculating] = useState(false);
  const [described, setDescribed] = useState(Boolean(initial?.description));
  const [open, setOpen] = useState(false);
  /**
   * Article choisi pendant la frappe : en quittant le champ, l'iPhone valide sa correction du mot
   * commencé (« pose ») et l'écrirait par-dessus l'article. Ignorée jusqu'au retour dans le champ.
   */
  const picked = useRef(false);
  /** Lignes ajoutées d'affilée depuis l'ouverture de la feuille. */
  const [added, setAdded] = useState(0);

  function change(patch: Partial<Form>) {
    onDirty(true);
    // On corrige : le reproche s'efface, il reviendra à la validation s'il tient toujours.
    if (Object.keys(errors).length > 0) setErrors({});
    setForm((current) => ({ ...current, ...patch }));
  }

  // Une ligne neuve s'ouvre prête à taper, une ligne à chiffrer sur son prix. Le délai laisse la
  // feuille monter : Android n'ouvre pas le clavier d'un champ qui bouge encore.
  const start = initial === null ? "designation" : initial.unitPriceHtCents === 0 ? "price" : null;
  useEffect(() => {
    onDirty(false);
    if (!start) return;
    const timer = setTimeout(
      () => (start === "price" ? priceRef : designationRef).current?.focus(),
      SHEET_OPENED_MS,
    );
    return () => clearTimeout(timer);
  }, [start, onDirty]);

  /** Champ caché par le clavier : la feuille défile jusqu'à lui, une fois le clavier posé. */
  function reveal(field: string) {
    setTimeout(
      () =>
        scroller.current?.scrollTo({
          y: Math.max(0, (tops.current[field] ?? 0) - spacing(3)),
          animated: true,
        }),
      SHEET_OPENED_MS,
    );
  }

  const quantityMilli = parseQuantity(form.quantity);
  const unitPrice = parseEuros(form.price);
  const complete = quantityMilli !== null && unitPrice !== null;
  const unitShort = (form.freeUnit && form.unitLabel.trim()) || t.unitsShort[form.unit];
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
    if (picked.current) return;
    const designation = text.replace(/\s*\n\s*/g, " ");
    setSuggesting(true);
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
    picked.current = true;
    change({
      type: line.type,
      typeChosen: true,
      designation: line.designation,
      description: line.description,
      ...(knownUnit(line.unit) ? { unit: line.unit, unitChosen: true } : {}),
      unitLabel: amendment ? "" : (line.unitLabel ?? ""),
      freeUnit: !amendment && Boolean(line.unitLabel),
      price: line.unitPriceHtCents > 0 ? priceInput(line.unitPriceHtCents) : "",
      vat: defaultVat,
      cost: cost.unitCostCents === null ? "" : priceInput(cost.unitCostCents),
      workId: cost.workId,
    });
    setDescribed(!invoice && Boolean(line.description));
    setSuggesting(false);
    haptic.select();
    // Il ne reste que la quantité : elle est sélectionnée, prête à être remplacée.
    quantityRef.current?.focus();
  }

  /** Ligne tapée comme on la dit : chaque morceau va dans son champ. */
  function takeQuick(line: QuickLine) {
    change(quickFields(line, form));
    setSuggesting(false);
    haptic.select();
    if (line.complete) return;
    // Il manque le prix, ou la quantité est à donner ou à confirmer.
    picked.current = true;
    (line.unitPriceHtCents === null ? priceRef : quantityRef).current?.focus();
  }

  /** « Suivant » du clavier : la ligne dite se range toute seule, sinon on passe à la quantité. */
  function next() {
    const line = spoken(form);
    if (line) takeQuick(line);
    else quantityRef.current?.focus();
  }

  /** Ligne tapée d'un trait dans la désignation, tant que ni la quantité ni le prix n'ont bougé. */
  function spoken(current: Form): QuickLine | null {
    if (initial !== null || current.price.trim() || current.quantity.trim() !== "1") return null;
    const line = parseQuickLine(current.designation);
    return line && line.unitPriceHtCents !== null ? line : null;
  }

  function pickWork(work: AppWork) {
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
    const priced = menao?.price(work) ?? null;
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
    if (!line) priceRef.current?.focus();
  }

  function restart(count: number) {
    picked.current = false;
    setForm(blank(form.section));
    setErrors({});
    setSuggesting(false);
    setDescribed(false);
    setAdded((n) => n + count);
    onDirty(false);
    haptic.success();
    designationRef.current?.focus();
    scroller.current?.scrollTo({ y: 0, animated: true });
  }

  function submit(next: boolean) {
    const line = spoken(form);
    // Quantité à donner ou à confirmer : rien n'entre au devis sans avoir été vu.
    if (line && !line.complete) return takeQuick(line);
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
      haptic.error();
      if (found.section || found.cost) setOpen(true);
      if (found.designation) designationRef.current?.focus();
      else if (found.quantity) quantityRef.current?.focus();
      else if (found.unitPrice) priceRef.current?.focus();
      return;
    }
    onSubmit(parsed.data, { unitCostCents, workId: values.workId }, next);
    if (next) restart(1);
  }

  const vatField =
    rates.length > 1 ? (
      <View style={styles.field}>
        <Text style={styles.label}>{t.vat}</Text>
        <Segmented
          label={t.vat}
          options={rates.map((value) => ({ value, label: formatVatRate(value) }))}
          value={form.vat}
          onChange={(vat) => change({ vat })}
        />
        {/* TODO(legal) : conditions des taux réduits à faire valider par l'expert-comptable. */}
        {form.vat !== 2000 ? <Text style={styles.small}>{t.vatHint}</Text> : null}
      </View>
    ) : null;
  const summary = [
    t.types[form.type],
    rates.length > 1 ? t.vatLine(formatVatRate(form.vat)) : null,
    form.section.trim() || null,
    form.isOption ? te.optionBadge : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <>
      <ScrollView
        ref={scroller}
        style={styles.scroll}
        contentContainerStyle={styles.form}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {header}
        {review?.origin && initial && lineOriginSays(initial, review.origin) ? (
          <LineOriginCard line={initial} origin={review.origin} />
        ) : null}
        {added > 0 ? (
          <View style={styles.added} role="status">
            <Check size={15} color={colors.success} strokeWidth={2.6} />
            <Text style={styles.addedText}>{t.articles.added(added)}</Text>
          </View>
        ) : null}

        <View
          style={styles.field}
          onLayout={(event) => {
            tops.current.designation = event.nativeEvent.layout.y;
          }}
        >
          <Text style={styles.label}>{t.designation}</Text>
          <DesignationInput
            inputRef={designationRef}
            value={form.designation}
            invalid={Boolean(errors.designation)}
            onChange={typeDesignation}
            onFocus={() => {
              picked.current = false;
              reveal("designation");
            }}
            onNext={next}
          />
          {errors.designation ? <Text style={styles.error}>{errors.designation}</Text> : null}
          {suggestions.map((suggestion) => {
            if (suggestion.kind === "quick") {
              const { line } = suggestion;
              return (
                <Suggestion
                  key="quick"
                  icon={Check}
                  title={line.designation}
                  {...quickAmount(line)}
                  onPress={() => takeQuick(line)}
                />
              );
            }
            if (suggestion.kind === "work") {
              const { work } = suggestion;
              return (
                <Suggestion
                  key={`o-${work.id}`}
                  icon={BookOpen}
                  title={work.designation}
                  detail={
                    work.lines.length > 1
                      ? `${t.library.heading} · ${t.library.detailed}`
                      : t.library.heading
                  }
                  price={work.pricing.priceCents}
                  unit={work.unit}
                  onPress={() => pickWork(work)}
                />
              );
            }
            if (suggestion.kind === "menao") {
              const { work } = suggestion;
              return (
                <Suggestion
                  key={`m-${work.code}`}
                  icon={LibraryBig}
                  title={work.designation}
                  titleLines={3}
                  detail={fr.proLibrary.views.menao}
                  price={menao?.price(work)?.pricing.priceCents}
                  unit={work.unit}
                  onPress={() => pickMenao(work)}
                />
              );
            }
            const { line, count } = suggestion;
            return (
              <Suggestion
                key={`d-${line.designation}|${line.unitLabel || line.unit}`}
                icon={FileText}
                title={line.designation}
                detail={t.articles.inQuotes(count)}
                price={line.unitPriceHtCents}
                unit={line.unitLabel || line.unit}
                onPress={() => fill(line, { unitCostCents: null, workId: null })}
              />
            );
          })}
          {described ? (
            <ToolField
              label={t.description}
              value={form.description}
              onChangeText={(description) => change({ description })}
              maxLength={1000}
              multiline
              error={errors.description}
            />
          ) : invoice || suggestions.length > 0 ? null : (
            <Pressable
              role="button"
              hitSlop={8}
              onPress={() => setDescribed(true)}
              style={styles.link}
            >
              <Plus size={15} color={colors["primary-strong"]} />
              <Text style={styles.linkText}>{t.description}</Text>
            </Pressable>
          )}
        </View>

        <View
          style={styles.numbers}
          onLayout={(event) => {
            tops.current.numbers = event.nativeEvent.layout.y;
          }}
        >
          <View style={[styles.field, styles.quantity]}>
            <Text style={styles.label}>{t.quantity}</Text>
            <QuantityStepper
              label={t.quantity}
              inputRef={quantityRef}
              value={form.quantity}
              invalid={Boolean(errors.quantity)}
              onChange={(quantity) => change({ quantity })}
              onFocus={() => {
                setSuggesting(false);
                setCalculating(true);
                reveal("numbers");
              }}
              onBlur={() => setCalculating(false)}
            />
          </View>
          <View style={[styles.field, styles.price]}>
            <Text
              style={styles.label}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {priceLabel}
            </Text>
            <AmountInput
              label={priceLabel}
              inputRef={priceRef}
              value={form.price}
              invalid={Boolean(errors.unitPrice)}
              onChange={(price) => change({ price })}
              onFocus={() => {
                setSuggesting(false);
                reveal("numbers");
              }}
            />
          </View>
        </View>
        {calculating ? (
          <QuantityKeys
            value={form.quantity}
            unit={unitShort}
            inputRef={quantityRef}
            onChange={(quantity) => change({ quantity })}
          />
        ) : null}
        {errors.quantity ? <Text style={styles.error}>{errors.quantity}</Text> : null}
        {errors.unitPrice ? (
          <Text style={[styles.error, styles.errorRight]}>{errors.unitPrice}</Text>
        ) : null}

        {form.freeUnit ? (
          <ToolField
            label={te.unitLabel}
            labelRight={
              <Pressable
                role="button"
                hitSlop={10}
                onPress={() => change({ freeUnit: false, unitLabel: "" })}
              >
                <Text style={styles.linkText}>{te.unitList}</Text>
              </Pressable>
            }
            value={form.unitLabel}
            onChangeText={(unitLabel) => change({ unitLabel })}
            maxLength={QUOTE_UNIT_LABEL_MAX_LENGTH}
            placeholder={te.unitLabelPlaceholder}
            error={errors.unitLabel}
          />
        ) : (
          <UnitPicker
            value={form.unit}
            onChange={(unit) => change({ unit, unitChosen: true })}
            onOther={amendment ? undefined : () => change({ freeUnit: true })}
          />
        )}

        <View style={styles.totals}>
          {rates.length > 1 ? (
            <View>
              <Text style={styles.totalLabel}>{t.totalHt}</Text>
              <Text style={styles.totalHt}>
                {complete ? formatCents(lineTotalHtCents(quantityMilli, unitPrice)) : t.none}
              </Text>
            </View>
          ) : null}
          <View style={rates.length > 1 ? styles.totalRight : null}>
            <Text style={styles.totalLabel}>{rates.length > 1 ? t.totalTtc : t.totalHt}</Text>
            <Text style={styles.totalTtc}>
              {complete
                ? formatCents(
                    lineTtcCents({
                      quantityMilli,
                      unitPriceHtCents: unitPrice,
                      vatRateBp: form.vat,
                    }),
                  )
                : t.none}
            </Text>
          </View>
        </View>

        {invoice ? (
          vatField
        ) : (
          <Pressable
            role="button"
            aria-expanded={open}
            onPress={() => {
              haptic.select();
              setOpen(!open);
            }}
            style={styles.more}
            onLayout={(event) => {
              tops.current.more = event.nativeEvent.layout.y;
            }}
          >
            <View style={styles.grow}>
              <Text style={styles.moreText}>{t.details}</Text>
              {open ? null : (
                <Text style={styles.summary} numberOfLines={1}>
                  {summary}
                </Text>
              )}
            </View>
            {open ? (
              <ChevronUp size={18} color={colors["muted-foreground"]} />
            ) : (
              <ChevronDown size={18} color={colors["muted-foreground"]} />
            )}
          </Pressable>
        )}
        {open ? (
          <View style={styles.details}>
            <View style={styles.field}>
              <Text style={styles.label}>{t.lineType}</Text>
              <Segmented
                label={t.lineType}
                options={QUOTE_LINE_TYPES.map((value) => ({ value, label: t.types[value] }))}
                value={form.type}
                onChange={(type) =>
                  // L'unité suit le type tant que l'artisan ne l'a pas changée.
                  change({
                    type,
                    typeChosen: true,
                    ...(form.unit === DEFAULT_UNIT[form.type] ? { unit: DEFAULT_UNIT[type] } : {}),
                  })
                }
              />
            </View>
            {vatField}
            {amendment ? null : (
              <>
                <ToolField
                  label={te.section}
                  value={form.section}
                  onChangeText={(section) => change({ section })}
                  onFocus={() => reveal("more")}
                  maxLength={QUOTE_SECTION_MAX_LENGTH}
                  placeholder={te.sectionPlaceholder}
                  hint={te.sectionHint}
                  error={errors.section}
                />
                {sections.length > 0 ? (
                  <View style={styles.chips}>
                    {sections.map((name) => (
                      <Chip
                        key={name}
                        label={name}
                        selected={form.section.trim() === name}
                        onPress={() =>
                          change({ section: form.section.trim() === name ? "" : name })
                        }
                      />
                    ))}
                  </View>
                ) : null}
                <View style={styles.option}>
                  <View style={styles.grow}>
                    <Text style={styles.label}>{te.option}</Text>
                    <Text style={styles.small}>{te.optionHint}</Text>
                  </View>
                  <ToolSwitch
                    label={te.option}
                    value={form.isOption}
                    onChange={(isOption) => change({ isOption })}
                  />
                </View>
                {showCost ? (
                  <ToolField
                    label={t.library.cost}
                    labelRight={<Text style={styles.private}>{t.library.private}</Text>}
                    value={form.cost}
                    // Coût tapé à la main : il ne suit plus l'ouvrage de la bibliothèque.
                    onChangeText={(cost) => change({ cost, workId: null })}
                    onFocus={() => reveal("more")}
                    keyboardType="decimal-pad"
                    selectTextOnFocus
                    placeholder="0,00"
                    error={errors.cost}
                  />
                ) : null}
              </>
            )}
          </View>
        ) : null}
        {onDuplicate || onDelete ? (
          <View style={styles.links}>
            {onDuplicate ? (
              <FicheLink icon={Copy} label={t.duplicate} onPress={onDuplicate} />
            ) : null}
            {onDelete ? (
              <FicheLink icon={Trash2} label={t.removeConfirm} tone="danger" onPress={onDelete} />
            ) : null}
          </View>
        ) : null}
      </ScrollView>
      <View style={styles.actions}>
        {review && onSkip ? (
          <FicheButton label={td.skip} variant="secondary" grow="fit" tall onPress={onSkip} />
        ) : initial === null ? (
          <FicheButton
            label={t.nextLine}
            variant="secondary"
            grow="fit"
            tall
            onPress={() => submit(true)}
          />
        ) : null}
        <FicheButton
          label={review ? td.accept : t.validate}
          grow="fit"
          tall
          onPress={() => submit(false)}
        />
      </View>
    </>
  );
}

/** Désignation sur plusieurs lignes au besoin ; « Suivant » du clavier passe à la quantité. */
function DesignationInput({
  inputRef,
  value,
  invalid,
  onChange,
  onFocus,
  onNext,
}: {
  inputRef: { current: TextInputInstance | null };
  value: string;
  invalid: boolean;
  onChange: (value: string) => void;
  onFocus: () => void;
  onNext: () => void;
}) {
  const [focused, setFocused] = useState(false);
  return (
    <FramedInput
      inputRef={inputRef}
      aria-label={t.designation}
      value={value}
      onChangeText={onChange}
      maxLength={200}
      multiline
      submitBehavior="submit"
      returnKeyType="next"
      onSubmitEditing={onNext}
      onFocus={() => {
        setFocused(true);
        onFocus();
      }}
      onBlur={() => setFocused(false)}
      frame={[styles.frame, focused && styles.focused, invalid && styles.invalid]}
      style={styles.input}
    />
  );
}

/** Ligne dite, telle qu'elle entrera au devis : « 3 u × 22,50 € HT », et son total à droite. */
function quickAmount({ quantityMilli, unitPriceHtCents: price, unit }: QuickLine) {
  // Quantité à donner : le prix seul, comme pour un article.
  if (quantityMilli === null)
    return { detail: `${formatCents(price ?? 0)} / ${t.unitsShort[unit]}` };
  const quantity = `${formatQuantity(quantityMilli)}\u00a0${t.unitsShort[unit]}`;
  if (price === null) return { detail: quantity };
  return {
    detail: t.lineAmount(quantity, formatCents(price)),
    price: lineTotalHtCents(quantityMilli, price),
  };
}

/** Article proposé sous la désignation : son nom, d'où il vient et son prix. */
function Suggestion({
  icon: Icon,
  title,
  titleLines = 2,
  detail,
  price,
  unit,
  onPress,
}: {
  icon: typeof BookOpen;
  title: string;
  /** Un ouvrage MENAO se distingue souvent par la fin de son nom. */
  titleLines?: number;
  detail: string;
  price?: number | null;
  unit?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      role="button"
      onPress={onPress}
      style={({ pressed }) => [styles.suggestion, pressed && styles.pressed]}
    >
      <Icon size={17} color={colors["primary-strong"]} />
      <View style={styles.grow}>
        <Text style={styles.suggestionTitle} numberOfLines={titleLines}>
          {title}
        </Text>
        <Text style={styles.small}>{detail}</Text>
      </View>
      {price == null ? null : (
        <View style={styles.suggestionSide}>
          <Text style={styles.suggestionPrice}>{formatCents(price)}</Text>
          {unit ? (
            <Text style={styles.small}>
              {(t.unitsShort as Record<string, string>)[unit] ?? unit}
            </Text>
          ) : null}
        </View>
      )}
    </Pressable>
  );
}

/** Unités en une rangée qui défile, l'unité choisie toujours visible. */
function UnitPicker({
  value,
  onChange,
  onOther,
}: {
  value: QuoteUnit;
  onChange: (unit: QuoteUnit) => void;
  onOther?: () => void;
}) {
  const scroller = useRef<ScrollViewInstance>(null);
  const places = useRef<Partial<Record<QuoteUnit, number>>>({});
  const show = (unit: QuoteUnit) =>
    scroller.current?.scrollTo({
      x: Math.max(0, (places.current[unit] ?? 0) - spacing(16)),
      animated: true,
    });
  useEffect(() => show(value), [value]);
  return (
    <ScrollView
      ref={scroller}
      horizontal
      role="radiogroup"
      aria-label={t.unit}
      keyboardShouldPersistTaps="handled"
      showsHorizontalScrollIndicator={false}
      style={styles.units}
      contentContainerStyle={styles.unitsRow}
    >
      {QUOTE_UNITS.map((unit) => {
        const selected = unit === value;
        return (
          <Pressable
            key={unit}
            role="radio"
            aria-checked={selected}
            aria-label={t.units[unit]}
            onLayout={(event) => {
              places.current[unit] = event.nativeEvent.layout.x;
              if (selected) show(unit);
            }}
            onPress={() => {
              haptic.select();
              onChange(unit);
            }}
            style={[styles.unit, selected && styles.unitOn]}
          >
            <Text style={[styles.unitText, selected && styles.unitTextOn]}>
              {t.unitsShort[unit]}
            </Text>
          </Pressable>
        );
      })}
      {onOther ? (
        <Pressable role="button" onPress={onOther} style={[styles.unit, styles.unitOther]}>
          <Text style={styles.linkText}>{te.unitOther}</Text>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

/** D'où vient une ligne préparée par MENAO : la demande, la quantité estimée et le prix. */
function LineOriginCard({ line, origin }: { line: QuoteLineInput; origin: LineOrigin }) {
  const price = td.pricePer(
    formatCents(line.unitPriceHtCents),
    td.perUnit[line.unit] ?? t.unitsShort[line.unit],
  );
  return (
    <View style={styles.origin}>
      {origin.extract ? (
        <Text style={styles.originText}>{td.originRequest(origin.extract)}</Text>
      ) : null}
      {origin.added ? <Text style={styles.originText}>{td.originAdded}</Text> : null}
      {origin.estimated ? (
        <Text style={styles.originText}>
          {td.originQuantity(
            `${formatQuantity(line.quantityMilli)} ${t.unitsShort[line.unit]}`,
            origin.quantityNote,
          )}
        </Text>
      ) : null}
      {line.unitPriceHtCents === 0 ? (
        <Text style={styles.originText}>{td.originNoPrice}</Text>
      ) : origin.source === "a_chiffrer" ? null : (
        // Prix donné par l'artisan : rien à en dire, seule la quantité reste à vérifier.
        <Text style={styles.originText}>
          {td.originPrice[origin.source](origin.priceRef ?? line.designation, price)}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  scroll: { flexShrink: 1 },
  form: { gap: spacing(3.5), paddingBottom: spacing(1) },
  grow: { flex: 1, minWidth: 0 },
  field: { gap: spacing(1.5) },
  label: { fontFamily: font.semibold, fontSize: 14, color: colors.foreground },
  small: {
    fontFamily: font.regular,
    fontSize: 13,
    lineHeight: 18,
    color: colors["muted-foreground"],
  },
  error: { fontFamily: font.regular, fontSize: 13, lineHeight: 18, color: colors.danger },
  errorRight: { textAlign: "right" },
  added: { flexDirection: "row", alignItems: "center", gap: spacing(1.5) },
  addedText: { fontFamily: font.semibold, fontSize: 14, color: colors.success },
  frame: {
    borderRadius: radius.input,
    borderWidth: 1,
    borderColor: colors["border-strong"],
    backgroundColor: colors.surface,
  },
  focused: { borderColor: colors.primary },
  invalid: { borderColor: colors.danger },
  input: {
    minHeight: 48,
    maxHeight: 96,
    paddingHorizontal: 14,
    paddingTop: 13,
    paddingBottom: 13,
    fontFamily: font.regular,
    fontSize: 16,
    lineHeight: 21,
    color: colors.foreground,
    textAlignVertical: "top",
  },
  numbers: { flexDirection: "row", alignItems: "flex-end", gap: spacing(2.5) },
  quantity: { flexGrow: 1.35, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  price: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
  suggestion: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(3),
    minHeight: 54,
    paddingVertical: spacing(2),
    paddingHorizontal: spacing(3),
    borderRadius: radius.input,
    backgroundColor: colors["primary-softer"],
  },
  suggestionTitle: {
    fontFamily: font.semibold,
    fontSize: 15,
    lineHeight: 20,
    color: colors.foreground,
  },
  suggestionSide: { alignItems: "flex-end" },
  suggestionPrice: {
    fontFamily: font.semibold,
    fontSize: 15,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  pressed: { opacity: 0.7 },
  link: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing(1),
    minHeight: 28,
  },
  linkText: { fontFamily: font.semibold, fontSize: 14, color: colors["primary-strong"] },
  // Les unités filent jusqu'aux bords de la feuille.
  units: { marginHorizontal: -spacing(5), flexGrow: 0 },
  unitsRow: { gap: spacing(2), paddingHorizontal: spacing(5) },
  unit: {
    minWidth: 48,
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing(3.5),
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  unitOn: { borderColor: colors.ink, backgroundColor: colors.ink },
  unitOther: { borderColor: "transparent", paddingHorizontal: spacing(2) },
  unitText: { fontFamily: font.semibold, fontSize: 15, color: colors.label },
  unitTextOn: { color: colors.surface },
  totals: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: spacing(3),
    paddingVertical: spacing(3),
    paddingHorizontal: spacing(4),
    borderRadius: radius.input,
    backgroundColor: colors.background,
  },
  totalRight: { alignItems: "flex-end" },
  totalLabel: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  totalHt: {
    fontFamily: font.semibold,
    fontSize: 16,
    lineHeight: 24,
    fontVariant: ["tabular-nums"],
    color: colors.label,
  },
  totalTtc: {
    fontFamily: font.display,
    fontSize: 20,
    lineHeight: 26,
    fontVariant: ["tabular-nums"],
    color: colors.foreground,
  },
  more: { flexDirection: "row", alignItems: "center", gap: spacing(3), minHeight: 44 },
  moreText: { fontFamily: font.semibold, fontSize: 15, color: colors.foreground },
  summary: { fontFamily: font.regular, fontSize: 13, color: colors["muted-foreground"] },
  details: { gap: spacing(4) },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2) },
  option: { flexDirection: "row", alignItems: "center", gap: spacing(3) },
  private: { fontFamily: font.medium, fontSize: 13, color: colors["muted-foreground"] },
  links: { flexDirection: "row", gap: spacing(6), paddingVertical: spacing(1) },
  origin: {
    gap: spacing(1.5),
    padding: spacing(3),
    borderRadius: radius.input,
    backgroundColor: colors["primary-softer"],
  },
  originText: { fontFamily: font.regular, fontSize: 14, lineHeight: 20, color: colors.label },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: spacing(2.5) },
});
