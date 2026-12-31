"use client";

import {
  EINVOICE_REFUSAL_REASONS,
  EXPENSE_CATEGORIES,
  EXPENSE_KINDS,
  EXPENSE_LIMITS,
  expenseFormOrigin,
  expensePrefillValues,
  keepTypedValues,
  formatQuantity,
  parseEuros,
  profitClientName,
  proposeExpenseChantier,
  shortChantierTitle,
  type ExpenseChantierOption,
  type ExpenseChantierProposal,
  type ExpenseLinePrefill,
  type ExpensePrefill,
  type EInvoiceRefusalReason,
  type ExpenseReadingWarning,
} from "@menao/core";
import { unit as unitLabel } from "@menao/documents";
import { useQueryClient } from "@tanstack/react-query";
import {
  Camera,
  Check,
  CircleCheck,
  FileCode,
  FileText,
  ListPlus,
  PenLine,
  ReceiptText,
  Sparkles,
  Upload,
  X,
  Zap,
} from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import {
  useActionState,
  useEffect,
  useRef,
  useState,
  useTransition,
  type ComponentProps,
} from "react";
import { Fold, FoldGroup, FoldLine } from "@/components/pro/fold";
import {
  Alert,
  Button,
  ButtonLink,
  Card,
  Field,
  FieldError,
  SelectField,
  inputClasses,
} from "@/components/ui";
import { fr } from "@/i18n/fr";
import { readExpense, refuseEInvoice, saveExpense } from "@/lib/artisan/expense-actions";
import { uploadExpenseDocument } from "@/lib/artisan/expense-upload";
import { MONEY_KEY } from "@/lib/artisan/money-data";
import { initialFormState, type FormState } from "@/lib/auth/form";
import { formatCentsSigned, formatDayMonthAbbr } from "@/lib/format";
import { reachServer } from "@/lib/reach-server";
import { discardRaw } from "@/lib/upload/client";
import { useMedia } from "@/lib/use-media";

const t = fr.pro.expenses;
const f = t.form;
const r = t.received;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/** Valeurs du formulaire, en texte (montants « 435,00 »). */
export type ExpenseFormValues = {
  title: string;
  supplierName: string;
  reference: string;
  kind: string;
  category: string;
  issuedOn: string;
  dueOn: string;
  paidOn: string;
  paid: string;
  chantierId: string;
  totalHt: string;
  totalTva: string;
  notes: string;
};

type Reading =
  | { step: "idle" }
  | { step: "reading" }
  | { step: "done"; filled: boolean; warnings: ExpenseReadingWarning[] }
  | { step: "failed" };

/**
 * Champs lus par read-expense → valeurs du formulaire (`expensePrefillValues`, @menao/core) ; un
 * ticket réglé coche « Déjà payée » (F-269).
 */
function readValues(fields: ExpensePrefill): Partial<ExpenseFormValues> {
  const { paid, ...prefill } = expensePrefillValues(fields);
  return { ...prefill, ...(paid && { paid: "on" }) };
}

/**
 * Formulaire d'une dépense (F-62) : la pièce d'abord (photo ou fichier), lue par l'IA pour
 * pré-remplir les champs, que l'artisan vérifie ; puis le chantier et le paiement. La pièce est
 * déposée dès qu'elle est choisie et rangée à l'enregistrement. Refonte « Nette » (lot 45,
 * ADR 0314) : la pièce et les lignes lues à gauche, la dépense en cartes à droite.
 */
