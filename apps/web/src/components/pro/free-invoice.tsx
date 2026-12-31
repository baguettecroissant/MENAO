"use client";

import {
  allowedVatRates,
  cashAboveAdvice,
  changeQuoteVat,
  lineTtcCents,
  quoteTotals,
  SETTLEMENT_REFERENCE_MAX_LENGTH,
  type QuoteUnit,
  type SettlementMethod,
} from "@menao/core";
import { matchClients, type CarnetClient, type QuoteLineInput } from "@menao/validation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronRight, FileText, Plus, ReceiptText, Search } from "lucide-react";
import {
  useDeferredValue,
  useEffect,
  useId,
  useRef,
  useState,
  useTransition,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { Drawer, DrawerFooter } from "@/components/drawer";
import {
  Alert,
  Button,
  Field,
  FieldError,
  Hint,
  buttonClasses,
  inputClasses,
} from "@/components/ui";
import { fr } from "@/i18n/fr";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import { carnetKey, fetchCarnet } from "@/lib/artisan/clients-data";
import { issueFreeInvoice } from "@/lib/artisan/money-actions";
import { MONEY_KEY } from "@/lib/artisan/money-data";
import { NO_ARTICLES, quoteArticlesQuery } from "@/lib/artisan/quote-articles-query";
import { readDraft, writeDraft } from "@/lib/draft";
import { reachServer } from "@/lib/reach-server";
import { createClient } from "@/lib/supabase/client";
import { ClientForm, type SavedClient } from "./clients/client-form";
import { ClientAvatar } from "./clients/new-quote-drawer";
import { type PickedLine, QuoteArticlesPanel } from "./quote-articles-panel";
import { type AfterLine, type LineFormHandle, QuoteLineForm } from "./quote-line-form";
import { VatSwitch } from "./quote-lines-card";
import {
  LineChip,
  type QuoteNotice,
  QuoteToast,
  Segmented,
  money,
  quantityText,
  vatLabel,
} from "./quote-ui";
import { SettlementMethodField } from "./settlement-drawer";
import { useQuoteShelf } from "./use-menao-catalogue";

const t = fr.pro.freeInvoice;
const tc = fr.pro.clients;
const tq = fr.pro.quote;
const ts = fr.pro.settlement;

/** Lignes acceptées par la base pour une facture libre. */
const MAX_LINES = 100;
/** Clients montrés avant toute recherche : les derniers suffisent le plus souvent. */
const SHOWN_CLIENTS = 4;

/** Date du jour à Paris (AAAA-MM-JJ), décalée de `days` jours. */
function parisDay(days = 0): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(Date.now() + days * 86_400_000));
}

/** Lien discret, assez grand pour le doigt sans écarter ce qui l'entoure. */
const quietLink =
  "-my-2.5 inline-flex min-h-10 shrink-0 items-center rounded-md text-sm font-semibold text-primary-strong hover:underline focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

type Line = QuoteLineInput & { key: string };
/** Facture commencée, gardée le temps de la visite (F-491) : un autre écran ne la perd plus. */
type Draft = {
  id: string;
  client: SavedClient | null;
  title: string | null;
  lines: QuoteLineInput[];
  chosenVat: number | null;
  paid: boolean;
  method: SettlementMethod;
  receivedOn: string;
  reference: string;
  dueOn: string;
};

const draftKey = (artisanId: string) => `facture-libre:${artisanId}`;

/** Brouillon relu ; illisible ou incomplet, la facture repart de zéro. */
function savedDraft(artisanId: string): Draft | null {
  try {
    const draft = JSON.parse(readDraft(draftKey(artisanId)) || "null") as Draft | null;
    return draft?.id && Array.isArray(draft.lines) ? draft : null;
  } catch {
    return null;
  }
}

type Errors = { client?: string; subject?: string; lines?: string; issue?: string };

