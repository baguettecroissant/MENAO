"use client";

import {
  frenchSpacing,
  NOTE_SHOPS,
  noteAsText,
  type NoteMoney,
  type NotePost,
  noteHours,
  noteProfit,
  noteQuantity,
  noteShopping,
  type NoteShopping,
  noteTime,
  noteToBuy,
  noteTools,
  type QuoteNote,
  shopMapUrl,
} from "@menao/core";
import {
  Check,
  ChevronDown,
  Copy,
  Hourglass,
  LoaderCircle,
  Lock,
  MapPin,
  Pencil,
  Printer,
  TriangleAlert,
} from "lucide-react";
import { type ReactNode, useState } from "react";
import { Alert, Button, focusRing, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { askTechnicalNote, type TechnicalNoteView } from "@/lib/artisan/technical-note";
import { formatDayMonthAbbr, formatEuros } from "@/lib/format";
import { TechnicalNoteForm } from "./technical-note-form";

const t = fr.pro.note;
const CARD =
  "rounded-card border border-border bg-surface shadow-card print:rounded-none print:border-0 print:bg-transparent print:shadow-none";
const LINK = `inline-flex min-h-9 items-center gap-1.5 rounded-md text-sm font-semibold text-primary-strong hover:underline ${focusRing}`;

export function TechnicalNote({
  chantierId,
  view,
  note,
  onChange,
  onRetry,
  retrying,
}: {
  chantierId: string;
  view: TechnicalNoteView;
  note: QuoteNote;
  onChange: (view: TechnicalNoteView) => void;
  onRetry: () => void;
  retrying: boolean;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  // Repliée, la note tient sur un écran ; imprimée, tout est là.
  const [opened, setOpened] = useState<ReadonlySet<string>>(
    () => new Set(note.order[0]?.keys.slice(0, 1)),
  );
  const allOpen = note.posts.every((post) => opened.has(post.key));
  const toggle = (key: string) =>
    setOpened((before) => {
      const next = new Set(before);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  const { money, status, city } = view;
  const editable = view.editable && status === "prete";
  const posts = new Map(note.posts.map((post) => [post.key, post]));
  const shopping = noteShopping(note, money);
  const tools = noteTools(note);

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-[1.6875rem] leading-[1.12] sm:text-[2.125rem]">{t.title}</h1>
          <p className="text-muted-foreground">{[view.title, city].filter(Boolean).join(", ")}</p>
          <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm font-medium text-label">
            <Lock aria-hidden="true" className="size-3.5 shrink-0" />
            {t.private}
          </p>
        </div>
        <NoteActions note={note} title={view.title} />
      </header>

      {status === "preparation" && (
        <p
          role="status"
          className="flex items-center gap-2.5 rounded-input bg-primary-soft px-4 py-3 text-sm text-primary-strong print:hidden"
        >
          <LoaderCircle
            aria-hidden="true"
            className="size-4 shrink-0 animate-spin motion-reduce:animate-none"
          />
          {t.updating}
        </p>
      )}
      {status === "echec" && (
        <div className="flex flex-wrap items-center gap-3 print:hidden">
          <Alert tone="error">{t.staleFailed}</Alert>
          <Button
            type="button"
            variant="secondary"
            block={false}
            onClick={onRetry}
            disabled={retrying}
          >
            {t.retry}
          </Button>
        </div>
      )}

      <Figures note={note} money={money} shopping={shopping} />
      <FreeNote
        key={note.free ?? ""}
        chantierId={chantierId}
        text={note.free}
        editable={editable}
        onChange={onChange}
      />

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[minmax(0,1fr)_27rem] print:block print:space-y-5">
        <div className="relative order-2 flex min-w-0 flex-col gap-6 lg:order-1">
          {note.posts.length > 1 && (
            <button
              type="button"
              onClick={() => setOpened(new Set(allOpen ? [] : note.posts.map((p) => p.key)))}
              className={`${LINK} -mb-4 self-end print:hidden`}
            >
              {allOpen ? t.closeAll : t.openAll}
            </button>
          )}
          {note.order.map((step, at) => (
            <section key={`${at}-${step.title}`} className="flex flex-col gap-3">
              <h2 className="flex items-center gap-3 text-[1.3125rem] leading-tight">
                <span
                  aria-hidden="true"
                  className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-[0.9375rem] font-bold text-surface print:border print:border-ink print:bg-transparent print:text-ink"
                >
                  {at + 1}
                </span>
                {frenchSpacing(step.title)}
              </h2>
              <div className={`divide-y divide-border ${CARD}`}>
                {step.keys.map((key) => {
                  const post = posts.get(key);
                  if (!post) return null;
                  return editing === key ? (
                    <TechnicalNoteForm
                      key={key}
                      chantierId={chantierId}
                      post={post}
                      onSaved={(next) => {
                        onChange(next);
                        setEditing(null);
                      }}
                      onCancel={() => setEditing(null)}
                    />
                  ) : (
                    <Post
                      key={key}
                      post={post}
                      open={opened.has(key)}
                      onToggle={() => toggle(key)}
                      onEdit={editable ? () => setEditing(key) : undefined}
                    />
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        <div className="order-1 flex min-w-0 flex-col gap-5 lg:sticky lg:top-6 lg:order-2 lg:max-h-[calc(100dvh-3rem)] lg:overflow-y-auto print:static print:max-h-none print:overflow-visible">
          <Shopping groups={shopping} city={city} money={money} />
          {tools.length > 0 && (
            <Side id="note-tools" title={t.tools} count={t.toolCount(tools.length)}>
              <ul className="mt-3 columns-2 gap-x-5 text-[0.9375rem] lg:max-2xl:columns-1 print:columns-3">
                {tools.map((tool) => (
                  <li key={tool} className="flex break-inside-avoid gap-2.5 py-1">
                    <span
                      aria-hidden="true"
                      className="mt-1 size-4 shrink-0 rounded-[0.3rem] border-[1.5px] border-control"
                    />
                    {frenchSpacing(tool)}
                  </li>
                ))}
              </ul>
            </Side>
          )}
        </div>
      </div>
    </>
  );
}

function NoteActions({ note, title }: { note: QuoteNote; title: string }) {
  const [copied, setCopied] = useState<"done" | "failed" | null>(null);
  async function send() {
    // Sans aucun montant : elle peut partir à un équipier.
    const text = `${t.title}, ${title}\n\n${noteAsText(note)}`;
    if (matchMedia("(pointer: coarse)").matches && "share" in navigator) {
      await navigator.share({ text }).catch(() => undefined);
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
    setTimeout(() => setCopied(null), 4000);
  }
  return (
    <div className="flex flex-wrap items-center gap-2.5 print:hidden">
      <p role="status" className="sr-only">
        {copied === "done" ? t.copied : copied === "failed" ? t.copyFailed : ""}
      </p>
      <Button type="button" variant="secondary" block={false} onClick={send}>
        {copied === "done" ? (
          <Check aria-hidden="true" className="size-4" />
        ) : (
          <Copy aria-hidden="true" className="size-4" />
        )}
        {copied === "done" ? t.copied : copied === "failed" ? t.copyFailed : t.share}
      </Button>
      <Button type="button" block={false} onClick={() => window.print()}>
        <Printer aria-hidden="true" className="size-4" />
        {t.print}
      </Button>
    </div>
  );
}

/** Le temps, et pour le patron ce qu'il achète et ce qui lui reste. */
function Figures({
  note,
  money,
  shopping,
}: {
  note: QuoteNote;
  money: NoteMoney | null;
  shopping: NoteShopping;
}) {
  const { hoursMilli, days } = noteTime(note);
  const profit = noteProfit(money, note);
  const total = shopping.reduce((sum, group) => sum + (group.totalCents ?? 0), 0);
  const items = shopping.flatMap((group) => group.items);
  const priceless = items.filter((item) => item.totalCents === null).length;
  const figures = [
    { label: t.time, value: t.days(days), hint: t.timeHint(noteHours(hoursMilli), note.crew) },
    ...(money && total > 0
      ? [
          {
            label: t.purchases,
            value: formatEuros(total),
            hint: priceless ? t.priceless(priceless) : t.purchasesHint,
          },
        ]
      : []),
    ...(money && profit
      ? [
          {
            label: t.left,
            value: formatEuros(profit.leftCents),
            hint: money.costless ? t.costless(money.costless) : t.leftHint,
          },
        ]
      : []),
  ];
  return (
    <dl
      className={`grid divide-y divide-border sm:auto-cols-fr sm:grid-flow-col sm:divide-x sm:divide-y-0 ${CARD} print:grid-flow-col`}
    >
      {figures.map((figure) => (
        <div key={figure.label} className="flex flex-col gap-0.5 px-5 py-4 print:px-0">
          <dt className="text-sm text-label">{figure.label}</dt>
          <dd className="font-display text-[1.625rem] leading-tight font-extrabold tracking-[-0.03em] tabular-nums">
            {figure.value}
          </dd>
          <dd className="text-sm text-muted-foreground">{figure.hint}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Le mot de l'artisan à son équipe : code du portail, clés, où se garer. */
function FreeNote({
  chantierId,
  text,
  editable,
  onChange,
}: {
  chantierId: string;
  text: string | null;
  editable: boolean;
  onChange: (view: TechnicalNoteView) => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const [state, setState] = useState<"saving" | "failed" | null>(null);
  if (draft === null) {
    if (!text) {
      return editable ? (
        <button
          type="button"
          onClick={() => setDraft("")}
          className={`${LINK} self-start print:hidden`}
        >
          <Pencil aria-hidden="true" className="size-4" />
          {t.addFree}
        </button>
      ) : null;
    }
    return (
      <div className={`flex items-start justify-between gap-4 px-5 py-4 print:p-0 ${CARD}`}>
        <p className="whitespace-pre-line">{text}</p>
        {editable && (
          <button
            type="button"
            onClick={() => setDraft(text)}
            className={`${LINK} shrink-0 print:hidden`}
          >
            <Pencil aria-hidden="true" className="size-4" />
            {t.edit}
          </button>
        )}
      </div>
    );
  }
  return (
    <form
      className={`flex flex-col gap-3 p-5 ${CARD}`}
      onSubmit={async (event) => {
        event.preventDefault();
        setState("saving");
        try {
          const next = await askTechnicalNote(chantierId, { action: "corriger", mot: draft });
          if (next.status !== "prete") throw new Error();
          setDraft(null);
          setState(null);
          onChange(next);
        } catch {
          setState("failed");
        }
      }}
    >
      <label htmlFor="note-free" className="text-sm font-semibold">
        {t.freeLabel}
      </label>
      <textarea
        id="note-free"
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        rows={3}
        maxLength={3000}
        placeholder={t.freeHint}
        autoFocus
        className={`${inputClasses} py-3`}
      />
      {state === "failed" && <Alert tone="error">{t.saveFailed}</Alert>}
      <div className="flex flex-wrap gap-2.5">
        <Button type="submit" block={false} disabled={state === "saving"}>
          {state === "saving" ? t.saving : t.save}
        </Button>
        <Button type="button" variant="secondary" block={false} onClick={() => setDraft(null)}>
          {t.cancel}
        </Button>
      </div>
    </form>
  );
}

function Shopping({
  groups,
  city,
  money,
}: {
  groups: NoteShopping;
  city: string | null;
  money: NoteMoney | null;
}) {
  const guessed = groups.some((group) => group.items.some((item) => !item.known));
  return (
    <Side
      id="note-shopping"
      title={t.shopping}
      count={t.count(groups.reduce((sum, group) => sum + group.items.length, 0))}
    >
      {groups.length === 0 && <p className="mt-2 text-muted-foreground">{t.nothingToBuy}</p>}
      {guessed && <p className="mt-1 text-sm text-muted-foreground">{t.guessed}</p>}
      <div className="mt-3 flex flex-col gap-5">
        {groups.map((group) => {
          const shop = NOTE_SHOPS[group.shop];
          return (
            <div key={group.supplier ?? group.shop} className="break-inside-avoid-page">
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-sans text-[0.9375rem] font-bold tracking-normal">
                  {group.supplier ?? shop.label}
                </h3>
                {group.totalCents !== null && (
                  <span className="text-sm font-semibold tabular-nums">
                    {formatEuros(group.totalCents)}
                  </span>
                )}
              </div>
              {group.supplier ? (
                <p className="text-[0.8125rem] text-muted-foreground">{t.usual}</p>
              ) : (
                <p className="text-[0.8125rem] text-muted-foreground">
                  {t.chains(shop.chains)}{" "}
                  <a
                    href={shopMapUrl(group.shop, city)}
                    target="_blank"
                    rel="noreferrer"
                    className={`inline-flex items-center gap-1 font-semibold text-primary-strong hover:underline print:hidden ${focusRing}`}
                  >
                    <MapPin aria-hidden="true" className="size-3.5" />
                    {t.near}
                  </a>
                </p>
              )}
              <ul className="mt-1.5 divide-y divide-border">
                {group.items.map((item) => {
                  const price = money?.prices[item.key];
                  return (
                    <li key={item.key} className="flex justify-between gap-4 py-2">
                      <span className="flex min-w-0 flex-col">
                        <span className="text-[0.9375rem] leading-snug">
                          {frenchSpacing(item.name)}
                        </span>
                        <span className="text-[0.8125rem] text-muted-foreground">
                          {[
                            item.reference && t.reference(item.reference),
                            item.buy.packs !== null &&
                              item.buy.quantityMilli !== item.quantityMilli &&
                              t.need(noteQuantity(item.quantityMilli, item.unit)),
                            price?.lastPaidCents &&
                              price.lastPaidOn &&
                              t.lastPaid(
                                formatEuros(price.lastPaidCents),
                                formatDayMonthAbbr(price.lastPaidOn),
                              ),
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </span>
                      <span className="flex max-w-[45%] shrink-0 flex-col items-end text-right">
                        <b className="text-[0.9375rem] leading-snug tabular-nums">
                          {noteToBuy(item)}
                        </b>
                        {item.totalCents !== null && (
                          <span className="text-[0.8125rem] text-muted-foreground tabular-nums">
                            {formatEuros(item.totalCents)}
                          </span>
                        )}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </Side>
  );
}

/** Liste de droite : ouverte sur ordinateur, repliée sur téléphone. */
function Side({
  id,
  title,
  count,
  children,
}: {
  id: string;
  title: string;
  count: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby={id} className={`p-5 print:p-0 ${CARD}`}>
      <h2 id={id} className="hidden text-[1.1875rem] leading-tight lg:block print:block">
        {title}
      </h2>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={`-my-2 flex min-h-11 w-full items-center gap-3 rounded-md text-left lg:hidden print:hidden ${focusRing}`}
      >
        <span className="flex-1 font-display text-[1.1875rem] font-extrabold tracking-[-0.02em]">
          {title}
        </span>
        <span className="text-sm text-muted-foreground">{count}</span>
        <Chevron open={open} />
      </button>
      <div className={open ? "" : "hidden lg:block print:block"}>{children}</div>
    </section>
  );
}

const Chevron = ({ open }: { open: boolean }) => (
  <ChevronDown
    aria-hidden="true"
    className={`size-5 shrink-0 text-subtle-foreground transition-transform motion-reduce:transition-none print:hidden ${open ? "rotate-180" : ""}`}
  />
);

function Post({
  post,
  open,
  onToggle,
  onEdit,
}: {
  post: NotePost;
  open: boolean;
  onToggle: () => void;
  onEdit?: () => void;
}) {
  return (
    <article className="relative px-5 py-4 print:break-inside-avoid-page print:px-0">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-0.5">
          <h3 className="font-sans text-[1.0625rem] leading-snug font-bold tracking-normal">
            {/* Toute la ligne s'ouvre d'un toucher. */}
            <button
              type="button"
              aria-expanded={open}
              onClick={onToggle}
              className={`text-left after:absolute after:inset-x-0 after:top-0 ${open ? "after:h-16" : "after:bottom-0"} ${focusRing} rounded-md`}
            >
              {frenchSpacing(post.title)}
            </button>
            {post.isOption && (
              <span className="font-normal text-muted-foreground"> {t.option}</span>
            )}
          </h3>
          <p className="text-[0.9375rem] tabular-nums">
            <b>{noteQuantity(post.quantityMilli, post.unit)}</b>
            {post.calculation && (
              <span className="text-muted-foreground"> · {frenchSpacing(post.calculation)}</span>
            )}
          </p>
        </div>
        <p className="shrink-0 text-right text-[0.9375rem] leading-snug font-semibold tabular-nums">
          {noteHours(post.hoursMilli)}
          {post.people > 1 && (
            <span className="block text-[0.8125rem] font-normal text-muted-foreground">
              {t.people(post.people)}
            </span>
          )}
        </p>
        <Chevron open={open} />
      </div>
      <div className={`mt-3 flex-col gap-3 ${open ? "flex" : "hidden print:flex"}`}>
        {post.steps.length > 0 && (
          <ol className="flex list-decimal flex-col gap-1 pl-5 text-[0.9375rem] marker:font-semibold marker:text-muted-foreground">
            {post.steps.map((step) => (
              <li key={step} className="pl-1">
                {frenchSpacing(step)}
              </li>
            ))}
          </ol>
        )}
        {post.drying && (
          <p className="flex gap-2.5 text-[0.9375rem]">
            <Hourglass aria-hidden="true" className="mt-1 size-4 shrink-0 text-label" />
            {frenchSpacing(post.drying)}
          </p>
        )}
        {post.watch.length > 0 && (
          <ul className="flex flex-col gap-1.5 rounded-input bg-[#fff7ed] px-4 py-3 text-[0.9375rem] print:border print:border-border print:bg-transparent">
            {post.watch.map((point) => (
              <li key={point} className="flex gap-2.5">
                <TriangleAlert
                  aria-label={t.watch}
                  className="mt-1 size-4 shrink-0 text-[#c2410c]"
                />
                {frenchSpacing(point)}
              </li>
            ))}
          </ul>
        )}
        {(post.materials.length > 0 || post.tools.length > 0) && (
          <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
            {post.materials.length > 0 && (
              <div>
                <dt className="font-semibold">{t.materials}</dt>
                <dd className="text-muted-foreground">
                  {post.materials
                    .map(
                      (m) => `${frenchSpacing(m.name)} (${noteQuantity(m.quantityMilli, m.unit)})`,
                    )
                    .join(", ")}
                </dd>
              </div>
            )}
            {post.tools.length > 0 && (
              <div>
                <dt className="font-semibold">{t.toolsOf}</dt>
                <dd className="text-muted-foreground">{post.tools.join(", ")}</dd>
              </div>
            )}
          </dl>
        )}
        {(onEdit || post.corrected) && (
          <div className="flex flex-wrap items-center gap-x-4 print:hidden">
            {onEdit && (
              <button type="button" onClick={onEdit} className={LINK}>
                <Pencil aria-hidden="true" className="size-4" />
                {t.correct}
                <span className="sr-only"> : {post.title}</span>
              </button>
            )}
            {post.corrected && <span className="text-sm text-muted-foreground">{t.corrected}</span>}
          </div>
        )}
      </div>
    </article>
  );
}
