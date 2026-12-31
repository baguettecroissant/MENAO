"use client";

import {
  QUOTE_OWN_NOTE_MAX_LENGTH,
  QUOTE_SECTION_MAX_LENGTH,
  QUOTE_TEMPLATE_NAME_MAX_LENGTH,
  formatPercentBp,
  matchesMoneyQuery,
  parseEuros,
  parsePercentBp,
  type QuoteRetention,
} from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import { Check, Layers, Lightbulb, Pencil, Plus, Trash2, X } from "lucide-react";
import { useId, useState, useTransition } from "react";
import { Alert, Button, FieldError, Hint, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import {
  type PastQuoteSummary,
  type QuoteTemplate,
  type ReusableLine,
  deleteQuoteTemplate,
  loadQuoteSources,
  quoteLinesToReuse,
  saveQuoteTemplate,
} from "@/lib/artisan/quote-actions";
import { reachServer } from "@/lib/reach-server";
import { MoneySearch } from "./money-search";
import { RetentionFields } from "./quote-retention-card";

/**
 * Éditeur élite (lot 111, F-284) : blocs ajoutés à l'éditeur de devis (remise et note, modèles et
 * anciens devis, oublis possibles, en-tête de partie). Calculs dans @menao/core.
 */
const t = fr.pro.quote.elite;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);
const priceInput = (cents: number) =>
  (cents / 100).toLocaleString("fr-FR", { minimumFractionDigits: 2, useGrouping: false });

/** Remise et note du devis, telles qu'enregistrées. */
export type QuoteTerms = {
  discountPercentBp: number | null;
  discountAmountCents: number | null;
  note: string | null;
  /** Retenue de garantie (lot 114) ; absente = pas lue, laissée telle quelle en base. */
  retention?: QuoteRetention;
};

export const NO_TERMS: QuoteTerms = {
  discountPercentBp: null,
  discountAmountCents: null,
  note: null,
};

export const hasTerms = (terms: QuoteTerms | null | undefined) =>
  Boolean(terms && (terms.discountPercentBp || terms.discountAmountCents || terms.note?.trim()));

const closeButton =
  "inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

/** Ce que l'artisan vient d'ouvrir depuis « Ajouter » : sa saisie est prête. */
export type OpenedTerms = { discount: boolean; note: boolean };

export const NO_OPENED: OpenedTerms = { discount: false, note: false };

export const hasDiscount = (terms: QuoteTerms) =>
  Boolean(terms.discountPercentBp || terms.discountAmountCents);

/**
 * Remise commerciale (en % ou en €), note du devis et retenue de garantie : seulement celles qui
 * sont au devis, ou que l'artisan vient d'ouvrir depuis « Ajouter » (F-454).
 */
