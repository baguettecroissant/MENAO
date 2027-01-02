"use client";

import {
  sortTenders,
  TENDER_DUE_URGENT_DAYS,
  tenderDaysLeft,
  tenderListFigures,
  type TenderStatus,
} from "@menao/core";
import { Building2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ExampleBadge } from "@/components/pro/examples";
import { Ring } from "@/components/pro/live/live-kit";
import { TENDER_STATUSES, TENDER_TONES, tenderTone } from "@/components/pro/tender-tones";
import { fr } from "@/i18n/fr";
import type { TenderRow } from "@/lib/artisan/tenders";
import { formatDay } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

const t = fr.pro.tenders;
const b = t.board;
const euros = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});

const card = "rounded-card border border-border bg-surface shadow-card";
const focusRing = "focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

type Row = Pick<TenderRow, "id" | "name" | "client_name" | "due_on" | "status"> &
  Partial<Pick<TenderRow, "source_kind" | "with_plans" | "progress">>;

/**
 * Appels d'offres en cartes (lot 103, F-247, ADR 0445 ; liste d'origine : ADR 0287, exemples :
 * ADR 0365) : chiffres en tête, filtres par état, et pour chaque dossier son état en couleur, les
 * jours avant la remise, l'avancement du chiffrage et le total HT.
 * `openable` : en exemple, seuls ces dossiers ont une fiche.
 */
