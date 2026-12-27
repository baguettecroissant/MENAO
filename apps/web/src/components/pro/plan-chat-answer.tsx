"use client";

import {
  chatDpgfLines,
  chatPricingGroups,
  type ChatPricing,
  findLot,
  guessChatLot,
  type ChatDpgfLine,
} from "@menao/core";
import type { Route } from "next";
import Link from "next/link";
import { ArrowRight, CheckCircle2, FileSpreadsheet, ListPlus, MapPin } from "lucide-react";
import { Fragment, type ReactNode, useId, useState, useTransition } from "react";
import { Drawer, DrawerFooter } from "@/components/drawer";
import { PlanChatChanges } from "@/components/pro/plan-chat-changes";
import { useTenderPlace } from "@/components/pro/tender-place";
import { Alert, Button, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { PlanChatResult } from "@/lib/artisan/plan-chat";
import { addChatToDpgf } from "@/lib/artisan/plan-chat-actions";

const c = fr.pro.tenders.plan.chat;
const pr = c.pricing;
const d = c.toDpgf;
const units = fr.pro.quote.unitsShort;
const number = (n: number, digits = 2) =>
  n.toLocaleString("fr-FR", { maximumFractionDigits: digits });
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const money = (cents: number) => euros.format(cents / 100);
/** Lignes montrées d'emblée : au-delà, la réponse se déplie. */
const SHOWN = 6;

/** Texte de MENAO : gras et listes seulement, jamais de lien. */
export function AnswerText({ text }: { text: string }) {
  const bold = (line: string) =>
    line.split(/\*\*([^*]+)\*\*/).map((part, i) =>
      i % 2 ? (
        <strong key={i} className="font-semibold">
          {part}
        </strong>
      ) : (
        <Fragment key={i}>{part}</Fragment>
      ),
    );
  const blocks: { list: boolean; lines: string[] }[] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const item = /^[-•]\s+(.*)$/.exec(line);
    const last = blocks.at(-1);
    if (item && last?.list) last.lines.push(item[1] ?? "");
    else blocks.push({ list: !!item, lines: [item ? (item[1] ?? "") : line] });
  }
  return (
    <div className="flex flex-col gap-2 text-[0.9688rem] leading-relaxed">
      {blocks.map((block, i) =>
        block.list ? (
          <ul key={i} className="ml-4 flex list-disc flex-col gap-1">
            {block.lines.map((line, k) => (
              <li key={k}>{bold(line)}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{bold(block.lines[0] ?? "")}</p>
        ),
      )}
    </div>
  );
}

/** Une ligne de la réponse ; elle montre sa pièce sur le plan quand il la connaît. */
function Line({
  label,
  note,
  value,
  amount,
  onShow,
  active,
}: {
  label: string;
  note: string;
  value: string;
  amount?: string | null;
  onShow?: () => void;
  active?: boolean;
}) {
  const body = (
    <>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-medium">{label}</span>
        {note && (
          <span className="flex items-start gap-1 text-xs text-muted-foreground">
            {onShow && (
              <MapPin aria-hidden="true" className="mt-0.5 size-3 shrink-0 text-primary-strong" />
            )}
            {note}
          </span>
        )}
      </span>
      <span className="flex shrink-0 flex-col items-end tabular-nums">
        <b className="text-sm whitespace-nowrap">{amount ?? value}</b>
        {amount !== undefined && (
          <span className="text-xs whitespace-nowrap text-muted-foreground">{value}</span>
        )}
      </span>
    </>
  );
  const classes = "flex w-full items-start gap-3 border-t border-border py-2.5 text-left";
  return (
    <li>
      {onShow ? (
        <button
          type="button"
          onClick={onShow}
          aria-pressed={active}
          className={`${classes} hover:bg-background aria-pressed:bg-primary-softer`}
        >
          {body}
        </button>
      ) : (
        <div className={classes}>{body}</div>
      )}
    </li>
  );
}

/** Liste courte, qui se déplie. */
function Lines<T>({
  items,
  children,
}: {
  items: readonly T[];
  children: (item: T, i: number) => ReactNode;
}) {
  const [all, setAll] = useState(false);
  const long = items.length > SHOWN + 1;
  return (
    <>
      <ul className="flex flex-col">
        {(long && !all ? items.slice(0, SHOWN) : items).map((item, i) => children(item, i))}
      </ul>
      {long && (
        <button
          type="button"
          onClick={() => setAll(!all)}
          className="min-h-11 border-t border-border text-left text-sm font-semibold text-primary-strong"
        >
          {all ? c.less : c.more(items.length)}
        </button>
      )}
    </>
  );
}

const Eyebrow = ({ children }: { children: ReactNode }) => (
  <p className="pb-2 text-sm font-semibold text-muted-foreground">{children}</p>
);

function Pricing({
  pricing,
  room,
}: {
  pricing: ChatPricing;
  room: (name: string | null) => { onShow?: () => void; active?: boolean };
}) {
  const supplies = pricing.achats_total_centimes;
  const figures = [
    [pr.total, money(pricing.total_centimes), null],
    pricing.heures !== null && [
      pr.hours,
      `${number(pricing.heures, 1)} h`,
      pricing.jours === null ? null : pr.days(number(pricing.jours, 1), pricing.effectif),
    ],
    supplies !== null && supplies > 0 && [pr.supplies, money(supplies), null],
    pricing.marge_centimes !== null && [pr.margin, money(pricing.marge_centimes), null],
  ].filter((f): f is [string, string, string | null] => !!f);
  return (
    <section aria-label={pr.title} className="flex flex-col">
      <dl className="mb-3 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-foreground/75 text-surface sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-[1.5fr]">
        {figures.map(([label, value, hint], i) => (
          <div
            key={label}
            className={`flex flex-col gap-0.5 bg-foreground px-4 py-3 whitespace-nowrap sm:px-3.5 ${i === 0 && figures.length % 2 ? "col-span-2 sm:col-span-1" : ""}`}
          >
            <dt className="text-xs opacity-75">{label}</dt>
            <dd
              className={`font-display font-extrabold tabular-nums ${i === 0 ? "text-2xl sm:text-[1.375rem]" : "text-lg"}`}
            >
              {value}
            </dd>
            {hint && <dd className="text-xs opacity-75">{hint}</dd>}
          </div>
        ))}
      </dl>
      <Lines items={chatPricingGroups(pricing.lignes)}>
        {(l, i) => (
          <Line
            key={i}
            label={l.libelle}
            note={[l.pieces.join(", "), pr.source[l.origine]].filter(Boolean).join(" · ")}
            amount={l.total_centimes === null ? pr.noPrice : money(l.total_centimes)}
            value={[
              `${number(l.quantite)} ${l.unite ? units[l.unite] : ""}`.trim(),
              l.prix_unitaire_centimes === null ? null : money(l.prix_unitaire_centimes),
            ]
              .filter(Boolean)
              .join(" × ")}
            {...(l.pieces.length === 1 ? room(l.pieces[0] ?? null) : {})}
          />
        )}
      </Lines>
      {(pricing.sans_prix.length > 0 || pricing.sans_temps.length > 0) && (
        <p className="border-t border-border pt-2.5 text-sm text-warning">
          {[
            pricing.sans_prix.length > 0 && pr.withoutPrice(pricing.sans_prix.length),
            pricing.sans_temps.length > 0 && pr.withoutTime,
          ]
            .filter(Boolean)
            .join(" ")}
        </p>
      )}
      {pricing.achats.length > 0 && (
        <details className="border-t border-border">
          <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm font-semibold">
            <span>{pr.suppliesTitle}</span>
            {supplies !== null && <span className="tabular-nums">{money(supplies)}</span>}
          </summary>
          <ul className="flex flex-col pb-1">
            {pricing.achats.map((a) => (
              <Line
                key={a.libelle}
                label={a.libelle}
                note=""
                value={`${number(a.quantite)} ${units[a.unite as keyof typeof units] ?? a.unite}`}
                amount={a.total_centimes === null ? pr.noPrice : money(a.total_centimes)}
              />
            ))}
          </ul>
          {pricing.sans_achats.length > 0 && (
            <p className="pb-2.5 text-xs text-muted-foreground">{pr.suppliesUnknown}</p>
          )}
        </details>
      )}
    </section>
  );
}

/** Réponse en CSV (séparateur « ; », ouvert par Excel), sans rien envoyer au serveur. */
function downloadCsv(result: PlanChatResult) {
  const cell = (v: string | number | null) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const cents = (v: number | null) => (v === null ? null : number(v / 100));
  const head = [c.columns.label, c.columns.room, c.columns.quantity, ""];
  const priced = [...head, c.columns.unitPrice, c.columns.amount];
  const rows: (string | number | null)[][] = [[result.titre]];
  if (result.chiffrage) {
    rows.push(
      priced,
      ...result.chiffrage.lignes.map((l) => [
        l.libelle,
        l.piece,
        number(l.quantite),
        l.unite && units[l.unite],
        cents(l.prix_unitaire_centimes),
        cents(l.total_centimes),
      ]),
    );
  } else if (result.lignes.length > 0) {
    rows.push(head, ...result.lignes.map((l) => [l.libelle, l.piece, number(l.quantite), l.unite]));
  }
  const supplies = result.chiffrage?.achats ?? result.fournitures;
  if (supplies.length > 0) {
    rows.push(
      [],
      [c.supplies],
      priced,
      ...supplies.map((f) => [
        f.libelle,
        null,
        number(f.quantite),
        f.unite,
        cents(f.prix_unitaire_centimes),
        cents(f.total_centimes),
      ]),
    );
  }
  const csv = `\uFEFF${rows.map((r) => r.map(cell).join(";")).join("\r\n")}`;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = c.csvName(result.titre.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase());
  link.click();
  URL.revokeObjectURL(url);
}

/** « Ajouter au DPGF » : le lot, les lignes, et c'est fait. */
function AddToDpgf({
  tenderId,
  messageId,
  title,
  lines,
  lots,
  onClose,
  onDone,
}: {
  tenderId: string;
  messageId: string;
  title: string;
  lines: ChatDpgfLine[];
  lots: { key: string; label: string }[];
  onClose: () => void;
  onDone: (href: string) => void;
}) {
  const usable = lines.flatMap((l, i) => (l.unit ? [i] : []));
  const [chosen, setChosen] = useState(usable);
  // Rang du lot : un DPGF sans lots n'en a qu'un, sans nom.
  const [lot, setLot] = useState(() => {
    if (lots.length === 1) return 0;
    const trade = lines.find((l) => l.trade)?.trade;
    const codes = lots.map((l) => l.key);
    const guess =
      (codes.includes(trade ?? "") ? trade : findLot(title, lots)?.key) ??
      guessChatLot([title, ...lines.map((l) => l.label)], codes);
    return codes.indexOf(guess ?? "");
  });
  const [error, setError] = useState<string | null>(null);
  const [adding, startAdding] = useTransition();
  const id = useId();
  return (
    <Drawer open onClose={onClose} title={d.title} backLabel={d.cancel}>
      <label htmlFor={id} className="flex flex-col gap-1.5 text-sm font-semibold">
        {d.lot}
        <select
          id={id}
          value={lot}
          onChange={(e) => setLot(Number(e.target.value))}
          className={`${inputClasses} font-normal`}
        >
          {lot < 0 && <option value={-1}>{d.chooseLot}</option>}
          {lots.map((l, i) => (
            <option key={l.key} value={i}>
              {l.label}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="flex flex-col">
        <legend className="mb-1 text-sm font-semibold">{d.linesLabel}</legend>
        {lines.map((l, i) => (
          <label
            key={i}
            className={`flex min-h-11 items-start gap-3 border-t border-border py-2.5 text-sm ${l.unit ? "" : "text-muted-foreground"}`}
          >
            <input
              type="checkbox"
              disabled={!l.unit}
              checked={chosen.includes(i)}
              onChange={(e) =>
                setChosen(e.target.checked ? [...chosen, i] : chosen.filter((x) => x !== i))
              }
              className="mt-0.5 size-5 shrink-0 accent-primary"
            />
            <span className="flex min-w-0 flex-1 flex-col">
              <span>{l.label}</span>
              {l.room && <span className="text-xs text-muted-foreground">{l.room}</span>}
              {!l.unit && <span className="text-xs">{d.notMeasure}</span>}
            </span>
            <b className="whitespace-nowrap tabular-nums">
              {number(l.quantity)} {l.unit ? units[l.unit] : l.unitLabel}
            </b>
          </label>
        ))}
      </fieldset>
      <DrawerFooter>
        <div className="flex flex-col gap-2.5">
          {error && <Alert tone="error">{error}</Alert>}
          <Button
            type="button"
            disabled={adding || !lots[lot] || chosen.length === 0}
            onClick={() =>
              startAdding(async () => {
                const reply = await addChatToDpgf({
                  tenderId,
                  messageId,
                  lines: chosen,
                  lot: lots[lot]?.key ?? "",
                });
                if ("error" in reply) setError(reply.error);
                else onDone(reply.href);
              })
            }
          >
            {adding ? d.adding : d.confirm(chosen.length)}
          </Button>
        </div>
      </DrawerFooter>
    </Drawer>
  );
}

/**
 * Une réponse de MENAO (F-388, ADR 0557) : la phrase, puis ce qu'elle a produit, dans l'ordre où
 * l'artisan en a besoin. Des changements à appliquer, un chiffrage, un métré ; ce qu'il faut
 * vérifier ; le calcul, pour qui veut le voir.
 */
export function PlanChatAnswer({
  tenderId,
  messageId,
  content,
  result,
  lots,
  fromPlans,
  room,
  onApplied,
}: {
  tenderId: string;
  messageId: string;
  content: string;
  result: PlanChatResult | null;
  lots: { key: string; label: string }[];
  /** DPGF calculé des plans, et non reçu de l'architecte. */
  fromPlans: boolean;
  /** Montre une pièce sur le plan, quand il la connaît. */
  room: (name: string | null) => { onShow?: () => void; active?: boolean };
  onApplied: (actions: number[]) => void;
}) {
  const { tenderHref } = useTenderPlace();
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const actions = result?.actions ?? [];
  const pricing = result?.chiffrage ?? null;
  const metre = result?.lignes ?? [];
  const supplies = pricing ? [] : (result?.fournitures ?? []);
  const lines = result && actions.length === 0 ? chatDpgfLines(result, fromPlans) : [];
  const addable = lots.length > 0 && lines.some((l) => l.unit);
  const doneAt = added ?? (result?.ajoute_au_dpgf ? tenderHref(tenderId) : null);
  const table = metre.length > 0 && (
    <Lines items={metre}>
      {(l, i) => (
        <Line
          key={i}
          label={l.libelle}
          note={[l.piece, l.detail].filter(Boolean).join(" · ")}
          value={`${number(l.quantite)} ${l.unite}`}
          {...room(l.piece)}
        />
      )}
    </Lines>
  );
  return (
    <article className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4 shadow-card sm:p-5">
      <AnswerText text={content} />
      {actions.length > 0 && (
        <PlanChatChanges
          tenderId={tenderId}
          messageId={messageId}
          actions={actions}
          done={result?.actions_faites ?? []}
          onApplied={onApplied}
        />
      )}
      {pricing && pricing.lignes.length > 0 && <Pricing pricing={pricing} room={room} />}
      {metre.length > 0 &&
        (pricing ? (
          // Le métré explique les quantités du chiffrage : replié.
          <details className="border-t border-border">
            <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">
              {c.metre}
            </summary>
            {table}
          </details>
        ) : (
          <section aria-label={c.metre} className="flex flex-col">
            <Eyebrow>{result?.titre}</Eyebrow>
            {table}
          </section>
        ))}
      {supplies.length > 0 && (
        <section aria-label={c.supplies} className="flex flex-col">
          <Eyebrow>{c.supplies}</Eyebrow>
          <Lines items={supplies}>
            {(f, i) => (
              <Line
                key={i}
                label={f.libelle}
                note=""
                value={`${number(f.quantite)} ${f.unite}`}
                amount={f.total_centimes === null ? undefined : money(f.total_centimes)}
              />
            )}
          </Lines>
          {result?.total_centimes != null && (
            <p className="flex items-baseline justify-between border-t-2 border-border pt-2.5">
              <span className="text-sm font-semibold">{c.total}</span>
              <b className="text-lg tabular-nums">
                {money(result.total_centimes)} {c.ht}
              </b>
            </p>
          )}
        </section>
      )}
      {!!result?.a_verifier?.length && (
        <section
          aria-label={c.verify}
          className="rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning"
        >
          <p className="font-semibold">{c.verify}</p>
          <ul className="ml-4 list-disc">
            {result.a_verifier.map((point) => (
              <li key={point}>{point}</li>
            ))}
          </ul>
        </section>
      )}
      {!!result?.etapes.length && (
        <details className="text-[0.8438rem] text-label">
          <summary className="cursor-pointer font-semibold text-muted-foreground">
            {c.steps}
          </summary>
          <ul className="mt-2 flex flex-col gap-1 border-l-2 border-border pl-3">
            {result.etapes.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ul>
        </details>
      )}
      {(metre.length > 0 || supplies.length > 0 || pricing) && result && (
        <footer className="flex flex-wrap items-center gap-2">
          {addable &&
            (doneAt ? (
              <Link
                href={doneAt as Route}
                className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-success"
              >
                <CheckCircle2 aria-hidden="true" className="size-4" />
                {d.done}
                <ArrowRight aria-hidden="true" className="size-4" />
              </Link>
            ) : (
              <Button type="button" size="sm" block={false} onClick={() => setAdding(true)}>
                <ListPlus aria-hidden="true" className="size-4" />
                {d.open}
              </Button>
            ))}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            block={false}
            onClick={() => downloadCsv(result)}
          >
            <FileSpreadsheet aria-hidden="true" className="size-4" />
            {c.excel}
          </Button>
        </footer>
      )}
      {adding && result && (
        <AddToDpgf
          tenderId={tenderId}
          messageId={messageId}
          title={result.titre}
          lines={lines}
          lots={lots}
          onClose={() => setAdding(false)}
          onDone={(href) => {
            setAdding(false);
            setAdded(href);
          }}
        />
      )}
    </article>
  );
}