export function TermsCard({
  terms,
  opened,
  discountHtCents,
  totalTtcCents,
  onChange,
  onClose,
}: {
  terms: QuoteTerms;
  opened: OpenedTerms;
  /** Remise calculée sur le devis (centimes HT), pour l'afficher sous la saisie. */
  discountHtCents: number;
  totalTtcCents: number;
  onChange: (terms: QuoteTerms) => void;
  /** Remise ou note retirée du devis. */
  onClose: (term: keyof OpenedTerms) => void;
}) {
  const id = useId();
  const [mode, setMode] = useState<"percent" | "amount">(
    terms.discountAmountCents ? "amount" : "percent",
  );
  const [input, setInput] = useState(() =>
    terms.discountAmountCents
      ? priceInput(terms.discountAmountCents)
      : terms.discountPercentBp
        ? formatPercentBp(terms.discountPercentBp)
        : "",
  );
  const [invalid, setInvalid] = useState(false);
  const discountOpen = opened.discount || hasDiscount(terms);
  const noteOpen = opened.note || Boolean(terms.note);

  function apply(value: string, nextMode: "percent" | "amount") {
    setInput(value);
    if (!value.trim()) {
      setInvalid(false);
      onChange({ ...terms, discountPercentBp: null, discountAmountCents: null });
      return;
    }
    const parsed = nextMode === "percent" ? parsePercentBp(value) : parseEuros(value);
    if (parsed === null || parsed <= 0) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    onChange({
      ...terms,
      discountPercentBp: nextMode === "percent" ? parsed : null,
      discountAmountCents: nextMode === "amount" ? parsed : null,
    });
  }

  function removeDiscount() {
    setInput("");
    setInvalid(false);
    onClose("discount");
  }

  if (!discountOpen && !noteOpen && !terms.retention) return null;
  return (
    <section className="flex flex-col divide-y divide-border rounded-card border border-border bg-surface px-4 shadow-card sm:px-6">
      {discountOpen && (
        <div className="flex flex-col gap-2 py-4">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={`${id}-discount`} className="font-semibold">
              {t.discount}
            </label>
            <button
              type="button"
              onClick={removeDiscount}
              aria-label={t.discountRemove}
              className={closeButton}
            >
              <X aria-hidden="true" className="size-4.5" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="radiogroup"
              aria-label={t.discount}
              className="grid grid-cols-2 gap-1 rounded-pill bg-background p-1"
            >
              {(["percent", "amount"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  aria-checked={mode === m}
                  onClick={() => {
                    setMode(m);
                    apply(input, m);
                  }}
                  className="min-h-9 rounded-pill px-4 text-sm font-medium hover:bg-surface focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none aria-checked:bg-ink aria-checked:font-semibold aria-checked:text-surface"
                >
                  {m === "percent" ? t.discountPercent : t.discountAmount}
                </button>
              ))}
            </div>
            <div className="relative w-36">
              <input
                id={`${id}-discount`}
                value={input}
                onChange={(e) => apply(e.target.value, mode)}
                inputMode="decimal"
                autoFocus={opened.discount}
                placeholder={mode === "percent" ? "5" : "0,00"}
                aria-invalid={invalid || undefined}
                aria-describedby={invalid ? `${id}-discount-error` : undefined}
                className={`${inputClasses} pr-10`}
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-sm text-muted-foreground"
              >
                {mode === "percent" ? "%" : "€"}
              </span>
            </div>
            {discountHtCents > 0 && (
              <span className="font-semibold text-primary-strong tabular-nums">
                {money(-discountHtCents)} HT
              </span>
            )}
          </div>
          {invalid && <FieldError id={`${id}-discount-error`}>{t.discountInvalid}</FieldError>}
        </div>
      )}
      {noteOpen && (
        <div className="flex flex-col gap-1.5 py-4">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={`${id}-note`} className="font-semibold">
              {t.note}
            </label>
            <button
              type="button"
              onClick={() => onClose("note")}
              aria-label={t.noteRemove}
              className={closeButton}
            >
              <X aria-hidden="true" className="size-4.5" />
            </button>
          </div>
          <textarea
            id={`${id}-note`}
            value={terms.note ?? ""}
            onChange={(e) => onChange({ ...terms, note: e.target.value || null })}
            maxLength={QUOTE_OWN_NOTE_MAX_LENGTH}
            rows={3}
            autoFocus={opened.note}
            className={`${inputClasses} py-3`}
          />
          <Hint>{t.noteHint}</Hint>
        </div>
      )}
      {terms.retention && (
        <RetentionFields
          retention={terms.retention}
          totalTtcCents={totalTtcCents}
          onChange={(retention) => onChange({ ...terms, retention })}
        />
      )}
    </section>
  );
}

/** En-tête d'une partie : nom, sous-total, renommer, ajouter une ligne dedans. */
export function SectionHeader({
  title,
  subtotalHtCents,
  onRename,
  onAddLine,
}: {
  title: string;
  /** null : rien à compter (options seulement). */
  subtotalHtCents: number | null;
  onRename: (name: string) => void;
  onAddLine: () => void;
}) {
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(title);
  const id = useId();
  if (renaming) {
    return (
      <form
        className="flex items-center gap-2 bg-background px-4 py-2 sm:px-5"
        onSubmit={(e) => {
          e.preventDefault();
          if (name.trim()) onRename(name.trim());
          setRenaming(false);
        }}
      >
        <label htmlFor={id} className="sr-only">
          {t.sectionName}
        </label>
        <input
          id={id}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={QUOTE_SECTION_MAX_LENGTH}
          autoFocus
          className={`${inputClasses} min-h-10`}
        />
        <Button type="submit" size="sm" block={false}>
          <Check aria-hidden="true" className="size-4" />
          <span className="sr-only">{t.sectionCreate}</span>
        </Button>
      </form>
    );
  }
  return (
    <div className="flex items-center gap-2 bg-background px-4 py-2 sm:px-5">
      <Layers aria-hidden="true" className="size-4 shrink-0 text-primary-strong" />
      <h3 className="min-w-0 flex-1 truncate text-sm font-bold">{title}</h3>
      {subtotalHtCents !== null && (
        <span className="text-sm font-semibold text-label tabular-nums">
          <span className="sr-only">{t.sectionSubtotal(title)} : </span>
          {money(subtotalHtCents)} HT
        </span>
      )}
      <button
        type="button"
        onClick={() => {
          setName(title);
          setRenaming(true);
        }}
        aria-label={t.sectionRename(title)}
        className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-surface hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
      >
        <Pencil aria-hidden="true" className="size-3.5" />
      </button>
      <button
        type="button"
        onClick={onAddLine}
        aria-label={t.sectionAddLine(title)}
        className="inline-flex size-8 items-center justify-center rounded-full text-primary-strong hover:bg-surface focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
      >
        <Plus aria-hidden="true" className="size-4" strokeWidth={2.4} />
      </button>
    </div>
  );
}