export function ExpenseForm({
  expenseId,
  initial,
  initialLines,
  hasDocument,
  documentUrl = null,
  documentMime = null,
  chantiers,
  pieceId = null,
  initialProposal = null,
  received = null,
  initialRefusing = false,
}: {
  expenseId: string | null;
  initial: ExpenseFormValues;
  initialLines: ExpenseLinePrefill[];
  hasDocument: boolean;
  /** Pièce déjà enregistrée (modification) : URL signée et type, pour l'aperçu. */
  documentUrl?: string | null;
  documentMime?: string | null;
  chantiers: ExpenseChantierOption[];
  /**
   * Pièce « À vérifier » ouverte pour être corrigée (F-302, ADR 0495) : déjà lue et rangée,
   * l'enregistrement la valide (elle devient cette dépense).
   */
  pieceId?: string | null;
  /** Chantier proposé d'après ce qui est écrit sur cette pièce, à confirmer comme après une lecture. */
  initialProposal?: ExpenseChantierProposal | null;
  /**
   * Facture électronique reçue par la plateforme agréée (lot 119, F-312, ADR 0503) : fournisseur,
   * numéro, date, type, montants et lignes verrouillés ; `originalUrl` : le fichier reçu.
   */
  received?: { originalUrl: string | null } | null;
  /** Pièce ouverte depuis « Refuser la facture » de la liste : le refus est déjà déplié. */
  initialRefusing?: boolean;
}) {
  const locked = received !== null;
  const [state, formAction, pending] = useActionState(
    async (previous: FormState, formData: FormData): Promise<FormState> => {
      const result = await reachServer(saveExpense(expenseId, previous, formData));
      return "lost" in result ? { error: result.error } : result;
    },
    initialFormState,
  );
  const [values, setValues] = useState<ExpenseFormValues>(initial);
  const [lines, setLines] = useState<ExpenseLinePrefill[]>(initialLines);
  const [document, setDocument] = useState<{ path: string; name: string } | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [reading, setReading] = useState<Reading>({ step: "idle" });
  // Aperçu de la pièce choisie (image : adresse locale du navigateur ; PDF : nom du fichier).
  const [preview, setPreview] = useState<{ url: string | null; name: string } | null>(null);
  const [dragging, setDragging] = useState(false);
  // Chantier proposé d'après la pièce (F-301) : jamais choisi tout seul, l'artisan confirme.
  const [proposal, setProposal] = useState<ExpenseChantierProposal | null>(initialProposal);
  const [chantierChanging, setChantierChanging] = useState(false);
  const cameraInput = useRef<HTMLInputElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const errors = state.fieldErrors ?? {};
  // Ce que l'artisan n'a pas écrit (F-491) : une lecture ne remplace rien d'autre.
  const auto = useRef<Partial<ExpenseFormValues>>(expenseId || pieceId ? {} : initial);
  // Pièce en cours : la lecture d'une pièce retirée ou remplacée n'écrit plus rien.
  const turn = useRef(0);

  const set = (name: keyof ExpenseFormValues) => (value: string) =>
    setValues((current) => ({ ...current, [name]: value }));

  async function choose(file: File | undefined) {
    if (!file) return;
    const mine = (turn.current += 1);
    setUploadError(null);
    if (document) void discardRaw(document.path);
    setDocument(null);
    setProposal(null);
    setPreview({
      url: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
      name: file.name,
    });
    setReading({ step: "reading" });
    const uploaded = await uploadExpenseDocument(file).catch(() => ({
      error: "unavailable" as const,
    }));
    if (turn.current !== mine) return;
    if ("error" in uploaded) {
      setReading({ step: "idle" });
      setPreview(null);
      setUploadError(
        uploaded.error === "too_large" ? f.document.tooLarge : f.document.uploadFailed,
      );
      return;
    }
    setDocument({ path: uploaded.path, name: file.name });
    // Réseau coupé pendant la lecture : la pièce est déposée, l'artisan remplit les champs.
    const result = await readExpense(uploaded.path).catch(() => ({
      status: "unavailable" as const,
    }));
    if (turn.current !== mine) return;
    if (result.status !== "ok") {
      setReading({ step: "failed" });
      return;
    }
    const filled = Object.keys(result.fields).length > 1 || result.lines.length > 0;
    const read = readValues(result.fields);
    const before = auto.current;
    auto.current = { ...before, ...read };
    setValues((current) => ({ ...current, ...keepTypedValues(current, read, before) }));
    if (filled && initialLines.length === 0) setLines(result.lines);
    setProposal(proposeExpenseChantier(result.chantierHint, chantiers));
    setChantierChanging(false);
    setReading({ step: "done", filled, warnings: result.warnings });
  }

  function removeDocument() {
    turn.current += 1;
    if (document) void discardRaw(document.path);
    setDocument(null);
    setPreview(null);
    setProposal(null);
    setReading({ step: "idle" });
  }

  // Adresse locale de l'aperçu libérée quand elle change ou à la sortie de la page.
  useEffect(() => {
    const url = preview?.url;
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [preview?.url]);

  // Avoir d'une facture électronique (montants verrouillés) : « -48,00 » lu avec son signe.
  const amount = (input: string) => {
    if (!locked || !input.trim().startsWith("-")) return parseEuros(input);
    const cents = parseEuros(input.trim().slice(1));
    return cents === null ? null : -cents;
  };
  const ht = amount(values.totalHt);
  const tva = amount(values.totalTva);
  const ttc = ht !== null && tva !== null ? ht + tva : null;

  const busy = reading.step === "reading";
  // La photo d'abord (F-454) : les champs n'apparaissent qu'avec une pièce, ou à la demande.
  const [manual, setManual] = useState(false);
  const touch = useMedia("(pointer: coarse)");
  // La carte disparaît dès que le chantier proposé est celui du formulaire.
  const proposed =
    proposal && proposal.chantierId !== values.chantierId
      ? (chantiers.find((chantier) => chantier.id === proposal.chantierId) ?? null)
      : null;
  const pickFile = () => fileInput.current?.click();
  // Pièce affichée : celle qui vient d'être choisie, sinon celle déjà enregistrée.
  const shown = preview
    ? { url: preview.url, name: preview.name, image: preview.url !== null }
    : hasDocument && documentUrl
      ? { url: documentUrl, name: null, image: documentMime?.startsWith("image/") ?? false }
      : null;
  const filling =
    shown !== null || manual || locked || expenseId !== null || pieceId !== null || hasDocument;
  // Ce que la ligne « Plus de détails » contient déjà, sans l'ouvrir.
  const more = [
    values.reference.trim() && f.more.reference(values.reference.trim()),
    values.dueOn && f.more.due(formatDayMonthAbbr(values.dueOn)),
    values.kind !== "facture" && t.kinds[values.kind as keyof typeof t.kinds],
    values.notes.trim() && f.more.note,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <form
      action={formAction}
      noValidate
      className={
        filling
          ? "grid items-start gap-6 pb-10 xl:grid-cols-[minmax(0,1fr)_27.5rem]"
          : "mx-auto w-full max-w-2xl pb-10"
      }
    >
      <input type="hidden" name="documentPath" value={document?.path ?? ""} />
      {pieceId && <input type="hidden" name="pieceId" value={pieceId} />}
      <input
        type="hidden"
        name="origin"
        value={expenseFormOrigin(reading.step === "done" && reading.filled)}
      />
      <input
        type="hidden"
        name="lines"
        value={JSON.stringify(lines.slice(0, EXPENSE_LIMITS.maxLines))}
      />
      <input
        ref={cameraInput}
        type="file"
        accept="image/*"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => void choose(event.target.files?.[0])}
      />
      <input
        ref={fileInput}
        type="file"
        accept="application/pdf,image/jpeg,image/png"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => void choose(event.target.files?.[0])}
      />

      <div className="flex min-w-0 flex-col gap-4">
        <Card className="flex flex-col gap-3.5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[1.0625rem] font-bold tracking-tight">{f.document.title}</h2>
            {received?.originalUrl && (
              <a
                href={received.originalUrl}
                target="_blank"
                rel="noopener"
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary-strong hover:underline"
              >
                <FileCode aria-hidden="true" className="size-4" />
                {r.original}
              </a>
            )}
            {shown && !locked && (
              <span className="flex items-center gap-3">
                {document && (
                  <button
                    type="button"
                    onClick={removeDocument}
                    aria-label={f.document.remove}
                    className="rounded-full p-1 text-muted-foreground hover:bg-background hover:text-foreground"
                  >
                    <X aria-hidden="true" className="size-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={pickFile}
                  disabled={busy}
                  className="text-sm font-semibold text-primary-strong hover:underline disabled:opacity-60"
                >
                  {f.document.change}
                </button>
              </span>
            )}
          </div>
          {uploadError && <Alert tone="error">{uploadError}</Alert>}
          {busy && <Alert tone="info">{f.reading.progress}</Alert>}
          {reading.step === "failed" && <Alert tone="info">{f.reading.failed}</Alert>}
          {reading.step === "done" && reading.filled && (
            <p
              role="status"
              className="flex items-center gap-3 rounded-input bg-success-soft px-3.5 py-3 text-sm text-foreground"
            >
              <CircleCheck aria-hidden="true" className="size-[1.125rem] shrink-0 text-success" />
              <span>
                <b>{f.reading.doneTitle}</b> {f.reading.doneText}
              </span>
            </p>
          )}
          {reading.step === "done" &&
            reading.warnings.map((warning) => (
              <Alert key={warning} tone="info">
                {f.reading.warnings[warning]}
              </Alert>
            ))}
          {shown ? (
            <div className="relative flex h-[23.75rem] items-center justify-center overflow-hidden rounded-[0.875rem] bg-[linear-gradient(160deg,#f4f1ea,#e6e1d4)]">
              {shown.image && shown.url ? (
                // eslint-disable-next-line @next/next/no-img-element -- adresse locale ou URL signée temporaire, sans optimisation Vercel (spec §4.4)
                <img
                  src={shown.url}
                  alt={f.document.previewAlt}
                  className="max-h-full max-w-full object-contain p-4"
                />
              ) : (
                <span className="flex h-[19.375rem] w-[13.125rem] flex-col gap-2 rounded-md bg-white p-[1.125rem] shadow-[0_6px_20px_rgb(0_0_0/0.08)]">
                  {[70, 45, 90, 80, 60, 85, 40, 75, 55].map((w, i) => (
                    <span
                      key={i}
                      aria-hidden="true"
                      className="h-2 rounded bg-border"
                      style={{ width: `${w}%` }}
                    />
                  ))}
                </span>
              )}
              <span className="absolute bottom-3.5 left-3.5 inline-flex max-w-[calc(100%-1.75rem)] items-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[0.8125rem] font-semibold">
                <FileText aria-hidden="true" className="size-3.5 shrink-0" />
                {shown.name ? (
                  <span className="truncate">{shown.name}</span>
                ) : (
                  <a
                    href={shown.url ?? "#"}
                    target="_blank"
                    rel="noopener"
                    className="hover:underline"
                  >
                    {f.document.open}
                  </a>
                )}
              </span>
            </div>
          ) : (
            <>
              <div
                onDragOver={(event) => {
                  event.preventDefault();
                  setDragging(true);
                }}
                onDragLeave={() => setDragging(false)}
                onDrop={(event) => {
                  event.preventDefault();
                  setDragging(false);
                  void choose(event.dataTransfer.files?.[0]);
                }}
                className={`flex min-h-72 flex-col xl:min-h-[27.5rem] items-center justify-center gap-3.5 rounded-card border-2 border-dashed p-6 text-center transition-colors ${
                  dragging
                    ? "border-primary bg-primary-softer"
                    : "border-border-strong bg-background"
                }`}
              >
                <span className="flex size-16 items-center justify-center rounded-[1.125rem] bg-primary-soft text-primary-strong">
                  <ReceiptText aria-hidden="true" className="size-[1.875rem]" />
                </span>
                <p className="font-display text-xl font-bold tracking-tight">
                  {f.document.dropTitle}
                </p>
                <p className="max-w-[23.75rem] text-[0.90625rem] leading-[1.45] text-label">
                  {f.document.dropText}
                </p>
                <div className="flex flex-wrap justify-center gap-2.5">
                  <Button
                    type="button"
                    variant={touch ? "primary" : "secondary"}
                    block={false}
                    onClick={() => cameraInput.current?.click()}
                    disabled={busy}
                  >
                    <Camera aria-hidden="true" className="size-4" />
                    {f.document.camera}
                  </Button>
                  <Button
                    type="button"
                    variant={touch ? "secondary" : "primary"}
                    block={false}
                    onClick={pickFile}
                    disabled={busy}
                  >
                    <Upload aria-hidden="true" className="size-4" />
                    {f.document.file}
                  </Button>
                </div>
                <p className="text-[0.8125rem] text-muted-foreground">{f.document.dropHint}</p>
              </div>
              {!filling && (
                <Button type="button" variant="secondary" onClick={() => setManual(true)}>
                  <PenLine aria-hidden="true" className="size-4" />
                  {f.document.manual}
                </Button>
              )}
            </>
          )}
        </Card>

        {lines.length > 0 && (
          <Card className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[1.0625rem] font-bold tracking-tight">{f.lines.title}</h2>
              <span className="text-[0.8125rem] text-muted-foreground">
                {f.lines.count(lines.length)}
              </span>
            </div>
            <ul className="flex flex-col">
              {lines.map((line, index) => (
                <li
                  key={`${index}-${line.designation}`}
                  className="flex items-center gap-3 border-t border-border py-3 text-sm"
                >
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <b className="font-semibold">{line.designation}</b>
                    <span className="text-[0.78125rem] text-muted-foreground">
                      {[
                        line.quantityMilli !== null &&
                          t.detail.lineQuantity(
                            formatQuantity(line.quantityMilli),
                            line.unit ? unitLabel(line.unit) : null,
                          ),
                        line.unitPriceHtCents !== null && euros.format(line.unitPriceHtCents / 100),
                        line.reference,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  {line.totalHtCents !== null && (
                    <b className="font-semibold whitespace-nowrap tabular-nums">
                      {formatCentsSigned(line.totalHtCents)}
                    </b>
                  )}
                  {!locked && (
                    <button
                      type="button"
                      onClick={() => setLines((current) => current.filter((_, i) => i !== index))}
                      aria-label={f.lines.remove(line.designation)}
                      className="rounded-full p-1 text-muted-foreground hover:bg-background hover:text-foreground"
                    >
                      <X aria-hidden="true" className="size-4" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {!locked && <p className="text-[0.8125rem] text-muted-foreground">{f.lines.note}</p>}
          </Card>
        )}
      </div>

      <div className={filling ? "flex flex-col gap-4" : "hidden"}>
        <Card className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[1.0625rem] font-bold tracking-tight">{f.cards.expense}</h2>
            {locked && (
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-soft px-2.5 py-1 text-[0.75rem] font-bold whitespace-nowrap text-primary-strong">
                <Zap aria-hidden="true" className="size-3" />
                {r.badge}
              </span>
            )}
          </div>
          <Field
            label={f.fields.title}
            name="title"
            value={values.title}
            onChange={(event) => set("title")(event.target.value)}
            maxLength={EXPENSE_LIMITS.titleMaxLength}
            hint={f.fields.titleHint}
            errors={errors.title}
            required
          />
          <Field
            label={f.fields.supplier}
            name="supplierName"
            value={values.supplierName}
            onChange={(event) => set("supplierName")(event.target.value)}
            maxLength={EXPENSE_LIMITS.supplierMaxLength}
            errors={errors.supplierName}
            disabled={locked}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <MoneyField
              label={f.fields.totalHt}
              name="totalHt"
              value={values.totalHt}
              onChange={(event) => set("totalHt")(event.target.value)}
              errors={errors.totalHt}
              disabled={locked}
            />
            <MoneyField
              label={f.fields.totalTva}
              name="totalTva"
              value={values.totalTva}
              onChange={(event) => set("totalTva")(event.target.value)}
              errors={errors.totalTva}
              disabled={locked}
            />
          </div>
          <p className="flex items-baseline justify-between gap-3 rounded-xl bg-background px-3.5 py-3">
            <span className="text-sm text-muted-foreground">{f.fields.totalTtcComputed}</span>
            <span
              className={`font-display text-2xl font-bold tracking-tight tabular-nums ${ttc !== null && ttc < 0 ? "text-danger" : ""}`}
            >
              {ttc === null ? "—" : formatCentsSigned(ttc)}
            </span>
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field
              label={f.fields.issuedOn}
              name="issuedOn"
              type="date"
              value={values.issuedOn}
              onChange={(event) => set("issuedOn")(event.target.value)}
              errors={errors.issuedOn}
              required
              disabled={locked}
            />
            <SelectField
              label={f.fields.category}
              name="category"
              value={values.category}
              onChange={(event) => set("category")(event.target.value)}
              errors={errors.category}
            >
              <option value="">{f.fields.categoryNone}</option>
              {EXPENSE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {t.categories[category]}
                </option>
              ))}
            </SelectField>
          </div>
          {proposed && proposal ? (
            <>
              <input type="hidden" name="chantierId" value={values.chantierId} />
              <ChantierProposalCard
                chantier={proposed}
                written={f.proposal.written(values.kind, proposal.hint)}
                onConfirm={() => {
                  set("chantierId")(proposed.id);
                  setProposal(null);
                }}
                onChange={() => {
                  setProposal(null);
                  setChantierChanging(true);
                }}
              />
            </>
          ) : (
            <SelectField
              label={f.fields.chantier}
              name="chantierId"
              value={values.chantierId}
              onChange={(event) => set("chantierId")(event.target.value)}
              hint={f.fields.chantierHint}
              errors={errors.chantierId}
              // « Changer » : le choix du chantier prend la main.
              autoFocus={chantierChanging}
            >
              <option value="">{f.fields.chantierNone}</option>
              {chantiers.map((chantier) => (
                <option key={chantier.id} value={chantier.id}>
                  {chantier.label}
                </option>
              ))}
            </SelectField>
          )}
          {locked && <p className="text-[0.8125rem] text-muted-foreground">{r.locked}</p>}
        </Card>

        <FoldGroup>
          <FoldLine
            icon={CircleCheck}
            title={f.fields.paid}
            detail={f.fields.paidHint}
            trailing={
              <label className="relative inline-flex shrink-0 cursor-pointer items-center">
                <input
                  type="checkbox"
                  role="switch"
                  name="paid"
                  checked={values.paid === "on"}
                  onChange={(event) => set("paid")(event.target.checked ? "on" : "")}
                  aria-label={f.fields.paid}
                  className="peer sr-only"
                />
                <span
                  aria-hidden="true"
                  className="h-[1.625rem] w-11 rounded-full bg-border-strong transition-colors peer-checked:bg-success peer-focus-visible:ring-4 peer-focus-visible:ring-primary/20"
                />
                <span
                  aria-hidden="true"
                  className="absolute top-[3px] left-[3px] size-5 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-[18px] motion-reduce:transition-none"
                />
              </label>
            }
          >
            {values.paid === "on" && (
              <div className="px-4 pb-4 sm:px-5">
                <Field
                  label={f.fields.paidOn}
                  name="paidOn"
                  type="date"
                  value={values.paidOn}
                  onChange={(event) => set("paidOn")(event.target.value)}
                  errors={errors.paidOn}
                />
              </div>
            )}
          </FoldLine>
          <Fold
            icon={ListPlus}
            title={f.more.title}
            detail={more || f.more.text}
            open={Boolean(errors.reference ?? errors.kind ?? errors.dueOn ?? errors.notes)}
          >
            <Field
              label={f.fields.reference}
              name="reference"
              value={values.reference}
              onChange={(event) => set("reference")(event.target.value)}
              maxLength={EXPENSE_LIMITS.referenceMaxLength}
              errors={errors.reference}
              disabled={locked}
            />
            <SelectField
              label={f.fields.kind}
              name="kind"
              value={values.kind}
              onChange={(event) => set("kind")(event.target.value)}
              errors={errors.kind}
              disabled={locked}
            >
              {EXPENSE_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {t.kinds[kind]}
                </option>
              ))}
              {/* Avoir d'un fournisseur : affiché, jamais proposé au choix (champ verrouillé). */}
              {locked && values.kind === "avoir" && <option value="avoir">{t.kinds.avoir}</option>}
            </SelectField>
            <Field
              label={f.fields.dueOn}
              name="dueOn"
              type="date"
              value={values.dueOn}
              onChange={(event) => set("dueOn")(event.target.value)}
              hint={f.fields.dueOnHint}
              errors={errors.dueOn}
            />
            <div className="flex flex-col gap-1.5">
              <label htmlFor="notes" className="text-sm font-semibold text-foreground">
                {f.fields.notes}
              </label>
              <textarea
                id="notes"
                name="notes"
                rows={3}
                value={values.notes}
                onChange={(event) => set("notes")(event.target.value)}
                maxLength={EXPENSE_LIMITS.notesMaxLength}
                className={`${inputClasses} py-3`}
              />
              <p className="text-xs text-muted-foreground">{f.fields.notesHint}</p>
            </div>
          </Fold>
        </FoldGroup>

        {state.error && <Alert tone="error">{state.error}</Alert>}
        <div className="flex flex-col gap-2.5">
          <Button
            type="submit"
            disabled={pending || busy}
            className="!min-h-[3.125rem] !rounded-pill"
          >
            {pending ? f.saving : expenseId ? f.saveEdit : f.save}
          </Button>
          <ButtonLink
            href={(expenseId ? `/pro/depenses/${expenseId}` : "/pro/depenses") as Route}
            variant="ghost"
          >
            {f.cancel}
          </ButtonLink>
        </div>
        {locked && pieceId && <EInvoiceRefusal pieceId={pieceId} initialOpen={initialRefusing} />}
      </div>
    </form>
  );
}

/**
 * « Refuser la facture » (lot 119, F-312, ADR 0503, maquette P119Reception) : à la place de
 * « Écarter » pour une facture électronique. Motif obligatoire, note facultative ; la facture quitte
 * « À vérifier » et reste au registre, marquée refusée. Dans le formulaire de la dépense : boutons
 * sans envoi du formulaire, motif et note jamais enregistrés avec la dépense.
 */
function EInvoiceRefusal({ pieceId, initialOpen }: { pieceId: string; initialOpen: boolean }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(initialOpen);
  const [reason, setReason] = useState<EInvoiceRefusalReason | null>(null);
  const [note, setNote] = useState("");
  const [failed, setFailed] = useState(false);
  const [pending, startRefusal] = useTransition();

  const refuse = () =>
    startRefusal(async () => {
      if (!reason) return;
      setFailed(false);
      if ((await reachServer(refuseEInvoice(pieceId, reason, note))) !== true) {
        setFailed(true);
        return;
      }
      await queryClient.invalidateQueries({ queryKey: MONEY_KEY });
      router.push("/pro/depenses");
    });

  return (
    <div className="flex flex-col gap-2.5 border-t border-border pt-4">
      {open ? (
        <fieldset className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
          <legend className="sr-only">{r.reasonsLabel}</legend>
          <div className="flex flex-wrap gap-2">
            {EINVOICE_REFUSAL_REASONS.map((value) => (
              <label
                key={value}
                className={`inline-flex min-h-10 cursor-pointer items-center rounded-pill border px-3.5 text-sm font-semibold has-focus-visible:ring-4 has-focus-visible:ring-primary/20 ${
                  reason === value
                    ? "border-danger bg-danger-soft text-danger"
                    : "border-border-strong bg-surface text-foreground"
                }`}
              >
                <input
                  type="radio"
                  name="refusalReason"
                  value={value}
                  checked={reason === value}
                  onChange={() => setReason(value)}
                  className="sr-only"
                />
                {r.reasons[value]}
              </label>
            ))}
          </div>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="refusalNote" className="text-sm font-semibold text-foreground">
              {r.note}
            </label>
            <textarea
              id="refusalNote"
              name="refusalNote"
              rows={2}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              maxLength={300}
              className={`${inputClasses} py-3`}
            />
          </div>
          {failed && <Alert tone="error">{t.inbox.actionFailed}</Alert>}
          <Button
            type="button"
            variant="danger"
            disabled={!reason || pending}
            onClick={refuse}
            className="!rounded-pill"
          >
            {r.refuse}
          </Button>
        </fieldset>
      ) : (
        <Button
          type="button"
          variant="danger-text"
          onClick={() => setOpen(true)}
          className="!rounded-pill"
        >
          {r.refuse}
        </Button>
      )}
      <p className="text-center text-[0.8125rem] text-muted-foreground">{r.refuseHelp}</p>
    </div>
  );
}

/**
 * « Chantier proposé » (lot 115 B, F-301, ADR 0494, maquette P115Chantier) : le chantier rapproché
 * par @menao/core de ce qui est écrit sur la pièce, à confirmer ou à changer. Tant que l'artisan ne
 * confirme pas, le chantier du formulaire ne bouge pas.
 */
function ChantierProposalCard({
  chantier,
  written,
  onConfirm,
  onChange,
}: {
  chantier: ExpenseChantierOption;
  written: string;
  onConfirm: () => void;
  onChange: () => void;
}) {
  const title = shortChantierTitle(chantier.title);
  const client = profitClientName(chantier.client_first_name, chantier.client_last_name);
  const pill =
    "inline-flex h-[2.375rem] items-center gap-1.5 rounded-pill px-3 text-[0.8125rem] font-semibold whitespace-nowrap focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";
  return (
    <section
      aria-label={f.proposal.title}
      className="flex flex-col gap-2 rounded-[1.125rem] border-2 border-primary bg-primary-soft p-3.5"
    >
      <p className="flex items-center gap-2 text-[0.78125rem] font-semibold text-primary-strong">
        <Sparkles aria-hidden="true" className="size-[0.9375rem]" />
        {f.proposal.title}
      </p>
      <div className="flex items-center gap-2.5">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,#f472b6,#6366f1)] font-display text-lg font-extrabold text-white"
        >
          {(client ?? title).charAt(0).toUpperCase()}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <b className="truncate text-[0.9375rem]">{title}</b>
          <span className="truncate text-[0.78125rem] text-label">
            {[client, chantier.ville_nom?.trim()].filter(Boolean).join(" · ")}
          </span>
        </span>
      </div>
      <p className="text-[0.78125rem] leading-[1.4] text-label">{written}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={onConfirm} className={`${pill} bg-primary text-white`}>
          <Check aria-hidden="true" className="size-[0.9375rem]" />
          {f.proposal.confirm}
        </button>
        <button
          type="button"
          onClick={onChange}
          className={`${pill} border border-border bg-surface text-foreground`}
        >
          {f.proposal.change}
        </button>
      </div>
    </section>
  );
}

/** Montant en euros, avec le symbole dans le champ (maquette lot 45). */
function MoneyField({
  label,
  name,
  errors,
  ...input
}: Omit<ComponentProps<"input">, "name"> & {
  label: string;
  name: string;
  errors?: readonly string[] | undefined;
}) {
  const errorId = errors?.length ? `${name}-error` : undefined;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={name} className="text-sm font-semibold text-foreground">
        {label}
      </label>
      <div className="relative">
        <input
          id={name}
          name={name}
          inputMode="decimal"
          required
          aria-invalid={errors?.length ? true : undefined}
          aria-describedby={errorId}
          className={`${inputClasses} pr-9`}
          {...input}
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-muted-foreground"
        >
          €
        </span>
      </div>
      {errors?.length ? <FieldError id={errorId}>{errors[0]}</FieldError> : null}
    </div>
  );
}
