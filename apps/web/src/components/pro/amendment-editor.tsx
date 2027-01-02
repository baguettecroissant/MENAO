"use client";

import {
  AMENDMENT_SEND_STATEMENT,
  AMENDMENT_MAX_EXTRA_DAYS,
  AMENDMENT_MAX_LINES,
  amendmentLinesFromVoice,
  amendmentPayment,
  amendmentTotals,
  chantierTotalTtcCents,
  formatQuantity,
  isValidAmendmentDepositPercent,
  parseQuantity,
  type AmendmentDirection,
  type AmendmentLine,
  type AmendmentPaymentMode,
  type SignedQuoteLine,
  type VoiceLine,
} from "@menao/core";
import { messages, type QuoteLineInput } from "@menao/validation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Building2, CreditCard, FileText, Mic, Minus, PenLine, Plus, Send } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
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
import { flushSync } from "react-dom";
import { Drawer } from "@/components/drawer";
import {
  AmendmentLinesCard,
  type KeyedAmendmentLine,
  type OpenedAmendmentLine,
} from "@/components/pro/amendment-lines-card";
import {
  AmendmentDepositCard,
  AmendmentOverpaymentCard,
  AmendmentRefundCard,
} from "@/components/pro/amendment-money";
import { OnsiteSignButton, OnsiteSignDrawer } from "@/components/pro/onsite-signature";
import { QuoteDictation } from "@/components/pro/quote-dictation";
import type { AfterLine, LineFormHandle } from "@/components/pro/quote-line-form";
import { type QuoteNotice, QuoteToast, money, vatLabel } from "@/components/pro/quote-ui";
import { SendStatement } from "@/components/pro/send-statement";
import { useQuoteShelf } from "@/components/pro/use-menao-catalogue";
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
import { NO_ARTICLES, quoteArticlesQuery } from "@/lib/artisan/quote-articles-query";
import { formatDayMonth } from "@/lib/format";
import { RETRY_MS, reachServer } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.amendment;
const tq = fr.pro.quote;
/** Enregistrement automatique après une seconde sans modification (comme le devis). */
const AUTOSAVE_MS = 1000;
const TONES = {
  brouillon: "neutral",
  envoye: "primary",
  signe: "success",
  refuse: "danger",
  annule: "neutral",
} as const;

type SaveState = "saved" | "dirty" | "saving" | "error";

let counter = 0;
const keyed = (line: AmendmentLine): KeyedAmendmentLine => ({ ...line, key: `l${(counter += 1)}` });
const plain = (line: KeyedAmendmentLine): AmendmentLine => {
  const { key, ...rest } = line;
  void key;
  return rest;
};

type KeptAmendment = {
  /** `updatedAt` de la page d'où partait la saisie. */
  base: string | null;
  lines: KeyedAmendmentLine[];
  extraDays: number;
  dictation: { transcript: string; language: string | null };
  paymentMode: AmendmentPaymentMode;
  percent: number | null;
};

/**
 * Dernier enregistrement de chaque avenant pendant la visite (F-377). La page vient du serveur et
 * le navigateur en garde une copie (retour arrière, trente secondes de cache) : sans ce rappel,
 * l'avenant rouvert montrerait ses lignes d'avant et les réenregistrerait par-dessus, ou, tout
 * neuf, repartirait vide et créerait un second brouillon.
 */
const keptAmendments = new Map<string, KeptAmendment>();