/** « Ajouter une partie » : son nom, puis la première ligne. */
export function NewSectionForm({
  onCreate,
  onCancel,
}: {
  onCreate: (name: string) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState("");
  const id = useId();
  return (
    <form
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (name.trim()) onCreate(name.trim());
      }}
    >
      <label htmlFor={id} className="text-sm font-medium">
        {t.sectionName}
      </label>
      <input
        id={id}
        value={name}
        onChange={(e) => setName(e.target.value)}
        maxLength={QUOTE_SECTION_MAX_LENGTH}
        placeholder={t.sectionPlaceholder}
        autoFocus
        className={inputClasses}
      />
      <Hint>{t.sectionHint}</Hint>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" block={false} disabled={!name.trim()}>
          {t.sectionCreate}
        </Button>
        <Button type="button" variant="ghost" size="sm" block={false} onClick={onCancel}>
          {fr.pro.quote.cancelLine}
        </Button>
      </div>
    </form>
  );
}

/** « Oublis possibles » : lignes de ses devis semblables qui manquent ici. */
export function ForgottenPanel({
  items,
  onAdd,
}: {
  items: readonly { key: string; designation: string; count: number; of: number }[];
  onAdd: (key: string) => void;
}) {
  if (items.length === 0) return null;
  return (
    <section
      aria-labelledby="oublis-possibles"
      className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-card sm:p-5"
    >
      <div className="flex flex-col gap-0.5">
        <h2 id="oublis-possibles" className="flex items-center gap-2 text-base font-bold">
          <Lightbulb aria-hidden="true" className="size-4 text-violet" />
          {t.forgotten}
        </h2>
        <p className="text-[0.8125rem] text-muted-foreground">{t.forgottenHint}</p>
      </div>
      <ul className="flex flex-col gap-2">
        {items.map((item) => (
          <li
            key={item.key}
            className="flex items-center gap-3 rounded-input border border-border px-3 py-2"
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-semibold">{item.designation}</span>
              <span className="text-xs text-muted-foreground">
                {t.forgottenCount(item.count, item.of)}
              </span>
            </span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              block={false}
              onClick={() => onAdd(item.key)}
            >
              {t.forgottenAdd}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * « Modèles et anciens devis » : repartir d'un modèle ou d'un devis envoyé (lignes ajoutées à la
 * fin, à relire) ; le patron enregistre le devis en cours comme modèle.
 */
export function TemplatesPanel({
  owner,
  current,
  terms,
  onReuse,
}: {
  /** Patron : ses modèles (ADR 0466). */
  owner: boolean;
  /** Lignes du devis en cours, pour « Enregistrer comme modèle ». */
  current: readonly ReusableLine[];
  terms: QuoteTerms;
  onReuse: (lines: ReusableLine[], template?: QuoteTemplate) => void;
}) {
  const {
    data: sources,
    isError,
    refetch,
  } = useQuery({
    queryKey: [...PRO_KEY, "devis-modeles"],
    queryFn: () => loadQuoteSources(),
  });
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const id = useId();

  function reuseQuote(quoteId: string) {
    startTransition(async () => {
      const lines = await reachServer(quoteLinesToReuse(quoteId));
      if (!Array.isArray(lines)) setError(lines.error);
      else if (lines.length) onReuse(lines);
    });
  }

  function save() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await reachServer(
        saveQuoteTemplate({
          name,
          lines: current,
          discountPercentBp: terms.discountPercentBp,
          note: terms.note,
        }),
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setNotice(t.templateSaved);
      setName("");
      await refetch();
    });
  }

  function remove(template: QuoteTemplate) {
    if (!window.confirm(t.templateDeleteConfirm(template.name))) return;
    startTransition(async () => {
      const result = await reachServer(deleteQuoteTemplate(template.id));
      if (!result.ok) setError(result.error);
      else await refetch();
    });
  }

  if (isError && !sources) return <Alert tone="error">{fr.errors.generic}</Alert>;
  if (!sources) return <p className="text-sm text-muted-foreground">{t.templatesLoading}</p>;
  const row = "flex items-center gap-3 rounded-input border border-border bg-surface px-3 py-2.5";
  return (
    <div className="flex flex-col gap-6">
      {error && <Alert tone="error">{error}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}
      {owner && (
        <section className="flex flex-col gap-2">
          <h3 className="text-sm font-bold">{t.myTemplates}</h3>
          {sources.templates.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.noTemplate}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {sources.templates.map((template) => (
                <li key={template.id} className={row}>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-semibold">{template.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {t.templateLines(template.lines.length)}
                    </span>
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    block={false}
                    disabled={pending || template.lines.length === 0}
                    onClick={() => onReuse(template.lines, template)}
                  >
                    {t.reuse}
                  </Button>
                  <button
                    type="button"
                    onClick={() => remove(template)}
                    aria-label={t.templateDelete(template.name)}
                    className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-danger-soft hover:text-danger focus-visible:ring-4 focus-visible:ring-danger/20 focus-visible:outline-none"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="mt-2 flex flex-col gap-2 rounded-card bg-background p-3"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            <label htmlFor={id} className="text-sm font-medium">
              {t.saveTemplate}
            </label>
            <div className="flex gap-2">
              <input
                id={id}
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={QUOTE_TEMPLATE_NAME_MAX_LENGTH}
                placeholder={t.templateName}
                className={`${inputClasses} min-h-10`}
              />
              <Button
                type="submit"
                size="sm"
                block={false}
                disabled={pending || !name.trim() || current.length === 0}
              >
                {t.templateSave}
              </Button>
            </div>
          </form>
        </section>
      )}
      <section className="flex flex-col gap-2">
        <h3 className="text-sm font-bold">{t.pastQuotes}</h3>
        <PastQuotes quotes={sources.quotes} pending={pending} onReuse={reuseQuote} />
      </section>
    </div>
  );
}

/** Anciens devis montrés d'un coup ; au-delà, la recherche ou la suite (F-491). */
const SHOWN_QUOTES = 12;

function PastQuotes({
  quotes,
  pending,
  onReuse,
}: {
  quotes: readonly PastQuoteSummary[];
  pending: boolean;
  onReuse: (quoteId: string) => void;
}) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(SHOWN_QUOTES);
  if (quotes.length === 0) {
    return <p className="text-sm text-muted-foreground">{t.noPastQuote}</p>;
  }
  const found = quotes.filter((q) =>
    matchesMoneyQuery(
      { texts: [q.client, q.numero, q.title], amountsCents: [q.totalTtcCents] },
      query,
    ),
  );
  return (
    <>
      {quotes.length > SHOWN_QUOTES && <MoneySearch value={query} onChange={setQuery} />}
      {found.length === 0 && <p className="text-sm text-muted-foreground">{t.pastQuotesNoMatch}</p>}
      <ul className="flex flex-col gap-2">
        {found.slice(0, shown).map((q) => (
          <li
            key={q.id}
            className="flex items-center gap-3 rounded-input border border-border bg-surface px-3 py-2.5"
          >
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-semibold">{q.title}</span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {[q.client, q.numero, money(q.totalTtcCents)].filter(Boolean).join(" · ")}
              </span>
            </span>
            <Button
              type="button"
              size="sm"
              variant="secondary"
              block={false}
              disabled={pending}
              onClick={() => onReuse(q.id)}
            >
              {t.reuse}
            </Button>
          </li>
        ))}
      </ul>
      {found.length > shown && (
        <Button
          type="button"
          size="sm"
          variant="secondary"
          onClick={() => setShown(shown + SHOWN_QUOTES)}
        >
          {t.pastQuotesMore(Math.min(SHOWN_QUOTES, found.length - shown))}
        </Button>
      )}
    </>
  );
}