export function TenderList({
  tenders,
  base = "/pro",
  example = false,
  openable,
}: {
  tenders: readonly Row[];
  base?: string;
  example?: boolean;
  openable?: readonly string[];
}) {
  const [filter, setFilter] = useState<TenderStatus | null>(null);
  const now = new Date();
  const figures = tenderListFigures(tenders, now);
  const counts = Object.fromEntries(
    TENDER_STATUSES.map((s) => [s, tenders.filter((r) => r.status === s).length]),
  ) as Record<TenderStatus, number>;
  const sorted = sortTenders(tenders, now);
  const shown = filter ? sorted.filter((r) => r.status === filter) : sorted;
  const present = TENDER_STATUSES.filter((s) => counts[s] > 0);

  const cells = [
    { value: String(figures.toSubmit), label: b.toSubmit, warn: false },
    {
      value: figures.nextDueDays === null ? "—" : b.days(figures.nextDueDays),
      label: figures.nextDueDays === null ? b.noNextDue : b.nextDue,
      warn: figures.nextDueDays !== null,
    },
    {
      value: figures.submitted > 0 ? b.won(figures.won, figures.submitted) : "—",
      label: b.wonLabel,
      warn: false,
    },
  ];

  return (
    <section aria-labelledby="ao-liste" className="flex flex-col gap-4">
      <h2 id="ao-liste" className="sr-only">
        {t.listLabel}
      </h2>
      <div className="flex flex-wrap items-center gap-4">
        <dl
          aria-label={b.figuresLabel}
          className={`grid grid-cols-3 divide-x divide-border ${card} !rounded-[1.25rem]`}
        >
          {cells.map((c) => (
            <div
              key={c.label}
              className="flex flex-col-reverse justify-end px-4 py-3 sm:px-[1.125rem]"
            >
              <dt className="text-[0.8125rem] text-label">{c.label}</dt>
              <dd
                className="font-display text-[1.625rem] leading-tight font-extrabold tabular-nums"
                style={c.warn ? { color: TENDER_TONES.en_cours.fg } : undefined}
              >
                {c.value}
              </dd>
            </div>
          ))}
        </dl>
        {/* Un seul état : rien à filtrer. */}
        {present.length > 1 && (
          <div role="group" aria-label={b.filtersLabel} className="flex flex-wrap gap-2">
            <FilterPill
              active={filter === null}
              onClick={() => setFilter(null)}
              count={tenders.length}
            >
              {b.all}
            </FilterPill>
            {present.map((s) => (
              <FilterPill
                key={s}
                active={filter === s}
                onClick={() => setFilter(s)}
                count={counts[s]}
                tone={tenderTone(s)}
              >
                {b.filters[s]}
              </FilterPill>
            ))}
          </div>
        )}
      </div>

      {shown.length === 0 ? (
        <p className="text-sm text-muted-foreground">{b.none}</p>
      ) : (
        <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((tender) => (
            <li key={tender.id} className="min-w-0">
              <TenderCard
                tender={tender}
                href={
                  !openable || openable.includes(tender.id)
                    ? `${base}/demandes/appels-offres/${tender.id}`
                    : null
                }
                example={example}
                now={now}
              />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FilterPill({
  active,
  onClick,
  count,
  tone,
  children,
}: {
  active: boolean;
  onClick: () => void;
  count: number;
  tone?: { fg: string; bg: string };
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`inline-flex h-9 items-center gap-1.5 rounded-pill px-3.5 text-sm font-semibold whitespace-nowrap ${focusRing} ${
        active ? "bg-ink text-surface" : tone ? "" : "border border-border bg-surface"
      }`}
      style={!active && tone ? { color: tone.fg, backgroundColor: tone.bg } : undefined}
    >
      {!active && tone && <span aria-hidden="true" className="size-2 rounded-full bg-current" />}
      {children}
      <span className="opacity-70 tabular-nums">{count}</span>
    </button>
  );
}

function TenderCard({
  tender,
  href,
  example,
  now,
}: {
  tender: Row;
  href: string | null;
  example: boolean;
  now: Date;
}) {
  const tone = tenderTone(tender.status);
  const status = t.status[tender.status] ?? tender.status;
  const open = tender.status === "en_cours";
  const days = open ? tenderDaysLeft(tender.due_on, now) : null;
  const dueDate = tender.due_on ? formatDay(`${tender.due_on}T12:00:00Z`) : null;
  const p = tender.progress;
  const share = p && p.posts > 0 ? p.priced / p.posts : 0;
  const bar = tender.status === "en_cours" ? TENDER_TONES.en_cours.fg : tone.fg;
  const footer =
    tender.status === "envoye"
      ? b.sent
      : tender.status === "retenu"
        ? b.toQuote
        : tender.status === "perdu"
          ? b.lost
          : dueDate
            ? b.dueShort(dueDate)
            : null;
  const label = [
    tender.name,
    status,
    tender.client_name,
    days !== null ? (days < 0 ? b.late : b.daysLabel(days)) : dueDate ? b.dueShort(dueDate) : null,
  ]
    .filter(Boolean)
    .join(", ");

  const body = (
    <>
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-1"
        style={{ backgroundColor: tone.fg }}
      />
      <span className="flex items-start justify-between gap-3">
        <span className="flex min-w-0 flex-col gap-2">
          <span className="flex flex-wrap gap-1.5">
            <span
              className="inline-flex items-center gap-1.5 rounded-chip px-2.5 py-1 text-xs font-bold"
              style={{ color: tone.fg, backgroundColor: tone.bg }}
            >
              <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />
              {status}
            </span>
            {tender.source_kind && b.source[tender.source_kind] && (
              <span className="rounded-chip bg-background px-2.5 py-1 text-xs font-bold text-label">
                {tender.with_plans ? t.control.listChip : b.source[tender.source_kind]}
              </span>
            )}
            {example && <ExampleBadge />}
          </span>
          <span className="text-[1.03rem] leading-snug font-semibold">{tender.name}</span>
        </span>
        {days !== null ? (
          <Ring
            share={Math.max(0.08, Math.min(1, days / 30))}
            label={days < 0 ? "!" : b.days(days)}
            color={
              days <= TENDER_DUE_URGENT_DAYS ? "var(--color-danger)" : TENDER_TONES.en_cours.fg
            }
            size={50}
          />
        ) : (
          !open && (
            <span
              aria-hidden="true"
              className="flex size-[2.625rem] shrink-0 items-center justify-center rounded-[0.85rem]"
              style={{ color: tone.fg, backgroundColor: tone.bg }}
            >
              <tone.icon className="size-5" />
            </span>
          )
        )}
      </span>
      {tender.client_name && (
        <span className="-mt-1 flex items-center gap-1.5 text-[0.84rem] text-label">
          <Building2 aria-hidden="true" className="size-[0.95rem] shrink-0" />
          <span className="truncate">{tender.client_name}</span>
        </span>
      )}
      {p && p.lots.length > 0 && (
        <span className="flex flex-wrap gap-1.5">
          {p.lots.slice(0, 2).map((lot) => (
            <span
              key={lot}
              className="max-w-full truncate rounded-chip bg-background px-2.5 py-1 text-xs font-semibold text-label"
            >
              {lot}
            </span>
          ))}
          {p.lots.length > 2 && (
            <span className="rounded-chip bg-background px-2.5 py-1 text-xs font-semibold text-label">
              +{p.lots.length - 2}
            </span>
          )}
        </span>
      )}
      {/* Total et avancement ensemble ; un dossier sans poste dit ce qu'il reste à faire (F-395). */}
      <span className="mt-auto flex flex-col gap-2.5 border-t border-border pt-3">
        {p &&
          (p.posts > 0 ? (
            <>
              <span className="flex items-end justify-between gap-3">
                <span className="flex flex-col">
                  <span className="text-[0.78rem] text-muted-foreground">{b.totalHt}</span>
                  <span className="font-display text-[1.375rem] leading-tight font-extrabold tabular-nums">
                    {euros.format(Math.round(p.totalHtCents / 100))}
                  </span>
                </span>
                <span className="text-right text-[0.78rem] text-muted-foreground">
                  {b.progress(p.priced, p.posts)}
                </span>
              </span>
              <span className="block h-1.5 overflow-hidden rounded-pill bg-background">
                <span
                  className="block h-full rounded-pill"
                  style={{ width: `${Math.round(share * 100)}%`, backgroundColor: bar }}
                />
              </span>
            </>
          ) : (
            <span className="text-sm text-label">
              {tender.source_kind === "plan" ? b.noPostsPlan : b.noPosts}
            </span>
          ))}
        {footer && (
          <span
            className={`self-start text-[0.8125rem] font-semibold ${
              tender.status === "retenu"
                ? "rounded-pill bg-success px-3.5 py-2 text-white"
                : "text-label"
            }`}
          >
            {footer}
          </span>
        )}
      </span>
    </>
  );
  const className = `relative flex h-full flex-col gap-3 overflow-hidden p-[1.125rem] pt-5 ${card}`;
  return href ? (
    <Link
      href={href as AnyRoute}
      aria-label={label}
      className={`${className} transition-shadow hover:shadow-raised ${focusRing}`}
    >
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}
