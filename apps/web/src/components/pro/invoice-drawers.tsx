"use client";

import { formatEurosInput, parseEuros } from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { Undo2 } from "lucide-react";
import { useState, useTransition, type FormEvent } from "react";
import { Drawer } from "@/components/drawer";
import { Alert, Button, Field, Hint } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import { issueCreditNote, settleInvoice } from "@/lib/artisan/money-actions";
import { reachServer } from "@/lib/reach-server";
import { SettlementDrawer } from "./settlement-drawer";

const tc = fr.pro.creditNote;
const ts = fr.pro.settlement;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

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
      const result = await reachServer(
        issueCreditNote({ id, invoiceId: invoice.id, amountCents: cents, reason }),
      );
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
                  className="size-[1.125rem] shrink-0 accent-ink"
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
