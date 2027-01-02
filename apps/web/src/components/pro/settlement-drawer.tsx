"use client";

import {
  cashAboveAdvice,
  SETTLEMENT_METHODS,
  SETTLEMENT_REFERENCE_MAX_LENGTH,
  settlementDateError,
  type PaymentKind,
  type SettlementMethod,
} from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import {
  Banknote,
  Check,
  ClipboardCheck,
  CreditCard,
  HandCoins,
  Landmark,
  ReceiptText,
} from "lucide-react";
import { useId, useState, useTransition, type FormEvent } from "react";
import { Drawer } from "@/components/drawer";
import { Alert, Button, Field, Hint, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import { recordReception, recordSettlement } from "@/lib/artisan/money-actions";
import { reachServer } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.settlement;
const tr = fr.pro.reception;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

const METHOD_ICONS: Record<SettlementMethod, typeof Landmark> = {
  virement: Landmark,
  cheque: ReceiptText,
  especes: Banknote,
  carte_hors_menao: CreditCard,
};

/** Aujourd'hui, heure de Paris (AAAA-MM-JJ). */
function parisToday(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

/**
 * « J'ai reçu le règlement » (lot 111 C1, ADR 0481) : bouton qui ouvre la feuille de saisie
 * (moyen, date, référence). Montant : celui de l'échéancier, calculé en base.
 */
export function SettlementButton({
  chantierId,
  kind,
  amountCents = null,
  clientName = null,
  variant = "outline",
  amendmentId = null,
  heading = null,
}: {
  chantierId: string;
  kind: PaymentKind;
  amountCents?: number | null;
  clientName?: string | null;
  variant?: "outline" | "primary";
  /** Acompte d'un avenant signé (lot 112 F2). */
  amendmentId?: string | null;
  heading?: string | null;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        type="button"
        variant={variant}
        size="sm"
        block={false}
        className="whitespace-nowrap"
        onClick={() => setOpen(true)}
      >
        <HandCoins aria-hidden="true" className="size-4" />
        {t.open}
      </Button>
      {open && (
        <SettlementDrawer
          chantierId={chantierId}
          kind={kind}
          amountCents={amountCents}
          clientName={clientName}
          amendmentId={amendmentId}
          heading={heading}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

/** « Moyen de règlement » : quatre tuiles, communes au règlement noté et à la facture libre. */
export function SettlementMethodField({
  value,
  onChange,
}: {
  value: SettlementMethod;
  onChange: (method: SettlementMethod) => void;
}) {
  const name = useId();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-semibold">{t.method}</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {SETTLEMENT_METHODS.map((m) => {
          const Icon = METHOD_ICONS[m];
          const checked = value === m;
          return (
            <label
              key={m}
              className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-card px-2 py-3 text-center text-[0.8125rem] font-semibold transition-colors has-focus-visible:outline-2 has-focus-visible:outline-primary ${
                checked
                  ? "border-2 border-primary bg-primary-soft text-primary-strong"
                  : "border border-border bg-surface hover:bg-background"
              }`}
            >
              <input
                type="radio"
                name={name}
                value={m}
                checked={checked}
                onChange={() => onChange(m)}
                className="sr-only"
              />
              <Icon aria-hidden="true" className="size-5" />
              {t.methods[m]}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

type RecordInput = { id: string; method: SettlementMethod; receivedOn: string; reference: string };
type RecordResult = { ok: true; numero: string | null } | { ok: false; error: string };

export function SettlementDrawer({
  chantierId = null,
  kind = null,
  heading = null,
  amountCents,
  clientName,
  amendmentId = null,
  onRecord,
  onClose,
}: {
  chantierId?: string | null;
  kind?: PaymentKind | null;
  /** Libellé de ce qui est réglé, à la place de l'étape (facture libre, lot 111 C2a). */
  heading?: string | null;
  amountCents: number | null;
  clientName: string | null;
  amendmentId?: string | null;
  /** Enregistrement, à la place d'une étape de chantier (facture libre). */
  onRecord?: (input: RecordInput) => Promise<RecordResult>;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  // Identifiant du règlement créé à l'ouverture : un second envoi ne crée rien de plus.
  const [id] = useState(() => crypto.randomUUID());
  const today = parisToday();
  const [method, setMethod] = useState<SettlementMethod>("virement");
  const [receivedOn, setReceivedOn] = useState(today);
  const [reference, setReference] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const dateError = settlementDateError(receivedOn, today);
  const cash = amountCents !== null && cashAboveAdvice(method, amountCents);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (dateError) {
      setError(t.dateErrors[dateError] ?? fr.errors.generic);
      return;
    }
    setError(null);
    startTransition(async () => {
      const result: RecordResult = onRecord
        ? await reachServer(onRecord({ id, method, receivedOn, reference }))
        : chantierId && kind
          ? await reachServer(
              recordSettlement({
                id,
                chantierId,
                kind,
                method,
                receivedOn,
                reference,
                ...(amendmentId ? { amendmentId } : {}),
              }),
            )
          : { ok: false, error: fr.errors.generic };
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setDone(t.done(result.numero));
      void queryClient.invalidateQueries({ queryKey: PRO_KEY });
    });
  };

  return (
    <Drawer open onClose={onClose} title={t.title} backLabel={t.cancel}>
      {done ? (
        <div className="flex flex-col gap-4">
          <Alert tone="success">{done}</Alert>
          <TextLink href={"/pro/factures" as AnyRoute}>{t.seeInvoices}</TextLink>
          <Button type="button" variant="outline" onClick={onClose}>
            {t.close}
          </Button>
        </div>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-3 rounded-card border-2 border-primary px-4 py-3">
            <span className="flex flex-col">
              <span className="font-semibold">{heading ?? (kind ? t.kinds[kind] : "")}</span>
              {clientName && (
                <span className="text-[0.8125rem] text-muted-foreground">{clientName}</span>
              )}
            </span>
            <span className="text-right font-display text-lg font-bold tabular-nums">
              {amountCents !== null ? (
                euros.format(amountCents / 100)
              ) : (
                <span className="text-sm font-medium text-muted-foreground">{t.amountPlanned}</span>
              )}
            </span>
          </div>
          <SettlementMethodField value={method} onChange={setMethod} />
          {cash && <Alert tone="info">{t.cashAdvice}</Alert>}
          <Field
            label={t.receivedOn}
            name="receivedOn"
            type="date"
            value={receivedOn}
            max={today}
            onChange={(e) => setReceivedOn(e.target.value)}
            required
          />
          <Field
            label={t.reference}
            name="reference"
            placeholder={t.referencePlaceholder}
            value={reference}
            maxLength={SETTLEMENT_REFERENCE_MAX_LENGTH}
            onChange={(e) => setReference(e.target.value)}
          />
          <Hint>{t.notice}</Hint>
          {error && <Alert tone="error">{error}</Alert>}
          <Button type="submit" size="lg" disabled={pending}>
            {!pending && <Check aria-hidden="true" className="size-4" />}
            {pending ? t.saving : t.submit}
          </Button>
        </form>
      )}
    </Drawer>
  );
}

/**
 * Réception notée par l'entreprise (chantiers du carnet, lot 111 C1) : date et réserves
 * éventuelles ; en « réserves à lever », la levée.
 */
export function ReceptionButton({
  chantierId,
  clientName,
  lift = false,
}: {
  chantierId: string;
  clientName: string;
  lift?: boolean;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const today = parisToday();
  const [receivedOn, setReceivedOn] = useState(today);
  const [reserves, setReserves] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const dateError = settlementDateError(receivedOn, today);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (dateError) {
      setError(t.dateErrors[dateError] ?? fr.errors.generic);
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await reachServer(
        recordReception({
          chantierId,
          receivedOn,
          reserves: lift ? undefined : reserves,
        }),
      );
      if (!result.ok) {
        setError(result.error);
        return;
      }
      setOpen(false);
      void queryClient.invalidateQueries({ queryKey: PRO_KEY });
    });
  };

  return (
    <>
      <Button type="button" size="sm" block={false} onClick={() => setOpen(true)}>
        <ClipboardCheck aria-hidden="true" className="size-4" />
        {lift ? tr.openLift : tr.open}
      </Button>
      {open && (
        <Drawer
          open
          onClose={() => setOpen(false)}
          title={lift ? tr.liftTitle : tr.title}
          backLabel={t.cancel}
        >
          <form onSubmit={submit} className="flex flex-col gap-5">
            <p className="text-[0.9375rem] text-muted-foreground">
              {lift ? tr.liftText : tr.text(clientName)}
            </p>
            <Field
              label={lift ? tr.liftDate : tr.date}
              name="receivedOn"
              type="date"
              value={receivedOn}
              max={today}
              onChange={(e) => setReceivedOn(e.target.value)}
              required
            />
            {!lift && (
              <label className="flex flex-col gap-2 text-sm font-semibold">
                {tr.reserves}
                <textarea
                  name="reserves"
                  rows={3}
                  maxLength={1000}
                  value={reserves}
                  placeholder={tr.reservesPlaceholder}
                  onChange={(e) => setReserves(e.target.value)}
                  className="w-full rounded-input border border-border bg-input px-4 py-3 text-[0.9375rem] font-normal"
                />
              </label>
            )}
            {error && <Alert tone="error">{error}</Alert>}
            <Button type="submit" size="lg" disabled={pending}>
              {pending ? t.saving : tr.submit}
            </Button>
          </form>
        </Drawer>
      )}
    </>
  );
}
