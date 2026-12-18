"use client";

import {
  allowedVatRates,
  formatEurosInput,
  parseEuros,
  parseQuantity,
  QUOTE_UNITS,
  quoteTotals,
  SETTLEMENT_METHODS,
  type QuoteUnit,
  type SettlementMethod,
} from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, ReceiptText, Trash2, Undo2 } from "lucide-react";
import type { Route } from "next";
import { useState, useTransition, type FormEvent } from "react";
import { Drawer } from "@/components/drawer";
import {
  Alert,
  Button,
  Field,
  Hint,
  Select,
  SelectField,
  TextLink,
  inputClasses,
} from "@/components/ui";
import { fr } from "@/i18n/fr";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import { carnetKey, fetchCarnet } from "@/lib/artisan/clients-data";
import { MONEY_KEY } from "@/lib/artisan/money-data";
import { issueCreditNote, issueFreeInvoice, settleInvoice } from "@/lib/artisan/money-actions";
import { SettlementDrawer } from "./settlement-drawer";
import { createClient } from "@/lib/supabase/client";

const t = fr.pro.freeInvoice;
const tc = fr.pro.creditNote;
const ts = fr.pro.settlement;
const units = fr.pro.quote.units;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/** Date du jour à Paris (AAAA-MM-JJ), décalée de `days` jours. */
function parisDay(days = 0): string {
  const now = new Date(Date.now() + days * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

type Line = {
  key: number;
  designation: string;
  quantity: string;
  unit: QuoteUnit;
  price: string;
  vatRateBp: number;
};

/**
 * « Facture libre » (lot 111 C2a, ADR 0482) : petit travail sans devis pour un client du carnet,
 * déjà réglé ou à régler. Totaux calculés comme un devis ; la base refait le calcul et numérote.
 */
export function FreeInvoiceButton({ artisanId }: { artisanId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" size="sm" block={false} onClick={() => setOpen(true)}>
        <ReceiptText aria-hidden="true" className="size-4" />
        {t.open}
      </Button>
      {open && <FreeInvoiceDrawer artisanId={artisanId} onClose={() => setOpen(false)} />}
    </>
  );
}

function FreeInvoiceDrawer({ artisanId, onClose }: { artisanId: string; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [supabase] = useState(createClient);
  const { data: carnet } = useQuery({
    queryKey: carnetKey(artisanId),
    queryFn: () => fetchCarnet(supabase),
  });
  const { data: assujetti = true } = useQuery({
    queryKey: [...MONEY_KEY, "tva", artisanId],
    queryFn: async () => {
      const { data } = await supabase
        .from("artisans")
        .select("assujetti_tva")
        .eq("id", artisanId)
        .single();
      return data?.assujetti_tva ?? true;
    },
  });
  const rates = allowedVatRates(assujetti);
  const defaultRate = rates.includes(1000) ? 1000 : (rates[0] ?? 0);
  const clients = (carnet?.clients ?? []).filter((c) => c.origin === "client" && !c.archived);

  const [id] = useState(() => crypto.randomUUID());
  const [clientId, setClientId] = useState("");
  const [title, setTitle] = useState("");
  const [lines, setLines] = useState<Line[]>([
    { key: 1, designation: "", quantity: "1", unit: "u", price: "", vatRateBp: -1 },
  ]);
  const [paid, setPaid] = useState(false);
  const [method, setMethod] = useState<SettlementMethod>("virement");
  const [receivedOn, setReceivedOn] = useState(parisDay());
  const [reference, setReference] = useState("");
  const [dueOn, setDueOn] = useState(parisDay(30));
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  // Taux par défaut connu après la lecture du régime de TVA.
  const rateOf = (line: Line) => (line.vatRateBp < 0 ? defaultRate : line.vatRateBp);
  const parsed = lines.map((l) => ({
    designation: l.designation.trim(),
    quantityMilli: parseQuantity(l.quantity),
    unitPriceHtCents: parseEuros(l.price),
    unit: l.unit,
    vatRateBp: rateOf(l),
  }));
  const valid = parsed.every(
    (l) => l.designation && l.quantityMilli && l.unitPriceHtCents !== null,
  );
  const totals = quoteTotals(
    parsed.map((l) => ({
      quantityMilli: l.quantityMilli ?? 0,
      unitPriceHtCents: l.unitPriceHtCents ?? 0,
      vatRateBp: l.vatRateBp,
    })),
  );

  const update = (key: number, patch: Partial<Line>) =>
    setLines((all) => all.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!clientId) return setError(t.clientError);
    if (!title.trim()) return setError(t.subjectError);
    if (!valid) return setError(t.lineError);
    setError(null);
    startTransition(async () => {
      const result = await issueFreeInvoice({
        id,
        clientId,
        title,
        lines: parsed.map((l) => ({
          designation: l.designation,
          quantityMilli: l.quantityMilli ?? 0,
          unit: l.unit,
          unitPriceHtCents: l.unitPriceHtCents ?? 0,
          vatRateBp: l.vatRateBp,
        })),
        dueOn: paid ? null : dueOn,
        paid: paid ? { method, receivedOn, reference: reference.trim() || undefined } : null,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDone(t.done(result.numero ?? ""));
      void queryClient.invalidateQueries({ queryKey: PRO_KEY });
    });
  };

  return (
    <Drawer open onClose={onClose} title={t.title} backLabel={t.cancel} side>
      {done ? (
        <div className="flex flex-col gap-4">
          <Alert tone="success">{done}</Alert>
          <Button type="button" variant="outline" onClick={onClose}>
            {ts.close}
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-5">
          {carnet && clients.length === 0 ? (
            <div className="flex flex-col gap-2">
              <Hint>{t.noClient}</Hint>
              <TextLink href={"/pro/clients" as Route}>{t.clientsLink}</TextLink>
            </div>
          ) : (
            <SelectField
              label={t.client}
              name="client"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              required
            >
              <option value="">{t.clientPlaceholder}</option>
              {clients.map((c) => (
                <option key={c.client_id} value={c.client_id}>
                  {c.display_name}
                </option>
              ))}
            </SelectField>
          )}
          <Field
            label={t.subject}
            name="title"
            placeholder={t.subjectPlaceholder}
            value={title}
            maxLength={200}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
          <fieldset className="flex flex-col gap-3">
            <legend className="mb-2 text-sm font-semibold text-muted-foreground">{t.lines}</legend>
            {lines.map((line, index) => (
              <div
                key={line.key}
                className="grid grid-cols-2 gap-2 rounded-card border border-border p-3 sm:grid-cols-[1fr_5rem_8rem_7rem_6rem_auto] sm:items-end"
              >
                <label className="col-span-2 flex flex-col gap-1 text-xs font-semibold sm:col-span-1">
                  {t.designation}
                  <input
                    className={inputClasses}
                    value={line.designation}
                    maxLength={200}
                    onChange={(e) => update(line.key, { designation: e.target.value })}
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold">
                  {t.quantity}
                  <input
                    className={inputClasses}
                    inputMode="decimal"
                    value={line.quantity}
                    onChange={(e) => update(line.key, { quantity: e.target.value })}
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold">
                  {t.unit}
                  <Select
                    value={line.unit}
                    onChange={(e) => update(line.key, { unit: e.target.value as QuoteUnit })}
                  >
                    {QUOTE_UNITS.map((u) => (
                      <option key={u} value={u}>
                        {units[u]}
                      </option>
                    ))}
                  </Select>
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold">
                  {t.unitPrice}
                  <input
                    className={inputClasses}
                    inputMode="decimal"
                    placeholder="0,00"
                    value={line.price}
                    onChange={(e) => update(line.key, { price: e.target.value })}
                  />
                </label>
                <label className="flex flex-col gap-1 text-xs font-semibold">
                  {t.vat}
                  <Select
                    value={rateOf(line)}
                    onChange={(e) => update(line.key, { vatRateBp: Number(e.target.value) })}
                  >
                    {rates.map((r) => (
                      <option key={r} value={r}>
                        {t.vatOptions[r]}
                      </option>
                    ))}
                  </Select>
                </label>
                {lines.length > 1 && (
                  <button
                    type="button"
                    aria-label={t.removeLine(index + 1)}
                    onClick={() => setLines((all) => all.filter((l) => l.key !== line.key))}
                    className="flex min-h-12 items-center justify-center rounded-input text-muted-foreground hover:bg-background"
                  >
                    <Trash2 aria-hidden="true" className="size-4" />
                  </button>
                )}
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              block={false}
              onClick={() =>
                setLines((all) => [
                  ...all,
                  {
                    key: Math.max(...all.map((l) => l.key)) + 1,
                    designation: "",
                    quantity: "1",
                    unit: "u",
                    price: "",
                    vatRateBp: -1,
                  },
                ])
              }
              disabled={lines.length >= 100}
            >
              <Plus aria-hidden="true" className="size-4" />
              {t.addLine}
            </Button>
          </fieldset>
          <div className="flex flex-col gap-1 rounded-card bg-background px-4 py-3 text-sm">
            <span className="flex justify-between">
              <span className="text-muted-foreground">{t.totalHt}</span>
              <span className="tabular-nums">{euros.format(totals.totalHtCents / 100)}</span>
            </span>
            <span className="flex justify-between font-display text-base font-bold">
              <span>{t.totalTtc}</span>
              <span className="tabular-nums">{euros.format(totals.totalTtcCents / 100)}</span>
            </span>
          </div>
          <label className="flex items-center gap-3 text-[0.9375rem]">
            <input
              type="checkbox"
              checked={paid}
              onChange={(e) => setPaid(e.target.checked)}
              className="size-[1.125rem] shrink-0 accent-foreground"
            />
            {t.alreadyPaid}
          </label>
          {paid ? (
            <div className="grid gap-4 sm:grid-cols-3">
              <SelectField
                label={ts.method}
                name="method"
                value={method}
                onChange={(e) => setMethod(e.target.value as SettlementMethod)}
              >
                {SETTLEMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {ts.methods[m]}
                  </option>
                ))}
              </SelectField>
              <Field
                label={ts.receivedOn}
                name="receivedOn"
                type="date"
                value={receivedOn}
                max={parisDay()}
                onChange={(e) => setReceivedOn(e.target.value)}
                required
              />
              <Field
                label={ts.reference}
                name="reference"
                value={reference}
                maxLength={140}
                onChange={(e) => setReference(e.target.value)}
              />
            </div>
          ) : (
            <Field
              label={t.dueOn}
              name="dueOn"
              type="date"
              value={dueOn}
              min={parisDay()}
              onChange={(e) => setDueOn(e.target.value)}
              required
            />
          )}
          <Hint>{t.notice}</Hint>
          {error && <Alert tone="error">{error}</Alert>}
          <Button type="submit" size="lg" disabled={pending}>
            {pending ? t.saving : t.submit}
          </Button>
        </form>
      )}
    </Drawer>
  );
}

/** « Faire un avoir » : toute la facture (reste après les avoirs déjà émis) ou une partie. */
export function CreditNoteDrawer({
  invoice,
  onClose,
}: {
  invoice: {
    id: string;
    numero: string;
    remainingCents: number;
    /** « Corriger et renvoyer » (lot 122) : motif prérempli, explication à la place de la note. */
    reason?: string;
    notice?: string;
  };
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [id] = useState(() => crypto.randomUUID());
  const [all, setAll] = useState(true);
  const [amount, setAmount] = useState(formatEurosInput(invoice.remainingCents));
  const [reason, setReason] = useState(invoice.reason?.slice(0, 300) ?? "");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const cents = all ? null : parseEuros(amount);
    if (!all && (!cents || cents <= 0)) return setError(tc.amountError);
    if (!reason.trim()) return setError(tc.reasonError);
    setError(null);
    startTransition(async () => {
      const result = await issueCreditNote({
        id,
        invoiceId: invoice.id,
        amountCents: cents,
        reason,
      });
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDone(tc.done(result.numero ?? ""));
      void queryClient.invalidateQueries({ queryKey: PRO_KEY });
    });
  };

  return (
    <Drawer open onClose={onClose} title={tc.title(invoice.numero)} backLabel={tc.cancel}>
      {done ? (
        <div className="flex flex-col gap-4">
          <Alert tone="success">{done}</Alert>
          <Button type="button" variant="outline" onClick={onClose}>
            {ts.close}
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-5">
          <fieldset className="flex flex-col gap-2">
            {[true, false].map((value) => (
              <label key={String(value)} className="flex items-center gap-3 text-[0.9375rem]">
                <input
                  type="radio"
                  name="scope"
                  checked={all === value}
                  onChange={() => setAll(value)}
                  className="size-[1.125rem] shrink-0 accent-foreground"
                />
                {value ? tc.all(euros.format(invoice.remainingCents / 100)) : tc.part}
              </label>
            ))}
          </fieldset>
          {!all && (
            <Field
              label={tc.amount}
              name="amount"
              inputMode="decimal"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
          )}
          <Field
            label={tc.reason}
            name="reason"
            placeholder={tc.reasonPlaceholder}
            value={reason}
            maxLength={300}
            onChange={(e) => setReason(e.target.value)}
            required
          />
          <Hint>{invoice.notice ?? tc.notice}</Hint>
          {error && <Alert tone="error">{error}</Alert>}
          <Button type="submit" size="lg" disabled={pending}>
            <Undo2 aria-hidden="true" className="size-4" />
            {pending ? tc.saving : tc.submit}
          </Button>
        </form>
      )}
    </Drawer>
  );
}

/** « J'ai reçu le règlement » d'une facture libre ou d'une situation, depuis « À encaisser ». */
export function InvoiceSettleButton({
  invoiceId,
  numero,
  kind = "libre",
  amountCents,
  clientName,
}: {
  invoiceId: string;
  numero: string;
  kind?: "libre" | "situation";
  amountCents: number;
  clientName: string | null;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" size="sm" block={false} onClick={() => setOpen(true)}>
        {fr.pro.invoices.settle}
      </Button>
      {open && (
        <SettlementDrawer
          heading={`${fr.pro.invoices.kinds[kind]} ${numero}`}
          amountCents={amountCents}
          clientName={clientName}
          onRecord={({ method, receivedOn, reference }) =>
            settleInvoice({ invoiceId, method, receivedOn, reference })
          }
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
