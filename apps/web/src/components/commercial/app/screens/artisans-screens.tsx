"use client";

import { companyInitials, searchMarks, sireneDisplayName } from "@menao/core";
import { ArrowLeft, ChevronRight, LoaderCircle, Search, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { EnamelPlate } from "@/components/objects/enamel-plate";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  recentItems,
  recentQueries,
  rememberQuery,
  type RecentItem,
} from "@/lib/commercial/recent";
import { searchCommercial } from "@/lib/commercial/search-actions";
import type { SearchResults } from "@/lib/commercial/search-data";
import { formatDayMonth } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

/**
 * Fiche artisan, « Mes artisans » et recherche de l'espace commercial (F-325, ADR 0511), affichés
 * par le navigateur (navigation sans serveur, ADR 0418).
 */

const t = fr.commercialArtisans;
const s = fr.commercialSearch;

const card = "overflow-hidden rounded-[1.25rem] bg-surface shadow-card";
const TONES = {
  danger: "bg-danger-soft text-danger",
  warning: "bg-warning-soft text-warning",
  primary: "bg-primary-soft text-primary-strong",
  success: "bg-success-soft text-success",
  neutral: "bg-background text-label",
} as const;
type Tone = keyof typeof TONES;

function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

const eyebrow = "text-xs font-bold tracking-[0.08em] text-label uppercase";

// ---------------------------------------------------------------------------------------------
// Recherche