/** Rappel à reprendre ; une page lue après l'enregistrement (autre `updatedAt`) l'emporte. */
function keptAmendment(
  amendmentId: string | null,
  updatedAt: string | null,
): (KeptAmendment & { id: string }) | null {
  if (typeof window === "undefined") return null;
  // Nouvel avenant : son identifiant n'est que dans l'adresse.
  const id = amendmentId ?? window.location.pathname.split("/").at(-1) ?? "";
  const kept = keptAmendments.get(id);
  return kept && kept.base === updatedAt ? { ...kept, id } : null;
}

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
  drafts,
  updatedAt,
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
  /** Brouillons du chantier à l'ouverture : un envoi sans réponse n'en crée pas un second. */
  drafts: string[];
  /** Dernière modification de l'avenant lue avec la page ; null : pas encore enregistré. */
  updatedAt: string | null;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  // Fiche du chantier (bloc « Avenants ») relue au retour.
  const stale = useCallback(
    () => void queryClient.invalidateQueries({ queryKey: ficheKey("chantier", chantierId) }),
    [queryClient, chantierId],
  );
  const editable = status === "brouillon" && open;
  // Page gardée par le navigateur, plus ancienne que le dernier enregistrement : on repart de lui.
  const [kept] = useState(() => keptAmendment(amendmentId, updatedAt));
  const [id, setId] = useState(kept?.id ?? amendmentId);
  const [lines, setLines] = useState<KeyedAmendmentLine[]>(
    () => kept?.lines ?? initialLines.map(keyed),
  );
  const [extraDays, setExtraDays] = useState(kept?.extraDays ?? initialExtraDays);
  /** Texte en cours dans le tiroir de la dictée, gardé s'il se ferme avant d'être appliqué. */
  const [spoken, setSpoken] = useState("");
  const [dictation, setDictation] = useState<{ transcript: string; language: string | null }>(
    kept?.dictation ?? { transcript: initialTranscript ?? "", language: null },
  );
  const [save, setSave] = useState<SaveState>("saved");
  const [error, setError] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<"take" | "dictate" | null>(null);
  const [opened, setOpened] = useState<OpenedAmendmentLine | null>(null);
  const formHandle = useRef<LineFormHandle>(null);
  const openings = useRef(0);
  const [notice, setNotice] = useState<QuoteNotice | null>(null);
  // Articles déjà chiffrés (bibliothèque et anciens devis), proposés pendant la saisie (F-377).
  const { data: articles = NO_ARTICLES } = useQuery({ ...quoteArticlesQuery, enabled: editable });
  const menao = useQuoteShelf(articles.menao);
  const [onsite, setOnsite] = useState(false);
  const [pending, start] = useTransition();
  const [paymentMode, setPaymentMode] = useState<AmendmentPaymentMode>(
    kept?.paymentMode ?? initialPayment.mode,
  );
  const [percentText, setPercentText] = useState(
    String(kept?.percent ?? initialPayment.depositPercent ?? proposedDepositPercent),
  );
  const percent = Number(percentText);
  const percentValid = isValidAmendmentDepositPercent(percent);

  // « J'ai vérifié cet avenant » (F-504) : la case vaut pour ce qui est à l'écran ; une ligne, un prix
  // ou un acompte changé ensuite la décoche.
  const content = JSON.stringify([lines.map(plain), extraDays, paymentMode, percentText]);
  const [verifiedContent, setVerifiedContent] = useState<string | null>(null);
  const [verifyAsked, setVerifyAsked] = useState(false);
  const verifyBox = useRef<HTMLInputElement>(null);
  const verified = verifiedContent === content;
  const verifiedNow = useRef(false);
  useEffect(() => {
    verifiedNow.current = verified;
  }, [verified]);

  // Dernier état, lu par l'enregistrement (qui peut partir après d'autres modifications).
  const latest = useRef({ id, lines, extraDays, dictation, paymentMode, percent });
  useEffect(() => {
    latest.current = { ...latest.current, lines, extraDays, dictation, paymentMode, percent };
  }, [lines, extraDays, dictation, paymentMode, percent]);
  /** Enregistrements l'un après l'autre ; rend l'identifiant, ou null si le dernier a échoué. */
  const queue = useRef<Promise<string | null>>(Promise.resolve(id));
  /** Premier envoi resté sans réponse : le brouillon existe peut-être déjà en base. */
  const unanswered = useRef(false);
  const [otherDrafts] = useState(drafts);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = useRef(false);
  /** Écran encore ouvert, et enregistrement à relancer quand le réseau a manqué. */
  const shown = useRef(true);
  const again = useRef<() => Promise<string | null>>(async () => null);

  const persist = useCallback((): Promise<string | null> => {
    if (timer.current) clearTimeout(timer.current);
    if (!dirty.current) return queue.current;
    dirty.current = false;
    queue.current = queue.current.then(async () => {
      const now = latest.current;
      setSave("saving");
      const result = await reachServer(
        saveAmendment({
          id: now.id,
          chantierId,
          ...(!now.id && unanswered.current ? { otherDrafts } : {}),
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
        }),
      );
      if (!result.ok) {
        // Rien n'est gardé : l'avenant ne part pas chez le client, et la saisie reste à envoyer.
        dirty.current = true;
        setSave("error");
        setError(result.error);
        if ("lost" in result) {
          unanswered.current ||= !now.id;
          if (timer.current) clearTimeout(timer.current);
          if (shown.current) timer.current = setTimeout(() => void again.current(), RETRY_MS);
        }
        return null;
      }
      setError(null);
      stale();
      keptAmendments.set(result.id, {
        base: updatedAt,
        lines: now.lines,
        extraDays: now.extraDays,
        dictation: now.dictation,
        paymentMode: now.paymentMode,
        percent: isValidAmendmentDepositPercent(now.percent) ? now.percent : null,
      });
      if (!now.id) {
        latest.current.id = result.id;
        setId(result.id);
      }
      setSave(dirty.current ? "dirty" : "saved");
      return result.id;
    });
    return queue.current;
  }, [chantierId, otherDrafts, stale, updatedAt]);

  const touch = useCallback(() => {
    dirty.current = true;
    setSave("dirty");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void persist(), AUTOSAVE_MS);
  }, [persist]);

  // Écran quitté dans la seconde qui suit un geste : il s'enregistre quand même.
  useEffect(() => {
    shown.current = true;
    again.current = persist;
    return () => {
      shown.current = false;
      void persist();
    };
  }, [persist]);

  // Le brouillon a son adresse : rechargée, la page le retrouve. La fiche du chantier s'affiche
  // par-dessus cet écran sans le fermer : l'adresse ne change que lorsqu'il est revenu devant.
  const amendments = `/pro/chantiers/${chantierId}/avenants`;
  const pathname = usePathname();
  useEffect(() => {
    if (id && pathname === `${amendments}/nouveau`)
      window.history.replaceState(null, "", `${amendments}/${id}`);
  }, [id, pathname, amendments]);

  const change = (next: KeyedAmendmentLine[]) => {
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

  function act(
    fn: (amendmentId: string) => Promise<{ ok: true } | { ok: false; error: string }>,
    allowed: () => boolean = () => true,
  ) {
    // Une ligne encore ouverte entre d'abord dans l'avenant.
    let ready = true;
    flushSync(() => {
      ready = leaveForm();
    });
    if (!ready || !allowed()) return;
    setError(null);
    start(async () => {
      const current = await persist();
      if (!current) return;
      const result = await reachServer(fn(current));
      if (!result.ok) return setError(result.error);
      keptAmendments.delete(current);
      stale();
      router.refresh();
    });
  }

  /** Avant l'envoi : la case cochée, sinon l'écran y mène. */
  const checked = () => {
    if (verifiedNow.current) return true;
    setVerifyAsked(true);
    verifyBox.current?.scrollIntoView({ block: "center" });
    verifyBox.current?.focus({ preventScroll: true });
    return false;
  };
  const send = () => act((current) => sendAmendment(current, chantierId, true), checked);
  // Signature sur place d'un brouillon : envoyé d'abord (numéro, document figé), puis signé.
  const signOnSite = () =>
    act(async (current) => {
      const result = await sendAmendment(current, chantierId, true);
      // Écran quitté pendant l'envoi : la signature ne s'ouvre pas par-dessus un autre.
      if (result.ok && window.location.pathname.startsWith(`${amendments}/`)) setOnsite(true);
      return result;
    }, checked);
  const cancel = () => act((current) => cancelAmendment(current, chantierId));
  const remove = () => {
    setError(null);
    start(async () => {
      if (timer.current) clearTimeout(timer.current);
      dirty.current = false;
      await queue.current;
      // Le dernier enregistrement a pu échouer : c'est l'identifiant connu qui compte.
      const current = latest.current.id;
      if (!current) return router.push(`/pro/chantiers/${chantierId}` as AnyRoute);
      const result = await reachServer(deleteAmendment(current, chantierId));
      if (!result.ok) return setError(result.error);
      keptAmendments.delete(current);
      stale();
      router.push(`/pro/chantiers/${chantierId}` as AnyRoute);
    });
  };

  const applyDictation = (
    voice: VoiceLine[],
    removes: number[],
    said: { transcript: string; language: string | null },
  ) => {
    const added = amendmentLinesFromVoice(signedLines, voice, removes).map(keyed);
    setDictation(said);
    setSpoken("");
    setDrawer(null);
    change([...lines, ...added]);
  };

  /** Ferme le formulaire en gardant ce qui y est tapé ; faux : il reste une erreur à corriger. */
  const leaveForm = () => formHandle.current?.commit() ?? true;

  const openLine = (line: KeyedAmendmentLine) => {
    if (leaveForm())
      setOpened({ key: line.key, id: (openings.current += 1), direction: line.direction });
  };
  const addLine = (direction: AmendmentDirection) => {
    if (leaveForm()) setOpened({ key: null, id: (openings.current += 1), direction });
  };

  const submitLine = (line: QuoteLineInput, after: AfterLine) => {
    if (!opened) return;
    const edited = lines.find((l) => l.key === opened.key);
    const next: AmendmentLine = {
      direction: opened.direction,
      type: line.type,
      designation: line.designation,
      description: line.description || null,
      quantityMilli: line.quantityMilli,
      unit: line.unit,
      unitPriceHtCents: line.unitPriceHtCents,
      vatRateBp: line.vatRateBp,
      quoteLineId: edited?.quoteLineId ?? null,
    };
    change(
      edited
        ? lines.map((l) => (l.key === edited.key ? { ...next, key: l.key } : l))
        : [...lines, keyed(next)],
    );
    if (after !== "next") setOpened(null);
  };

  const removeLine = (key: string) => {
    const index = lines.findIndex((l) => l.key === key);
    const line = lines[index];
    if (!line) return;
    if (opened?.key === key) setOpened(null);
    change(lines.filter((l) => l.key !== key));
    setNotice({
      id: (openings.current += 1),
      text: tq.removed(line.designation),
      // Remise à sa place, même si autre chose a changé depuis.
      undo: () => {
        const now = latest.current.lines;
        change([...now.slice(0, index), line, ...now.slice(index)]);
      },
    });
  };

  const actions =
    patron && open && status === "brouillon" ? (
      <>
        <Button
          type="button"
          variant="outline"
          block={false}
          className="max-lg:px-3"
          onClick={signOnSite}
          disabled={pending || lines.length === 0}
        >
          <PenLine aria-hidden="true" className="size-4" />
          {t.onsite.open}
        </Button>
        <Button
          type="button"
          block={false}
          className="max-lg:px-3"
          onClick={send}
          disabled={pending || lines.length === 0}
        >
          <Send aria-hidden="true" className="size-4" />
          {pending ? t.sending : t.send(client)}
        </Button>
      </>
    ) : patron && open && status === "envoye" && id ? (
      <OnsiteSignButton amendmentId={id} label={t.onsite.open} block={false} />
    ) : null;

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
            {status === "brouillon" && editable && (id || save !== "saved") && <> · {saveLabel}</>}
          </>
        }
        aside={actions && <div className="hidden flex-wrap gap-2 lg:flex">{actions}</div>}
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
                      onClick={() => setDrawer("dictate")}
                    >
                      <Mic aria-hidden="true" className="size-4" />
                      {t.redictate}
                    </Button>
                  )}
                </section>
              )}
              <AmendmentLinesCard
                lines={lines}
                editable={editable}
                opened={opened}
                handleRef={formHandle}
                rates={rates}
                defaultVat={defaultVat}
                works={articles.works}
                past={articles.past}
                menao={menao}
                onOpen={openLine}
                onAdd={addLine}
                onDirection={(direction) =>
                  setOpened((current) => current && { ...current, direction })
                }
                onSubmit={submitLine}
                onDelete={removeLine}
                onCancel={() => setOpened(null)}
                onTake={signedLines.length > 0 ? () => setDrawer("take") : undefined}
                onDictate={
                  editable && !dictation.transcript ? () => setDrawer("dictate") : undefined
                }
              />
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
              {patron && editable && lines.length > 0 && (
                <div className="flex flex-col gap-3">
                  <SendStatement
                    ref={verifyBox}
                    text={AMENDMENT_SEND_STATEMENT}
                    checked={verified}
                    onChange={(on) => setVerifiedContent(on ? content : null)}
                    error={verifyAsked && !verified ? messages.amendmentNotVerified : undefined}
                  />
                  {/* Ordinateur : l'envoi sous la case cochée, sans remonter en haut de la page. */}
                  {verified && (
                    <div className="hidden flex-wrap gap-2 *:flex-auto lg:flex">{actions}</div>
                  )}
                </div>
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

      {/* Téléphone et tablette : le total et l'envoi toujours sous le pouce, comme au devis (F-377). */}
      {actions && !opened && (
        <div
          data-dock=""
          className="sticky bottom-0 z-20 -mx-4 mt-auto flex flex-col gap-2 border-t border-border bg-surface/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:-mx-6 sm:px-6 lg:hidden"
        >
          {lines.length > 0 && (
            <p className="flex items-baseline justify-between gap-3">
              <span className="text-sm font-medium">{t.totals.ttc}</span>
              <span className="font-display text-xl font-bold tracking-[-0.02em] tabular-nums">
                {signedEuros(totals.totalTtcCents)}
              </span>
            </p>
          )}
          <div className="flex flex-wrap gap-2 *:flex-auto max-[24rem]:[&_svg]:hidden">
            {actions}
          </div>
        </div>
      )}
      <Drawer
        open={drawer === "take"}
        onClose={() => setDrawer(null)}
        title={t.take.title}
        backLabel={t.take.back}
      >
        {drawer === "take" && (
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
        open={drawer === "dictate"}
        onClose={() => setDrawer(null)}
        title={t.dictationTitle}
        backLabel={t.dictationBack}
      >
        {drawer === "dictate" && (
          <QuoteDictation
            chantierId={chantierId}
            transcript={spoken}
            onTranscript={setSpoken}
            defaultVatBp={defaultVat}
            existing={signedLines}
            onLines={applyDictation}
            context="avenant"
          />
        )}
      </Drawer>
      <QuoteToast notice={notice} onClose={() => setNotice(null)} />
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

  const changeQuantity = (event: FormEvent) => {
    event.preventDefault();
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
    <form onSubmit={changeQuantity} noValidate className="flex flex-col gap-4">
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
      <Button type="submit" size="lg">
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
    </form>
  );
}