/**
 * « Facture libre » (lot 111 C2a, ADR 0482 ; F-377) : petit travail sans devis, déjà réglé ou à
 * régler. Fermée par mégarde, elle se rouvre telle quelle ; émise, la suivante repart de zéro.
 */
export function FreeInvoiceButton({ artisanId }: { artisanId: string }) {
  const [open, setOpen] = useState(false);
  /** Facture en cours ; null tant que rien n'a été ouvert. */
  const [draft, setDraft] = useState<number | null>(null);
  return (
    <>
      <Button
        type="button"
        size="sm"
        block={false}
        onClick={() => {
          setDraft((current) => current ?? 0);
          setOpen(true);
        }}
      >
        <ReceiptText aria-hidden="true" className="size-4" />
        {t.open}
      </Button>
      {draft !== null && (
        <FreeInvoiceDrawer
          key={draft}
          artisanId={artisanId}
          open={open}
          onClose={(issued) => {
            setOpen(false);
            if (issued) setDraft(draft + 1);
          }}
        />
      )}
    </>
  );
}

function FreeInvoiceDrawer({
  artisanId,
  open,
  onClose,
}: {
  artisanId: string;
  open: boolean;
  onClose: (issued: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const [supabase] = useState(createClient);
  const { data: carnet } = useQuery({
    queryKey: carnetKey(artisanId),
    queryFn: () => fetchCarnet(supabase),
  });
  // Régime de TVA de l'entreprise, et le taux habituel de « Mes réglages de devis ».
  const { data: setup } = useQuery({
    queryKey: [...MONEY_KEY, "facture-libre", artisanId],
    queryFn: async () => {
      const [{ data: artisan }, { data: pricing }] = await Promise.all([
        supabase.from("artisans").select("assujetti_tva").eq("id", artisanId).maybeSingle(),
        supabase
          .from("artisan_pricing_settings")
          .select("default_vat_bp")
          .eq("artisan_id", artisanId)
          .maybeSingle(),
      ]);
      return { assujetti: artisan?.assujetti_tva ?? true, vatBp: pricing?.default_vat_bp ?? null };
    },
  });
  const { data: articles = NO_ARTICLES } = useQuery(quoteArticlesQuery);
  const menao = useQuoteShelf(articles.menao);

  // Identifiant créé à l'ouverture : un second envoi (réseau coupé, double clic) ne crée rien.
  // Monté après un clic, donc dans le navigateur : le brouillon se lit tout de suite.
  const [saved] = useState(() => savedDraft(artisanId));
  const [id] = useState(() => saved?.id ?? crypto.randomUUID());
  const ids = useId();
  const [client, setClient] = useState<SavedClient | null>(saved?.client ?? null);
  const [search, setSearch] = useState("");
  /** Objet tapé ; null : celui de la première ligne. */
  const [title, setTitle] = useState<string | null>(saved?.title ?? null);
  const [lines, setLines] = useState<Line[]>(
    () => saved?.lines.map((line, index) => ({ ...line, key: `b${index}` })) ?? [],
  );
  /** Taux choisi pour la facture ; null : celui des réglages. */
  const [chosenVat, setChosenVat] = useState<number | null>(saved?.chosenVat ?? null);
  const [opened, setOpened] = useState<{ key: string | null; id: number } | null>(null);
  const [panel, setPanel] = useState<"client" | "articles" | null>(null);
  const [notice, setNotice] = useState<QuoteNotice | null>(null);
  const [paid, setPaid] = useState(saved?.paid ?? false);
  const [method, setMethod] = useState<SettlementMethod>(saved?.method ?? "virement");
  const [receivedOn, setReceivedOn] = useState(() => saved?.receivedOn ?? parisDay());
  const [reference, setReference] = useState(saved?.reference ?? "");
  const [dueOn, setDueOn] = useState(() => saved?.dueOn ?? parisDay(30));
  const [errors, setErrors] = useState<Errors>({});
  const [numero, setNumero] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const formHandle = useRef<LineFormHandle>(null);
  const counter = useRef(0);
  const next = () => (counter.current += 1);

  // Gardé à chaque changement ; effacé une fois la facture émise, ou s'il ne reste rien.
  useEffect(() => {
    const started = client !== null || lines.length > 0 || !!title?.trim();
    const draft: Draft = {
      id,
      client,
      title,
      lines: lines.map(({ key: _key, ...line }) => line),
      chosenVat,
      paid,
      method,
      receivedOn,
      reference,
      dueOn,
    };
    writeDraft(draftKey(artisanId), started && numero === null ? JSON.stringify(draft) : "");
  }, [
    artisanId,
    id,
    client,
    title,
    lines,
    chosenVat,
    paid,
    method,
    receivedOn,
    reference,
    dueOn,
    numero,
  ]);

  const rates = allowedVatRates(setup?.assujetti ?? true);
  const vat =
    [chosenVat, setup?.vatBp, 1000].find((rate) => rate != null && rates.includes(rate)) ??
    rates[0] ??
    0;
  const totals = quoteTotals(lines);
  const subject = title ?? lines[0]?.designation ?? "";
  const hasArticles = articles.works.length > 0 || articles.past.some((q) => q.lines.length > 0);

  /** Une facture n'a ni partie ni option : une ligne reprise d'un ancien devis les laisse. */
  const newLines = (added: readonly QuoteLineInput[]): Line[] =>
    added.map((line) => ({
      ...line,
      section: undefined,
      isOption: undefined,
      key: `l${next()}`,
    }));
  const say = (text: string, undo?: () => void) =>
    setNotice({ id: next(), text, ...(undo ? { undo } : {}) });

  /** Ferme le formulaire en gardant ce qui y est tapé ; faux : il reste une erreur à corriger. */
  const leaveForm = () => formHandle.current?.commit() ?? true;

  function append(added: readonly QuoteLineInput[]) {
    setErrors({});
    setLines((current) => [...current, ...newLines(added)].slice(0, MAX_LINES));
  }

  function openLine(key: string | null) {
    if (leaveForm()) setOpened({ key, id: next() });
  }

  function submitLine(line: QuoteLineInput, after: AfterLine) {
    setErrors({});
    if (!opened?.key) append([line]);
    else {
      const { key } = opened;
      setLines((current) =>
        current
          .flatMap((l) =>
            l.key !== key
              ? [l]
              : [{ ...line, key }, ...(after === "duplicate" ? newLines([line]) : [])],
          )
          .slice(0, MAX_LINES),
      );
      if (after === "duplicate") say(tq.duplicated);
    }
    if (after !== "next") setOpened(null);
  }

  function removeLine(line: Line) {
    const index = lines.findIndex((l) => l.key === line.key);
    if (opened?.key === line.key) setOpened(null);
    setLines((current) => current.filter((l) => l.key !== line.key));
    say(tq.removed(line.designation), () =>
      setLines((current) => [...current.slice(0, index), line, ...current.slice(index)]),
    );
  }

  function changeVat(rate: number) {
    const result = changeQuoteVat(lines, vat, rate);
    setLines(result.lines);
    setChosenVat(rate);
    if (result.changed > 0) say(tq.quoteVat.changed(result.changed, vatLabel(rate)));
  }

  function issue() {
    // Une ligne encore ouverte entre d'abord dans la facture.
    if (opened) {
      let ready = true;
      flushSync(() => {
        ready = leaveForm();
      });
      // Relue avec elle : le total vient de changer.
      if (ready) setErrors({});
      return;
    }
    const missing: Errors = {
      ...(client ? {} : { client: t.clientError }),
      ...(lines.length > 0 && !subject.trim() ? { subject: t.subjectError } : {}),
      ...(lines.length === 0
        ? { lines: t.lineError }
        : totals.totalTtcCents <= 0
          ? { lines: t.totalError }
          : {}),
    };
    setErrors(missing);
    const wrong = Object.keys(missing)[0];
    if (!client || wrong) {
      document.getElementById(`${ids}-${wrong}`)?.scrollIntoView({ block: "start" });
      return;
    }
    startTransition(async () => {
      const result = await reachServer(
        issueFreeInvoice({
          id,
          clientId: client.id,
          title: subject,
          lines: lines.map((l) => ({
            designation: l.designation,
            quantityMilli: l.quantityMilli,
            unit: l.unit,
            unitLabel: l.unitLabel || undefined,
            unitPriceHtCents: l.unitPriceHtCents,
            vatRateBp: l.vatRateBp,
          })),
          dueOn: paid ? null : dueOn,
          paid: paid ? { method, receivedOn, reference: reference.trim() || undefined } : null,
        }),
      );
      if (!result.ok) return setErrors({ issue: result.error });
      setNumero(result.numero ?? "");
      void queryClient.invalidateQueries({ queryKey: PRO_KEY });
    });
  }

  const form = (line: Line | null) =>
    opened && (
      <div className="p-2 sm:p-3">
        <QuoteLineForm
          key={opened.key ?? `nouvelle-${opened.id}`}
          kind="invoice"
          title={line ? tq.editLine : tq.addLine}
          initial={line}
          rates={rates}
          defaultVat={vat}
          works={articles.works}
          past={articles.past}
          menao={menao}
          canDuplicate={line !== null}
          handleRef={formHandle}
          onSubmit={(input, _cost, after) => submitLine(input, after)}
          onAddMany={(added) =>
            append(
              added.map((l) => ({
                type: l.type,
                designation: l.designation,
                description: "",
                quantityMilli: 1000,
                unit: l.unit as QuoteUnit,
                unitPriceHtCents: l.unitPriceHtCents,
                vatRateBp: vat,
              })),
            )
          }
          onDelete={line ? () => removeLine(line) : undefined}
          onCancel={() => setOpened(null)}
        />
      </div>
    );

  return (
    <>
      <Drawer
        open={open}
        onClose={() => onClose(numero !== null)}
        title={numero === null ? t.title : t.open}
        backLabel={t.cancel}
        side="wide"
      >
        {numero !== null ? (
          <Issued numero={numero} invoiceId={id} onClose={() => onClose(true)} />
        ) : (
          <>
            <Part id={`${ids}-client`} title={t.client} error={errors.client}>
              <ClientChoice
                clients={carnet?.clients ?? null}
                client={client}
                search={search}
                onSearch={setSearch}
                onPick={(picked) => {
                  setClient(picked);
                  setErrors({});
                }}
                onNew={() => setPanel("client")}
              />
            </Part>

            <div id={`${ids}-subject`} className="scroll-mt-6">
              <Field
                label={t.subject}
                name="title"
                id={`${ids}-title`}
                placeholder={t.subjectPlaceholder}
                value={subject}
                maxLength={200}
                autoComplete="off"
                errors={errors.subject ? [errors.subject] : undefined}
                onChange={(event) => {
                  setErrors({});
                  setTitle(event.target.value);
                }}
              />
            </div>

            <Part
              id={`${ids}-lines`}
              title={t.lines}
              error={errors.lines}
              action={
                hasArticles && (
                  <button
                    type="button"
                    onClick={() => {
                      if (leaveForm()) setPanel("articles");
                    }}
                    className={quietLink}
                  >
                    {fr.pro.sheet.quick.articles}
                  </button>
                )
              }
            >
              <div className="@container rounded-card border border-border bg-surface">
                {rates.length > 1 && (
                  <div className="px-4 py-3">
                    <VatSwitch rates={rates} value={vat} onChange={changeVat} title={t.vat} />
                  </div>
                )}
                <ul
                  className={rates.length > 1 && lines.length > 0 ? "border-t border-border" : ""}
                >
                  {lines.map((line) => (
                    <li key={line.key} className="border-t border-border first:border-t-0">
                      {opened?.key === line.key ? (
                        form(line)
                      ) : (
                        <InvoiceLineRow
                          line={line}
                          otherVat={rates.length > 1 && line.vatRateBp !== vat}
                          onOpen={() => openLine(line.key)}
                        />
                      )}
                    </li>
                  ))}
                </ul>
                {opened?.key === null ? (
                  <div className={lines.length > 0 ? "border-t border-border" : ""}>
                    {form(null)}
                  </div>
                ) : (
                  <div
                    className={`p-3 ${lines.length > 0 || rates.length > 1 ? "border-t border-border" : ""}`}
                  >
                    <button
                      type="button"
                      disabled={!setup || lines.length >= MAX_LINES}
                      onClick={() => openLine(null)}
                      className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-input bg-primary-soft px-5 text-[0.9375rem] font-semibold text-primary-strong transition-colors hover:bg-primary hover:text-surface focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none disabled:opacity-50"
                    >
                      <Plus aria-hidden="true" className="size-4" strokeWidth={2.6} />
                      {t.addLine}
                    </button>
                  </div>
                )}
                {lines.length > 0 && (
                  <dl className="flex flex-col gap-1.5 border-t border-border px-4 py-3 text-sm text-muted-foreground">
                    <Amount label={t.totalHt}>{money(totals.totalHtCents)}</Amount>
                    {rates.length > 1 ? (
                      totals.vat.map((v) => (
                        <Amount key={v.rateBp} label={`${t.vat} ${vatLabel(v.rateBp)}`}>
                          {money(v.tvaCents)}
                        </Amount>
                      ))
                    ) : (
                      <p>{tq.vatExempt}</p>
                    )}
                  </dl>
                )}
              </div>
            </Part>

            <div className="flex flex-col gap-4">
              <Segmented
                label={fr.pro.invoices.settle}
                options={[
                  { value: "due", label: fr.pro.invoices.toPay },
                  { value: "paid", label: t.alreadyPaid },
                ]}
                value={paid ? "paid" : "due"}
                onChange={(value) => setPaid(value === "paid")}
              />
              {paid ? (
                <>
                  <SettlementMethodField value={method} onChange={setMethod} />
                  {cashAboveAdvice(method, totals.totalTtcCents) && (
                    <Alert tone="info">{ts.cashAdvice}</Alert>
                  )}
                  <div className="grid gap-4 sm:grid-cols-[11rem_minmax(0,1fr)]">
                    <Field
                      label={ts.receivedOn}
                      name="receivedOn"
                      id={`${ids}-received`}
                      type="date"
                      value={receivedOn}
                      max={parisDay()}
                      onChange={(event) => setReceivedOn(event.target.value)}
                    />
                    <Field
                      label={ts.reference}
                      name="reference"
                      id={`${ids}-reference`}
                      placeholder={ts.referencePlaceholder}
                      value={reference}
                      maxLength={SETTLEMENT_REFERENCE_MAX_LENGTH}
                      autoComplete="off"
                      onChange={(event) => setReference(event.target.value)}
                    />
                  </div>
                </>
              ) : (
                <Field
                  label={t.dueOn}
                  name="dueOn"
                  id={`${ids}-due`}
                  type="date"
                  value={dueOn}
                  min={parisDay()}
                  max={parisDay(365)}
                  onChange={(event) => setDueOn(event.target.value)}
                />
              )}
            </div>
            <Hint>{t.notice}</Hint>

            <DrawerFooter>
              <QuoteToast notice={notice} onClose={() => setNotice(null)} inside />
              {errors.issue && (
                <div className="pb-3">
                  <Alert tone="error">{errors.issue}</Alert>
                </div>
              )}
              <div className="flex items-center justify-between gap-4">
                <p className="flex flex-col">
                  <span className="text-xs font-medium text-muted-foreground">
                    {rates.length > 1 ? t.totalTtc : t.totalHt}
                  </span>
                  <span className="font-display text-xl font-bold tracking-[-0.02em] tabular-nums">
                    {lines.length > 0 ? money(totals.totalTtcCents) : tq.none}
                  </span>
                </p>
                <Button type="button" size="lg" block={false} onClick={issue} disabled={pending}>
                  {pending ? t.saving : t.submit}
                </Button>
              </div>
            </DrawerFooter>
          </>
        )}
      </Drawer>

      <Drawer
        open={open && panel === "client"}
        onClose={() => setPanel(null)}
        title={tc.form.newTitle}
        backLabel={t.cancel}
        side
      >
        {panel === "client" && (
          <ClientForm
            typed={search}
            clientsPro={carnet?.clientsPro ?? false}
            onCancel={() => setPanel(null)}
            onSaved={(saved) => {
              setClient(saved);
              setSearch("");
              setErrors({});
              setPanel(null);
              void queryClient.invalidateQueries({ queryKey: carnetKey(artisanId) });
            }}
          />
        )}
      </Drawer>
      <QuoteArticlesPanel
        open={open && panel === "articles"}
        onClose={() => setPanel(null)}
        works={articles.works}
        past={articles.past}
        menao={menao}
        submitLabel={t.addArticles}
        backLabel={t.cancel}
        onAdd={(picked: PickedLine[]) => {
          append(picked.map(({ line }) => ({ ...line, vatRateBp: vat })));
          setPanel(null);
        }}
      />
    </>
  );
}

/** Une partie de la facture : son titre, ce qui y manque, et à droite un lien. */
function Part({
  id,
  title,
  error,
  action,
  children,
}: {
  id: string;
  title: string;
  error?: string | undefined;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-titre`} id={id} className="flex scroll-mt-6 flex-col gap-2.5">
      <div className="flex items-center justify-between gap-3">
        <h3 id={`${id}-titre`} className="font-sans text-sm font-semibold tracking-normal">
          {title}
        </h3>
        {action}
      </div>
      {error && <FieldError>{error}</FieldError>}
      {children}
    </section>
  );
}

/** Ligne de la facture : toute la rangée l'ouvre, comme une ligne de devis sur téléphone. */
function InvoiceLineRow({
  line,
  otherVat,
  onOpen,
}: {
  line: Line;
  /** Taux différent de celui de la facture : affiché sur la ligne. */
  otherVat: boolean;
  onOpen: () => void;
}) {
  return (
    <div className="relative grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 px-4 py-3.5 transition-colors hover:bg-background/60">
      <button
        type="button"
        onClick={onOpen}
        aria-label={tq.edit(line.designation)}
        className="col-span-2 block rounded-md text-left text-base leading-snug font-semibold wrap-anywhere before:absolute before:inset-0 hover:text-primary-strong focus-visible:outline-none focus-visible:before:rounded-lg focus-visible:before:ring-4 focus-visible:before:ring-primary/25"
      >
        {line.designation}
      </button>
      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-label">
        {tq.lineAmount(quantityText(line), money(line.unitPriceHtCents))}
        {otherVat && (
          <LineChip tone="violet">
            {t.vat} {vatLabel(line.vatRateBp)}
          </LineChip>
        )}
      </p>
      <p className="text-right font-semibold whitespace-nowrap tabular-nums">
        {money(lineTtcCents(line))}
      </p>
    </div>
  );
}

const Amount = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex justify-between gap-4">
    <dt>{label}</dt>
    <dd className="font-medium text-foreground tabular-nums">{children}</dd>
  </div>
);

const clientDetail = (client: Pick<SavedClient, "kind" | "city">) =>
  [tc.kinds[client.kind], client.city].filter(Boolean).join(" · ");

/** Client de la facture : un clic parmi les derniers, une recherche, ou créé sur place. */
function ClientChoice({
  clients,
  client,
  search,
  onSearch,
  onPick,
  onNew,
}: {
  /** null : le carnet se charge. */
  clients: readonly CarnetClient[] | null;
  client: SavedClient | null;
  search: string;
  onSearch: (value: string) => void;
  onPick: (client: SavedClient | null) => void;
  onNew: () => void;
}) {
  const asked = useDeferredValue(search);
  const row = "flex w-full items-center gap-3 px-4 py-3 text-left";
  if (client) {
    return (
      <div className={`${row} rounded-card border border-border bg-surface`}>
        <ClientAvatar client={{ kind: client.kind, display_name: client.name }} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-semibold">{client.name}</span>
          <span className="truncate text-[0.8125rem] text-muted-foreground">
            {clientDetail(client)}
          </span>
        </span>
        <button type="button" onClick={() => onPick(null)} className={quietLink}>
          {tc.drawer.backToClients}
        </button>
      </div>
    );
  }
  // Clients saisis par l'entreprise : ceux venus par MENAO ont leur chantier, donc leur devis.
  const mine = (clients ?? []).filter((c) => c.origin === "client" && !c.archived);
  const found = matchClients(mine, asked).slice(0, SHOWN_CLIENTS);
  return (
    <div className="overflow-hidden rounded-card border border-border bg-surface">
      {mine.length > SHOWN_CLIENTS && (
        <div className="relative p-3 pb-1.5">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-7 size-4 -translate-y-1/2 text-muted-foreground"
          />
          <input
            type="search"
            aria-label={tc.search}
            placeholder={tc.search}
            value={search}
            autoComplete="off"
            onChange={(event) => onSearch(event.target.value)}
            onKeyDown={(event) => {
              const first = found[0];
              if (event.key !== "Enter" || !first || !search.trim()) return;
              onPick(saved(first));
            }}
            className={`${inputClasses} pl-10`}
          />
        </div>
      )}
      {asked.trim() && found.length === 0 && (
        <p className="px-4 py-2 text-sm text-muted-foreground">{tc.noMatch}</p>
      )}
      <ul className="divide-y divide-border">
        {found.map((c) => (
          <li key={c.client_id}>
            <button
              type="button"
              onClick={() => onPick(saved(c))}
              className={`${row} hover:bg-background focus-visible:bg-background focus-visible:outline-none`}
            >
              <ClientAvatar client={c} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-semibold">{c.display_name}</span>
                <span className="truncate text-[0.8125rem] text-muted-foreground">
                  {clientDetail(saved(c))}
                </span>
              </span>
              <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
            </button>
          </li>
        ))}
      </ul>
      <div className={`p-3 ${found.length > 0 ? "border-t border-border" : ""}`}>
        <button
          type="button"
          disabled={clients === null}
          onClick={onNew}
          className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-input bg-primary-soft px-5 text-[0.9375rem] font-semibold text-primary-strong transition-colors hover:bg-primary hover:text-surface focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none disabled:opacity-50"
        >
          <Plus aria-hidden="true" className="size-4" strokeWidth={2.6} />
          {tc.form.newTitle}
        </button>
      </div>
    </div>
  );
}

const saved = (c: CarnetClient): SavedClient => ({
  id: c.client_id,
  name: c.display_name,
  kind: c.kind,
  city: c.ville_nom,
});

/** Facture émise : son PDF est tout de suite sous la main, aucun e-mail ne part tout seul. */
function Issued({
  numero,
  invoiceId,
  onClose,
}: {
  numero: string;
  invoiceId: string;
  onClose: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 py-10 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-success-soft text-success animate-menao-pop">
        <Check aria-hidden="true" className="size-7" strokeWidth={2.6} />
      </span>
      <p role="status" className="text-lg font-semibold">
        {t.done(numero)}
      </p>
      <div className="flex w-full max-w-xs flex-col gap-2.5 pt-2">
        <a
          href={`/factures/${invoiceId}/pdf`}
          target="_blank"
          rel="noopener"
          className={buttonClasses({ size: "lg" })}
        >
          <FileText aria-hidden="true" className="size-4" />
          {fr.pro.situation.seePdf}
        </a>
        <Button type="button" variant="outline" size="lg" onClick={onClose}>
          {ts.close}
        </Button>
      </div>
    </div>
  );
}