function Marked({ text, query }: { text: string; query: string }) {
  return (
    <>
      {searchMarks(text, query).map((p, i) =>
        p.mark ? (
          <mark key={i} className="rounded-[3px] bg-primary-soft px-px text-inherit">
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

type Group = "artisans" | "prepared" | "prospects" | "hot" | "base";

type Hit = {
  key: string;
  href: string;
  title: string;
  sub: string;
  badge?: { text: string; tone: Tone };
};

function hitsOf(results: SearchResults, group: Group): Hit[] {
  const city = (c: string | null) => sireneDisplayName(c) ?? "";
  switch (group) {
    case "artisans":
      return results.artisans.map((r) => ({
        key: r.id,
        href: `/commercial/artisans/${r.id}`,
        title: sireneDisplayName(r.nom) ?? r.nom,
        sub: [city(r.commune), r.attention ? t.attention[r.attention] : t.statuses[r.status]]
          .filter(Boolean)
          .join(" · "),
      }));
    case "prepared":
      return results.prepared.map((r) => ({
        key: r.id,
        href: "/commercial/inscriptions",
        title: sireneDisplayName(r.nom) ?? r.nom,
        sub: [r.first_name, s.preparedState[r.expired ? "expired" : r.opened ? "opened" : "sent"]]
          .filter(Boolean)
          .join(" · "),
      }));
    case "prospects":
      return results.prospects.map((r) => ({
        key: r.id,
        href: `/commercial/prospects/${r.id}`,
        title: sireneDisplayName(r.nom) ?? r.nom,
        sub: r.report
          ? s.reportMatch(r.report.length > 70 ? `${r.report.slice(0, 70)}…` : r.report)
          : city(r.commune),
        badge:
          r.next_action_at && new Date(r.next_action_at) < new Date()
            ? { text: s.relance, tone: "warning" }
            : undefined,
      }));
    case "hot":
      return results.hot.map((r) => ({
        key: r.id,
        href: `/commercial/contacts-chauds/${r.id}`,
        title: r.nom,
        sub: [r.trade, city(r.commune)].filter(Boolean).join(" · "),
      }));
    case "base":
      return results.base.map((r) => ({
        key: r.id,
        href: `/commercial/prospects/${r.id}`,
        title: sireneDisplayName(r.nom) ?? r.nom,
        sub: [city(r.commune), r.taken ? s.takenHint : s.freeHint].join(" · "),
        badge: r.taken ? { text: s.taken, tone: "neutral" } : { text: s.free, tone: "success" },
      }));
  }
}

const GROUPS: readonly Group[] = ["artisans", "prepared", "prospects", "hot", "base"];

function HitList({ hits, query }: { hits: Hit[]; query: string }) {
  return (
    <ul className={card}>
      {hits.map((h, i) => (
        <li key={h.key} className={i ? "border-t border-border" : ""}>
          <Link
            href={h.href as AnyRoute}
            className="flex items-center gap-3 px-4 py-3 hover:bg-primary-softer focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none focus-visible:ring-inset"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <b className="truncate text-[0.9375rem]">
                <Marked text={h.title} query={query} />
              </b>
              <span className="truncate text-[0.8125rem] text-muted-foreground">
                <Marked text={h.sub} query={query} />
              </span>
            </span>
            {h.badge ? (
              <Pill tone={h.badge.tone}>{h.badge.text}</Pill>
            ) : (
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function SearchScreen() {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResults | null>(null);
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [group, setGroup] = useState<Group | "tout">("tout");
  const [recent, setRecent] = useState<RecentItem[]>([]);
  const [queries, setQueries] = useState<string[]>([]);
  const asked = useRef(0);

  // Lu après l'hydratation : gardé sur ce téléphone seulement.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRecent(recentItems());
    setQueries(recentQueries());
    input.current?.focus();
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setResults(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    const ticket = ++asked.current;
    const timer = window.setTimeout(() => {
      searchCommercial(q)
        .then((r) => {
          if (ticket !== asked.current) return;
          setFailed(r === null);
          setResults(r);
          setGroup("tout");
          if (r) rememberQuery(q);
        })
        .catch(() => {
          if (ticket === asked.current) setFailed(true);
        })
        .finally(() => {
          if (ticket === asked.current) setLoading(false);
        });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query]);

  const counts = results
    ? Object.fromEntries(
        GROUPS.map((g) => [g, g === "base" ? results.base_count : results[g].length]),
      )
    : {};
  const total = results ? GROUPS.reduce((n, g) => n + (counts[g] ?? 0), 0) : 0;
  const shown = GROUPS.filter((g) => (group === "tout" || group === g) && (counts[g] ?? 0) > 0);
  const q = query.trim();

  return (
    <main className="min-h-dvh bg-background">
      <div className="sticky top-0 z-10 border-b border-border bg-surface">
        <div className="mx-auto flex w-full max-w-3xl items-center gap-2.5 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => router.back()}
            aria-label={s.close}
            className="flex size-11 shrink-0 items-center justify-center rounded-full hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <ArrowLeft aria-hidden="true" className="size-5" />
          </button>
          <label className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-full border-2 border-primary bg-primary-softer pr-1.5 pl-3.5">
            {loading ? (
              <LoaderCircle
                aria-hidden="true"
                className="size-4.5 shrink-0 animate-spin text-primary-strong"
              />
            ) : (
              <Search aria-hidden="true" className="size-4.5 shrink-0 text-primary-strong" />
            )}
            <span className="sr-only">{s.label}</span>
            <input
              ref={input}
              type="search"
              enterKeyHint="search"
              autoComplete="off"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={s.placeholder}
              className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  input.current?.focus();
                }}
                aria-label={s.clear}
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary-soft text-primary-strong"
              >
                <X aria-hidden="true" className="size-3.5" strokeWidth={2.5} />
              </button>
            )}
          </label>
        </div>
        {results && total > 0 && (
          <div
            role="group"
            aria-label={s.title}
            className="mx-auto flex w-full max-w-3xl gap-2 overflow-x-auto px-4 pb-3 sm:px-6"
          >
            {(["tout", ...GROUPS.filter((g) => (counts[g] ?? 0) > 0)] as const).map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={group === g}
                onClick={() => setGroup(g)}
                className={`min-h-9 shrink-0 rounded-full px-3.5 text-[0.8125rem] font-semibold whitespace-nowrap ${
                  group === g ? "bg-foreground text-white" : "border border-border bg-surface"
                }`}
              >
                {g === "tout" ? s.all(total) : s.filter(s.groups[g] ?? g, counts[g] ?? 0)}
              </button>
            ))}
          </div>
        )}
      </div>

      <div
        className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-5 sm:px-6"
        aria-live="polite"
      >
        {q.length < 2 ? (
          <>
            <section aria-labelledby="vus" className="flex flex-col gap-2">
              <h2 id="vus" className={eyebrow}>
                {s.recentTitle}
              </h2>
              {recent.length === 0 ? (
                <p className="text-sm text-muted-foreground">{s.recentEmpty}</p>
              ) : (
                <ul className={card}>
                  {recent.map((r, i) => (
                    <li key={`${r.kind}-${r.id}`} className={i ? "border-t border-border" : ""}>
                      <Link
                        href={
                          (r.kind === "artisan"
                            ? `/commercial/artisans/${r.id}`
                            : `/commercial/prospects/${r.id}`) as AnyRoute
                        }
                        className="flex items-center gap-3 px-4 py-3 hover:bg-primary-softer"
                      >
                        <EnamelPlate text={companyInitials(r.nom)} className="w-11 shrink-0" />
                        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                          <b className="truncate text-[0.9375rem]">{r.nom}</b>
                          <span className="truncate text-[0.8125rem] text-muted-foreground">
                            {r.sub}
                          </span>
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {formatDayMonth(r.at)}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            {queries.length > 0 && (
              <section aria-labelledby="dernieres" className="flex flex-col gap-2">
                <h2 id="dernieres" className={eyebrow}>
                  {s.historyTitle}
                </h2>
                <div className="flex flex-wrap gap-2">
                  {queries.map((x) => (
                    <button
                      key={x}
                      type="button"
                      onClick={() => setQuery(x)}
                      className="min-h-10 rounded-full border border-border bg-surface px-3.5 text-sm"
                    >
                      {x}
                    </button>
                  ))}
                </div>
              </section>
            )}
            <section aria-labelledby="raccourcis" className="flex flex-col gap-2">
              <h2 id="raccourcis" className={eyebrow}>
                {s.shortcutsTitle}
              </h2>
              <div className="grid grid-cols-2 gap-2.5">
                {(
                  [
                    ["artisans", "/commercial/artisans"],
                    ["prospects", "/commercial/prospects?filtre=miens"],
                  ] as const
                ).map(([key, href]) => (
                  <Link
                    key={key}
                    href={href as AnyRoute}
                    className="flex flex-col gap-1 rounded-[1.125rem] bg-surface p-3.5 shadow-card hover:bg-primary-softer"
                  >
                    <b className="text-[0.9375rem]">{s.shortcuts[key].title}</b>
                    <span className="text-[0.8125rem] text-muted-foreground">
                      {s.shortcuts[key].hint}
                    </span>
                  </Link>
                ))}
              </div>
            </section>
          </>
        ) : failed ? (
          <Alert tone="error">{s.error}</Alert>
        ) : !results ? (
          <p className="text-sm text-muted-foreground">{s.loading}</p>
        ) : total === 0 ? (
          <p className="text-sm text-muted-foreground">{s.none}</p>
        ) : (
          shown.map((g) => (
            <section key={g} aria-labelledby={`groupe-${g}`} className="flex flex-col gap-2">
              <h2 id={`groupe-${g}`} className={eyebrow}>
                {s.groups[g]}
              </h2>
              <HitList hits={hitsOf(results, g)} query={q} />
              {g === "base" && results.base_count > results.base.length && (
                <Link
                  href={`/commercial/prospects?q=${encodeURIComponent(q)}` as AnyRoute}
                  className="flex min-h-11 items-center justify-center text-sm font-semibold text-primary-strong"
                >
                  {s.baseMore(results.base_count >= 100 ? 100 : results.base_count)}
                </Link>
              )}
            </section>
          ))
        )}
      </div>
    </main>
  );
}
