"use client";

import {
  AMENDMENT_MAX_EXTRA_DAYS,
  AMENDMENT_MAX_LINES,
  DEFAULT_UNIT,
  QUOTE_LINE_TYPES,
  QUOTE_UNITS,
  amendmentLineHtCents,
  amendmentLinesFromVoice,
  amendmentPayment,
  amendmentTotals,
  chantierTotalTtcCents,
  formatEurosInput,
  formatQuantity,
  isValidAmendmentDepositPercent,
  parseEuros,
  parseQuantity,
  type AmendmentDirection,
  type AmendmentLine,
  type AmendmentPaymentMode,
  type QuoteLineType,
  type QuoteUnit,
  type SignedQuoteLine,
  type VoiceLine,
} from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import {
  Building2,
  CreditCard,
  FileText,
  Minus,
  Mic,
  PenLine,
  Plus,
  Send,
  Undo2,
} from "lucide-react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type FormEvent,
  type ReactNode,
} from "react";
import { Drawer } from "@/components/drawer";
import {
  AmendmentDepositCard,
  AmendmentOverpaymentCard,
  AmendmentRefundCard,
} from "@/components/pro/amendment-money";
import { OnsiteSignButton, OnsiteSignDrawer } from "@/components/pro/onsite-signature";
import { QuoteDictation } from "@/components/pro/quote-dictation";
import {
  SheetChip,
  SheetColumns,
  SheetHeader,
  SheetPage,
  SheetRow,
  SheetSection,
} from "@/components/pro/sheet";
import { Alert, Button, Field, buttonClasses, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  signedEuros,
  type AmendmentCreditNote,
  type AmendmentDepositState,
  type AmendmentRefundState,
  type AmendmentStatus,
} from "@/lib/amendments/view";
import {
  cancelAmendment,
  deleteAmendment,
  saveAmendment,
  sendAmendment,
} from "@/lib/artisan/amendment-actions";
import { ficheKey } from "@/lib/artisan/fiche-queries";
import { formatDayMonth } from "@/lib/format";

const t = fr.pro.amendment;
const tq = fr.pro.quote;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);
const vatLabel = (bp: number) => `${(bp / 100).toLocaleString("fr-FR")} %`;
/** Enregistrement automatique après une seconde sans modification (comme le devis). */
const AUTOSAVE_MS = 1000;
const TONES = {
  brouillon: "neutral",
  envoye: "primary",
  signe: "success",
  refuse: "danger",
  annule: "neutral",
} as const;

type Keyed = AmendmentLine & { key: string };
type SaveState = "saved" | "dirty" | "saving" | "error";

let counter = 0;
const keyed = (line: AmendmentLine): Keyed => ({ ...line, key: `l${(counter += 1)}` });
const plain = (line: Keyed): AmendmentLine => {
  const { key, ...rest } = line;
  void key;
  return rest;
};

/** Signe d'une ligne selon son sens : la moins-value se lit en négatif. */
const signed = (direction: AmendmentDirection, cents: number) =>
  direction === "moins" ? -cents : cents;

/**
 * Écran d'un avenant (lot 112 F1, F-295, ADR 0488, maquette P112Avenant) : dictée, lignes en plus
 * et en moins, effet sur le planning, totaux et « le chantier, avant et après ». Brouillon
 * enregistré tout seul ; envoi, signature sur place et annulation réservés au patron (la base
 * refuse les autres). Calculs : @menao/core.
 */
export function AmendmentEditor({
  chantierId,
  amendmentId,
  status,
  number,
  quote,
  clientName,
  initialLines,
  initialExtraDays,
  initialTranscript,
  initialPayment,
  proposedDepositPercent,
  state,
  signedLines,
  rates,
  defaultVat,
  open,
  patron,
  contract,
}: {
  chantierId: string;
  amendmentId: string | null;
  status: AmendmentStatus;
  /** Numéro donné à l'envoi, ou numéro à venir pour le patron. */
  number: number | null;
  quote: { id: string; numero: string | null; signedAt: string | null };
  clientName: string | null;
  initialLines: AmendmentLine[];
  initialExtraDays: number;
  initialTranscript: string | null;
  /** Paiement de l'avenant (lot 112 F2) : ajouté au solde, ou acompte à la signature. */
  initialPayment: { mode: AmendmentPaymentMode; depositPercent: number | null };
  /** % d'acompte proposé : celui du devis signé. */
  proposedDepositPercent: number;
  /** Avenant envoyé ou signé, vu par le patron : acompte, avoirs de trop-perçu, remboursement. */
  state: {
    deposit: AmendmentDepositState | null;
    creditNotes: AmendmentCreditNote[];
    refund: AmendmentRefundState | null;
    /** Signé sur place chez un particulier : fin du délai sans paiement (L221-10). */
    onsiteUntil: string | null;
  } | null;
  /** Lignes du devis signé, dans l'ordre (dictée et « Reprendre une ligne »). */
  signedLines: SignedQuoteLine[];
  rates: readonly number[];
  defaultVat: number;
  /** Chantier entre la signature du devis et la réception. */
  open: boolean;
  /** Patron : envoi, signature sur place, annulation, argent du chantier. */
  patron: boolean;
  contract: {
    quoteTtcCents: number;
    signedAmendmentsTtcCents: number;
    beforeTtcCents: number;
    paidCents: number;
    balanceCents: number;
  };
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  // Fiche du chantier (bloc « Avenants ») relue au retour.
  const stale = useCallback(
    () => void queryClient.invalidateQueries({ queryKey: ficheKey("chantier", chantierId) }),
    [queryClient, chantierId],
  );
  const editable = status === "brouillon" && open;
  const [id, setId] = useState(amendmentId);
  const [lines, setLines] = useState<Keyed[]>(() => initialLines.map(keyed));
  const [extraDays, setExtraDays] = useState(initialExtraDays);
  const [dictation, setDictation] = useState<{ transcript: string; language: string | null }>({
    transcript: initialTranscript ?? "",
    language: null,
  });
  const [save, setSave] = useState<SaveState>("saved");
  const [error, setError] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<
    | null
    | { kind: "line"; index: number | null; direction: AmendmentDirection }
    | { kind: "take" }
    | { kind: "dictate" }
  >(null);
  const [onsite, setOnsite] = useState(false);
  const [pending, start] = useTransition();
  const [paymentMode, setPaymentMode] = useState<AmendmentPaymentMode>(initialPayment.mode);
  const [percentText, setPercentText] = useState(
    String(initialPayment.depositPercent ?? proposedDepositPercent),
  );
  const percent = Number(percentText);
  const percentValid = isValidAmendmentDepositPercent(percent);

  // Dernier état, lu par l'enregistrement (qui peut partir après d'autres modifications).
  const latest = useRef({ id, lines, extraDays, dictation, paymentMode, percent });
  useEffect(() => {
    latest.current = { ...latest.current, lines, extraDays, dictation, paymentMode, percent };
  }, [lines, extraDays, dictation, paymentMode, percent]);
  const queue = useRef<Promise<string | null>>(Promise.resolve(amendmentId));
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = useRef(false);

  const persist = useCallback((): Promise<string | null> => {
    if (timer.current) clearTimeout(timer.current);
    if (!dirty.current) return queue.current;
    dirty.current = false;
    queue.current = queue.current.then(async () => {
      const now = latest.current;
      setSave("saving");
      const result = await saveAmendment({
        id: now.id,
        chantierId,
        lines: now.lines.map(plain),
        extraDays: now.extraDays,
        transcript: now.dictation.transcript || null,
        language: now.dictation.language,
        // Pourcentage en cours de saisie (invalide) : paiement laissé tel quel.
        ...(now.paymentMode === "solde"
          ? { paymentMode: "solde" as const }
          : isValidAmendmentDepositPercent(now.percent)
            ? { paymentMode: "acompte" as const, depositPercent: now.percent }
            : {}),
      });
      if (!result.ok) {
        setSave("error");
        setError(result.error);
        return now.id;
      }
      setError(null);
      stale();
      if (!now.id) {
        latest.current.id = result.id;
        setId(result.id);
        // Le brouillon a son adresse : rechargée, la page le retrouve.
        window.history.replaceState(null, "", `/pro/chantiers/${chantierId}/avenants/${result.id}`);
      }
      setSave(dirty.current ? "dirty" : "saved");
      return result.id;
    });
    return queue.current;
  }, [chantierId, stale]);

  const touch = useCallback(() => {
    dirty.current = true;
    setSave("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void persist(), AUTOSAVE_MS);
  }, [persist]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const change = (next: Keyed[]) => {
    setLines(next.slice(0, AMENDMENT_MAX_LINES));
    touch();
  };

  const totals = amendmentTotals(lines);
  const after = chantierTotalTtcCents(contract.beforeTtcCents, [totals.totalTtcCents]);
  // Paiement (lot 112 F2) : jamais d'acompte sur un avenant nul ou en moins-value.
  const withDeposit = paymentMode === "acompte" && totals.totalTtcCents > 0;
  const split = amendmentPayment(totals.totalTtcCents, {
    mode: withDeposit ? "acompte" : "solde",
    depositPercent: percentValid ? percent : 0,
  });
  const balanceAfter = Math.max(0, contract.balanceCents + split.toBalanceCents);
  // Trop-perçu prévu (pas encore signé) : la moins-value dépasse ce qui reste à facturer.
  const excessCents =
    status === "signe" ? 0 : Math.max(0, -(contract.balanceCents + totals.totalTtcCents));
  const client = clientName ?? t.yourClient;
  const title = number ? t.numbered(number) : t.title;
  const signedOn = quote.signedAt ? formatDayMonth(quote.signedAt) : null;
  const saveLabel =
    save === "saving" || save === "dirty"
      ? t.saveState.saving
      : save === "error"
        ? t.saveState.error
        : t.saveState.saved;

  function act(fn: (amendmentId: string) => Promise<{ ok: true } | { ok: false; error: string }>) {
    setError(null);
    start(async () => {
      const current = await persist();
      if (!current) return;
      const result = await fn(current);
      if (!result.ok) return setError(result.error);
      stale();
      router.refresh();
    });
  }

  const send = () => act((current) => sendAmendment(current, chantierId));
  // Signature sur place d'un brouillon : envoyé d'abord (numéro, document figé), puis signé.
  const signOnSite = () =>
    act(async (current) => {
      const result = await sendAmendment(current, chantierId);
      if (result.ok) setOnsite(true);
      return result;
    });
  const cancel = () => act((current) => cancelAmendment(current, chantierId));
  const remove = () => {
    setError(null);
    start(async () => {
      if (timer.current) clearTimeout(timer.current);
      dirty.current = false;
      const current = await queue.current;
      if (!current) return router.push(`/pro/chantiers/${chantierId}` as Route);
      const result = await deleteAmendment(current, chantierId);
      if (!result.ok) return setError(result.error);
      stale();
      router.push(`/pro/chantiers/${chantierId}` as Route);
    });
  };

  const applyDictation = (
    voice: VoiceLine[],
    removes: number[],
    said: { transcript: string; language: string | null },
  ) => {
    const added = amendmentLinesFromVoice(signedLines, voice, removes).map(keyed);
    setDictation(said);
    setDrawer(null);
    change([...lines, ...added]);
  };

  const editing =
    drawer?.kind === "line" && drawer.index !== null ? (lines[drawer.index] ?? null) : null;

  return (
    <SheetPage>
      <SheetHeader
        backHref={`/pro/chantiers/${chantierId}`}
        backLabel={t.back}
        chips={<SheetChip tone={TONES[status]}>{t.statuses[status]}</SheetChip>}
        title={title}
        meta={
          <>
            {t.toQuote(quote.numero, signedOn)}
            {status === "brouillon" && editable && <> · {saveLabel}</>}
          </>
        }
        aside={
          patron && open && (status === "brouillon" || status === "envoye") ? (
            <div className="flex flex-wrap gap-2">
              {status === "brouillon" ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    block={false}
                    onClick={signOnSite}
                    disabled={pending || lines.length === 0}
                  >
                    <PenLine aria-hidden="true" className="size-4" />
                    {t.onsite.open}
                  </Button>
                  <Button
                    type="button"
                    block={false}
                    onClick={send}
                    disabled={pending || lines.length === 0}
                  >
                    <Send aria-hidden="true" className="size-4" />
                    {pending ? t.sending : t.send(client)}
                  </Button>
                </>
              ) : (
                id && <OnsiteSignButton amendmentId={id} label={t.onsite.open} block={false} />
              )}
            </div>
          ) : undefined
        }
      />
      {(status === "brouillon" || status === "envoye") && <Alert tone="info">{t.notStarted}</Alert>}
      {error && <Alert tone="error">{error}</Alert>}
      <div className="pb-6 lg:pb-0">
        <SheetColumns
          main={
            <>
              {dictation.transcript && (
                <section className="flex flex-col gap-3 rounded-card bg-primary-soft p-5 sm:p-6">
                  <span className="text-[0.8125rem] font-bold tracking-[0.04em] text-primary-strong uppercase">
                    {t.dictated}
                  </span>
                  <p className="text-[0.9375rem] italic">« {dictation.transcript.trim()} »</p>
                  {editable && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      block={false}
                      className="self-start"
                      onClick={() => setDrawer({ kind: "dictate" })}
                    >
                      <Mic aria-hidden="true" className="size-4" />
                      {t.redictate}
                    </Button>
                  )}
                </section>
              )}
              <SheetSection id="avenant-lignes" title={t.lines}>
                {lines.length > 0 && (
                  <div className="-mx-1 overflow-x-auto">
                    <table className="w-full min-w-[34rem] text-sm">
                      <thead>
                        <tr className="text-left text-xs text-muted-foreground">
                          <th scope="col" className="px-1 pb-2 font-semibold">
                            {t.columns.type}
                          </th>
                          <th scope="col" className="px-1 pb-2 font-semibold">
                            {t.columns.designation}
                          </th>
                          <th scope="col" className="px-1 pb-2 text-right font-semibold">
                            {t.columns.quantity}
                          </th>
                          <th scope="col" className="px-1 pb-2 text-right font-semibold">
                            {t.columns.unitPrice}
                          </th>
                          <th scope="col" className="px-1 pb-2 text-right font-semibold">
                            {t.columns.total}
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {lines.map((line, index) => {
                          const minus = line.direction === "moins";
                          return (
                            <tr key={line.key} className="border-t border-border align-top">
                              <td className="px-1 py-2.5">
                                <SheetChip tone={minus ? "danger" : "success"}>
                                  {t.directions[line.direction]}
                                </SheetChip>
                              </td>
                              <td className="px-1 py-2.5 font-medium">
                                {editable ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDrawer({
                                        kind: "line",
                                        index,
                                        direction: line.direction,
                                      })
                                    }
                                    aria-label={t.editLine(line.designation)}
                                    className="text-left hover:text-primary-strong hover:underline"
                                  >
                                    {line.designation}
                                  </button>
                                ) : (
                                  line.designation
                                )}
                              </td>
                              <td className="px-1 py-2.5 text-right whitespace-nowrap tabular-nums">
                                {minus ? "−" : "+"}
                                {formatQuantity(line.quantityMilli)} {tq.unitsShort[line.unit]}
                              </td>
                              <td className="px-1 py-2.5 text-right whitespace-nowrap tabular-nums">
                                {money(line.unitPriceHtCents)}
                              </td>
                              <td
                                className={`px-1 py-2.5 text-right font-semibold whitespace-nowrap tabular-nums ${
                                  minus ? "text-danger" : "text-success"
                                }`}
                              >
                                {signedEuros(signed(line.direction, amendmentLineHtCents(line)))}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
                {editable && (
                  <div className="flex flex-wrap gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      block={false}
                      disabled={lines.length >= AMENDMENT_MAX_LINES}
                      onClick={() => setDrawer({ kind: "line", index: null, direction: "plus" })}
                    >
                      <Plus aria-hidden="true" className="size-4" />
                      {t.addPlus}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      block={false}
                      disabled={lines.length >= AMENDMENT_MAX_LINES}
                      onClick={() => setDrawer({ kind: "line", index: null, direction: "moins" })}
                    >
                      <Minus aria-hidden="true" className="size-4" />
                      {t.addMinus}
                    </Button>
                    {signedLines.length > 0 && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        block={false}
                        disabled={lines.length >= AMENDMENT_MAX_LINES}
                        onClick={() => setDrawer({ kind: "take" })}
                      >
                        <Undo2 aria-hidden="true" className="size-4" />
                        {t.takeLine}
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      block={false}
                      disabled={lines.length >= AMENDMENT_MAX_LINES}
                      onClick={() => setDrawer({ kind: "dictate" })}
                    >
                      <Mic aria-hidden="true" className="size-4" />
                      {t.dictate}
                    </Button>
                  </div>
                )}
              </SheetSection>
              <PlanningCard
                days={extraDays}
                editable={editable}
                onChange={(days) => {
                  setExtraDays(days);
                  touch();
                }}
              />
            </>
          }
          aside={
            <>
              {totals.totalTtcCents > 0 && (
                <PaymentCard
                  editable={editable}
                  mode={paymentMode}
                  percentText={percentText}
                  percentValid={percentValid}
                  split={split}
                  onMode={(mode) => {
                    setPaymentMode(mode);
                    touch();
                  }}
                  onPercent={(value) => {
                    setPercentText(value);
                    touch();
                  }}
                />
              )}
              {withDeposit && status === "brouillon" && <HowPaysCard client={client} />}
              {state?.deposit && (
                <AmendmentDepositCard
                  chantierId={chantierId}
                  amendmentId={id ?? ""}
                  number={number}
                  percent={initialPayment.depositPercent}
                  deposit={state.deposit}
                  onsiteUntil={state.onsiteUntil}
                  clientName={clientName}
                />
              )}
              {patron && (excessCents > 0 || (state && state.creditNotes.length > 0)) && (
                <AmendmentOverpaymentCard
                  number={number}
                  totalTtcCents={totals.totalTtcCents}
                  restBeforeCents={
                    state && state.creditNotes.length > 0
                      ? -totals.totalTtcCents -
                        state.creditNotes.reduce((sum, n) => sum + n.amountCents, 0)
                      : contract.balanceCents
                  }
                  excessCents={
                    state && state.creditNotes.length > 0
                      ? state.creditNotes.reduce((sum, n) => sum + n.amountCents, 0)
                      : excessCents
                  }
                  creditNotes={state?.creditNotes ?? []}
                />
              )}
              {patron && state?.refund && (
                <AmendmentRefundCard
                  chantierId={chantierId}
                  client={client}
                  refund={state.refund}
                  creditNotes={state.creditNotes}
                />
              )}
              <SheetSection id="avenant-totaux" title={t.totals.title}>
                <dl>
                  <SheetRow label={t.totals.plus}>{money(totals.plusHtCents)}</SheetRow>
                  <SheetRow label={t.totals.minus}>
                    {totals.moinsHtCents ? signedEuros(-totals.moinsHtCents) : money(0)}
                  </SheetRow>
                  <SheetRow label={t.totals.ht}>{signedEuros(totals.totalHtCents)}</SheetRow>
                  {totals.vat.map((v) => (
                    <SheetRow key={v.rateBp} label={`${t.totals.tva} ${vatLabel(v.rateBp)}`}>
                      {signedEuros(v.tvaCents)}
                    </SheetRow>
                  ))}
                  <SheetRow label={t.totals.ttc}>
                    <span className="text-base">{signedEuros(totals.totalTtcCents)}</span>
                  </SheetRow>
                </dl>
              </SheetSection>
              {patron && (
                <SheetSection id="avenant-chantier" title={t.contract.title}>
                  <dl>
                    <SheetRow label={t.contract.quote}>{money(contract.quoteTtcCents)}</SheetRow>
                    {contract.signedAmendmentsTtcCents !== 0 && (
                      <SheetRow label={t.contract.signedAmendments}>
                        {signedEuros(contract.signedAmendmentsTtcCents)}
                      </SheetRow>
                    )}
                    <SheetRow label={t.contract.amendment}>
                      {signedEuros(totals.totalTtcCents)}
                    </SheetRow>
                    <SheetRow label={t.contract.after}>{money(after)}</SheetRow>
                    <SheetRow label={t.contract.paid}>{money(contract.paidCents)}</SheetRow>
                    <SheetRow label={t.contract.payment}>
                      {withDeposit && percentValid
                        ? t.contract.deposit(percent)
                        : t.contract.toBalance}
                    </SheetRow>
                    {/* Avenant signé (F-297) : le solde actuel du chantier, sans « avant → après ». */}
                    <SheetRow label={t.contract.balance}>
                      {status === "signe"
                        ? money(contract.balanceCents)
                        : `${money(contract.balanceCents)} → ${money(balanceAfter)}`}
                    </SheetRow>
                  </dl>
                </SheetSection>
              )}
              {id && status !== "brouillon" && (
                <a
                  href={`/devis/${quote.id}/avenants/${id}/pdf`}
                  target="_blank"
                  rel="noopener"
                  className={`${buttonClasses({ variant: "outline", block: false })} self-start`}
                >
                  <FileText aria-hidden="true" className="size-4" />
                  {t.readPdf}
                </a>
              )}
              {patron && open && status === "envoye" && (
                <Button
                  type="button"
                  variant="danger-text"
                  block={false}
                  className="self-start"
                  onClick={cancel}
                  disabled={pending}
                >
                  {pending ? t.cancelling : t.cancel}
                </Button>
              )}
              {status === "brouillon" && (id || lines.length > 0) && (
                <Button
                  type="button"
                  variant="danger-text"
                  block={false}
                  className="self-start"
                  onClick={remove}
                  disabled={pending}
                >
                  {pending ? t.removing : t.remove}
                </Button>
              )}
            </>
          }
        />
      </div>

      <Drawer
        open={drawer?.kind === "line"}
        onClose={() => setDrawer(null)}
        title={
          editing
            ? t.lineForm.edit
            : drawer?.kind === "line" && drawer.direction === "moins"
              ? t.lineForm.addMinus
              : t.lineForm.addPlus
        }
        backLabel={t.lineForm.back}
      >
        {drawer?.kind === "line" && (
          <LineForm
            key={editing?.key ?? `nouvelle-${drawer.direction}`}
            initial={editing}
            direction={drawer.direction}
            rates={rates}
            defaultVat={defaultVat}
            onSubmit={(line) => {
              const index = drawer.index;
              setDrawer(null);
              if (index === null) change([...lines, keyed(line)]);
              else change(lines.map((l, i) => (i === index ? { ...line, key: l.key } : l)));
            }}
            onDelete={
              drawer.index === null
                ? undefined
                : () => {
                    const index = drawer.index;
                    setDrawer(null);
                    change(lines.filter((_, i) => i !== index));
                  }
            }
          />
        )}
      </Drawer>
      <Drawer
        open={drawer?.kind === "take"}
        onClose={() => setDrawer(null)}
        title={t.take.title}
        backLabel={t.take.back}
      >
        {drawer?.kind === "take" && (
          <TakeLine
            signedLines={signedLines}
            onLines={(added) => {
              setDrawer(null);
              change([...lines, ...added.map(keyed)]);
            }}
          />
        )}
      </Drawer>
      <Drawer
        open={drawer?.kind === "dictate"}
        onClose={() => setDrawer(null)}
        title={t.dictationTitle}
        backLabel={t.dictationBack}
      >
        {drawer?.kind === "dictate" && (
          <QuoteDictation
            chantierId={chantierId}
            savedTranscript={null}
            defaultVatBp={defaultVat}
            existing={signedLines}
            onLines={applyDictation}
            context="avenant"
          />
        )}
      </Drawer>
      {onsite && id && <OnsiteSignDrawer amendmentId={id} onClose={() => setOnsite(false)} />}
    </SheetPage>
  );
}

/**
 * « Paiement de l'avenant » (lot 112 F2, maquette P112F2Acompte) : ajouté au solde (par défaut) ou
 * acompte à la signature (% proposé : celui du devis), aperçu calculé par @menao/core.
 */
function PaymentCard({
  editable,
  mode,
  percentText,
  percentValid,
  split,
  onMode,
  onPercent,
}: {
  editable: boolean;
  mode: AmendmentPaymentMode;
  percentText: string;
  percentValid: boolean;
  split: { depositCents: number; toBalanceCents: number };
  onMode: (mode: AmendmentPaymentMode) => void;
  onPercent: (value: string) => void;
}) {
  const tp = t.payment;
  const name = useId();
  const percentId = useId();
  const option = (value: AmendmentPaymentMode, title: string, hint: string, extra?: ReactNode) => {
    const checked = mode === value;
    return (
      <div
        className={`flex flex-col gap-2.5 rounded-card px-3.5 py-3 ${
          checked ? "border-2 border-primary bg-primary-soft" : "border border-border"
        }`}
      >
        <label className="flex cursor-pointer items-start gap-2.5 text-sm has-disabled:cursor-default">
          <input
            type="radio"
            name={name}
            value={value}
            checked={checked}
            disabled={!editable}
            onChange={() => onMode(value)}
            className="mt-0.5 size-[1.125rem] shrink-0 accent-primary"
          />
          <span className="flex flex-col">
            <span className="font-semibold">{title}</span>
            <span className="text-label">{hint}</span>
          </span>
        </label>
        {extra}
      </div>
    );
  };
  // Avenant envoyé ou signé (F-297) : lecture seule, « Acompte 30 % » ou « Ajouté au solde » et
  // les deux montants, sans choix ni champ.
  if (!editable) {
    const percent = Number.parseInt(percentText, 10);
    return (
      <SheetSection id="avenant-paiement" title={tp.title}>
        <p className="text-sm font-semibold">
          {mode === "acompte" && percentValid ? t.contract.deposit(percent) : t.contract.toBalance}
        </p>
        <dl>
          <SheetRow label={tp.atSignature}>{money(split.depositCents)}</SheetRow>
          <SheetRow label={tp.toBalance}>{money(split.toBalanceCents)}</SheetRow>
        </dl>
      </SheetSection>
    );
  }
  return (
    <SheetSection id="avenant-paiement" title={tp.title}>
      <div role="radiogroup" aria-label={tp.title} className="flex flex-col gap-2.5">
        {(editable || mode === "solde") && option("solde", tp.solde, tp.soldeHint)}
        {(editable || mode === "acompte") &&
          option(
            "acompte",
            tp.acompte,
            tp.acompteHint,
            mode === "acompte" ? (
              <div className="flex items-center gap-3 pl-7">
                <label htmlFor={percentId} className="sr-only">
                  {tp.percent}
                </label>
                <span className="flex items-center gap-1 text-sm font-semibold">
                  <input
                    id={percentId}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={99}
                    value={percentText}
                    readOnly={!editable}
                    aria-invalid={percentValid ? undefined : true}
                    onChange={(e) => onPercent(e.target.value)}
                    className={`${inputClasses} !min-h-10 w-[4.5rem] !px-2 text-right tabular-nums`}
                  />
                  %
                </span>
                {editable && <span className="text-xs text-muted-foreground">{tp.proposed}</span>}
              </div>
            ) : undefined,
          )}
      </div>
      {mode === "acompte" && !percentValid && (
        <p className="text-sm text-danger">{tp.percentError}</p>
      )}
      <dl>
        <SheetRow label={tp.atSignature}>{money(split.depositCents)}</SheetRow>
        <SheetRow label={tp.toBalance}>{money(split.toBalanceCents)}</SheetRow>
      </dl>
    </SheetSection>
  );
}

/** « Comment <client> paie » : mêmes moyens que l'acompte du devis (maquette P112F2Acompte). */
function HowPaysCard({ client }: { client: string }) {
  const th = t.howPays;
  return (
    <SheetSection id="avenant-comment-payer" title={th.title(client)}>
      <ul className="flex flex-col gap-2.5 text-sm">
        <li className="flex items-start gap-2.5">
          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-success-soft text-success">
            <CreditCard aria-hidden="true" className="size-4" />
          </span>
          {th.card}
        </li>
        <li className="flex items-start gap-2.5">
          <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-strong">
            <Building2 aria-hidden="true" className="size-4" />
          </span>
          {th.noted}
        </li>
      </ul>
      <p className="text-xs text-muted-foreground">{th.same}</p>
    </SheetSection>
  );
}

/** « Effet sur le planning » : jours ouvrés en plus ou en moins, appliqués à la signature. */
function PlanningCard({
  days,
  editable,
  onChange,
}: {
  days: number;
  editable: boolean;
  onChange: (days: number) => void;
}) {
  const set = (value: number) =>
    onChange(Math.max(-AMENDMENT_MAX_EXTRA_DAYS, Math.min(AMENDMENT_MAX_EXTRA_DAYS, value)));
  return (
    <SheetSection id="avenant-planning" title={t.planning}>
      <div className="flex items-center gap-3">
        {editable && (
          <button
            type="button"
            onClick={() => set(days - 1)}
            aria-label={t.fewerDays}
            className={buttonClasses({ variant: "outline", size: "sm", block: false })}
          >
            <Minus aria-hidden="true" className="size-4" />
          </button>
        )}
        <span aria-live="polite" className="min-w-32 text-center text-base font-semibold">
          {t.days(days)}
        </span>
        {editable && (
          <button
            type="button"
            onClick={() => set(days + 1)}
            aria-label={t.moreDays}
            className={buttonClasses({ variant: "outline", size: "sm", block: false })}
          >
            <Plus aria-hidden="true" className="size-4" />
          </button>
        )}
      </div>
      {editable && <p className="text-xs text-muted-foreground">{t.planningHint}</p>}
    </SheetSection>
  );
}

/** Ligne saisie à la main : sens, type, désignation, quantité, prix, TVA. */
function LineForm({
  initial,
  direction: initialDirection,
  rates,
  defaultVat,
  onSubmit,
  onDelete,
}: {
  initial: AmendmentLine | null;
  direction: AmendmentDirection;
  rates: readonly number[];
  defaultVat: number;
  onSubmit: (line: AmendmentLine) => void;
  onDelete?: () => void;
}) {
  const id = useId();
  const [direction, setDirection] = useState<AmendmentDirection>(
    initial?.direction ?? initialDirection,
  );
  const [type, setType] = useState<QuoteLineType>(initial?.type ?? "materiel");
  const [designation, setDesignation] = useState(initial?.designation ?? "");
  const [quantity, setQuantity] = useState(initial ? formatQuantity(initial.quantityMilli) : "1");
  const [unit, setUnit] = useState<QuoteUnit>(initial?.unit ?? DEFAULT_UNIT.materiel);
  const [price, setPrice] = useState(initial ? formatEurosInput(initial.unitPriceHtCents) : "");
  const [vat, setVat] = useState(
    initial && rates.includes(initial.vatRateBp) ? initial.vatRateBp : defaultVat,
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const f = t.lineForm;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const quantityMilli = parseQuantity(quantity);
    const unitPriceHtCents = price.trim() === "" ? 0 : parseEuros(price);
    const next: Record<string, string> = {};
    if (!designation.trim()) next.designation = f.designationError;
    if (quantityMilli === null) next.quantity = f.quantityError;
    if (unitPriceHtCents === null) next.price = f.priceError;
    setErrors(next);
    if (Object.keys(next).length || quantityMilli === null || unitPriceHtCents === null) return;
    onSubmit({
      direction,
      type,
      designation: designation.trim().slice(0, 200),
      description: initial?.description ?? null,
      quantityMilli,
      unit,
      unitPriceHtCents,
      vatRateBp: vat,
      quoteLineId: initial?.quoteLineId ?? null,
    });
  };

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <Segmented
        label={f.direction}
        options={(["plus", "moins"] as const).map((value) => ({
          value,
          label: t.directions[value],
        }))}
        value={direction}
        onChange={setDirection}
      />
      <Segmented
        label={tq.lineType}
        options={QUOTE_LINE_TYPES.map((value) => ({ value, label: tq.types[value] }))}
        value={type}
        onChange={(value) => {
          setType(value);
          if (!initial) setUnit(DEFAULT_UNIT[value]);
        }}
      />
      <Field
        label={tq.designation}
        name="designation"
        id={`${id}-designation`}
        value={designation}
        maxLength={200}
        onChange={(e) => setDesignation(e.target.value)}
        errors={errors.designation ? [errors.designation] : undefined}
      />
      <div className="grid grid-cols-2 gap-3">
        <Field
          label={tq.quantity}
          name="quantity"
          id={`${id}-quantity`}
          inputMode="decimal"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          errors={errors.quantity ? [errors.quantity] : undefined}
        />
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={`${id}-unit`}
            className="text-sm font-medium in-[.app-nette]:font-semibold"
          >
            {tq.unit}
          </label>
          <select
            id={`${id}-unit`}
            value={unit}
            onChange={(e) => setUnit(e.target.value as QuoteUnit)}
            className={inputClasses}
          >
            {QUOTE_UNITS.map((u) => (
              <option key={u} value={u}>
                {tq.units[u]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field
          label={tq.unitPrice}
          name="price"
          id={`${id}-price`}
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          errors={errors.price ? [errors.price] : undefined}
        />
        {rates.length > 1 && (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={`${id}-vat`}
              className="text-sm font-medium in-[.app-nette]:font-semibold"
            >
              {tq.vat}
            </label>
            <select
              id={`${id}-vat`}
              value={vat}
              onChange={(e) => setVat(Number(e.target.value))}
              className={inputClasses}
            >
              {rates.map((rate) => (
                <option key={rate} value={rate}>
                  {vatLabel(rate)}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
      <Button type="submit" size="lg">
        {f.save}
      </Button>
      {onDelete && (
        <Button type="button" variant="danger-text" onClick={onDelete}>
          {f.delete}
        </Button>
      )}
    </form>
  );
}

/**
 * « Reprendre une ligne » : une ligne du devis signé retirée (moins-value complète) ou à une
 * nouvelle quantité (la différence au prix du devis), par le calcul du cœur.
 */
function TakeLine({
  signedLines,
  onLines,
}: {
  signedLines: SignedQuoteLine[];
  onLines: (lines: AmendmentLine[]) => void;
}) {
  const id = useId();
  const [index, setIndex] = useState<number | null>(null);
  const [quantity, setQuantity] = useState("");
  const [error, setError] = useState<string | null>(null);
  const line = index === null ? null : signedLines[index];

  if (!line || index === null) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted-foreground">{t.take.intro}</p>
        <ul className="flex flex-col">
          {signedLines.map((l, i) => (
            <li key={l.id} className="border-t border-border first:border-t-0">
              <button
                type="button"
                onClick={() => {
                  setIndex(i);
                  setQuantity(formatQuantity(l.quantityMilli));
                }}
                className="flex w-full items-center gap-3 py-3 text-left text-sm hover:text-primary-strong"
              >
                <span className="min-w-0 flex-1 font-medium">{l.designation}</span>
                <span className="whitespace-nowrap text-muted-foreground tabular-nums">
                  {formatQuantity(l.quantityMilli)} {tq.unitsShort[l.unit]} ×{" "}
                  {money(l.unitPriceHtCents)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  const changeQuantity = () => {
    const quantityMilli = parseQuantity(quantity);
    if (quantityMilli === null) return setError(t.lineForm.quantityError);
    if (quantityMilli === line.quantityMilli) return setError(t.take.same);
    onLines(
      amendmentLinesFromVoice(
        signedLines,
        [
          {
            type: line.type,
            designation: line.designation,
            description: "",
            quantityMilli,
            unit: line.unit,
            unitPriceHtCents: line.unitPriceHtCents,
            vatRateBp: line.vatRateBp,
            replaces: index,
            keepPrice: true,
            keepVat: true,
          },
        ],
        [],
      ),
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1 rounded-card border border-border px-4 py-3">
        <span className="font-semibold">{line.designation}</span>
        <span className="text-sm text-muted-foreground tabular-nums">
          {formatQuantity(line.quantityMilli)} {tq.unitsShort[line.unit]} ×{" "}
          {money(line.unitPriceHtCents)}
        </span>
      </div>
      <Field
        label={`${t.take.newQuantity} (${tq.unitsShort[line.unit]})`}
        name="quantity"
        id={`${id}-quantity`}
        inputMode="decimal"
        value={quantity}
        onChange={(e) => setQuantity(e.target.value)}
        errors={error ? [error] : undefined}
      />
      <Button type="button" size="lg" onClick={changeQuantity}>
        {t.take.change}
      </Button>
      <Button
        type="button"
        variant="outline"
        size="lg"
        onClick={() => onLines(amendmentLinesFromVoice(signedLines, [], [index]))}
      >
        {t.take.removeLine}
      </Button>
      <Button type="button" variant="ghost" onClick={() => setIndex(null)}>
        {t.take.other}
      </Button>
    </div>
  );
}

function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-pill bg-background p-1">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className="min-h-8 flex-1 rounded-pill px-3 text-xs font-medium whitespace-nowrap text-muted-foreground hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none aria-pressed:bg-surface aria-pressed:text-primary-strong aria-pressed:shadow-card"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
