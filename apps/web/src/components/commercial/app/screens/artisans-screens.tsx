"use client";

import {
  artisanCallTip,
  formatFrenchPhone,
  searchMarks,
  sireneDisplayName,
  skyMoment,
  type ArtisanAttention,
} from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronRight,
  ExternalLink,
  LoaderCircle,
  MessageCircle,
  Phone,
  Search,
  X,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { notFound, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { ScreenProps } from "@/components/app/screens";
import { SearchLink } from "@/components/commercial/search-link";
import { facadeOf } from "@/components/commercial/street/facades";
import { ShopFront } from "@/components/commercial/street/street";
import { EmptyState } from "@/components/empty-state";
import { EnamelPlate } from "@/components/objects/enamel-plate";
import { PencilBox, RealObject } from "@/components/objects/objects";
import { PageLoading } from "@/components/page-loading";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { commercialQuery } from "@/lib/commercial/queries";
import {
  recentItems,
  recentQueries,
  rememberItem,
  rememberQuery,
  type RecentItem,
} from "@/lib/commercial/recent";
import { searchCommercial } from "@/lib/commercial/search-actions";
import type { SearchResults } from "@/lib/commercial/search-data";
import type { ArtisanFiche, ArtisanRow } from "@/lib/commercial/views/artisans";
import { formatDayMonth, formatDayTime } from "@/lib/format";

/**
 * Fiche artisan, « Mes artisans » et recherche de l'espace commercial (F-325, ADR 0511), affichés
 * par le navigateur (navigation sans serveur, ADR 0418).
 */

const t = fr.commercialArtisans;
const s = fr.commercialSearch;
const stepLabels = fr.admin.stalled.steps as Record<string, string>;

const card = "overflow-hidden rounded-[1.25rem] bg-surface shadow-card";
const eyebrow = "text-xs font-bold tracking-[0.08em] text-label uppercase";
const backLink =
  "inline-flex min-h-11 items-center gap-1.5 self-start text-sm font-semibold text-primary-strong";

/** Priorité des artisans « à suivre » : ce qui bloque d'abord. */
const ATTENTION_ORDER: readonly ArtisanAttention[] = [
  "impaye",
  "bloque",
  "invisible",
  "fin_essai",
  "verification",
  "calme",
];

const TONES = {
  danger: "bg-danger-soft text-danger",
  warning: "bg-warning-soft text-warning",
  primary: "bg-primary-soft text-primary-strong",
  success: "bg-success-soft text-success",
  neutral: "bg-background text-label",
} as const;
type Tone = keyof typeof TONES;

const ATTENTION_TONE: Record<ArtisanAttention, Tone> = {
  impaye: "danger",
  bloque: "danger",
  invisible: "neutral",
  fin_essai: "warning",
  verification: "primary",
  calme: "neutral",
};

const initials = (name: string) =>
  name
    .replace(/\b(SARL|SAS|SASU|EURL|EI|SA)\b/gi, "")
    .split(/[\s'’-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join("");

function Pill({ tone, children }: { tone: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-semibold whitespace-nowrap ${TONES[tone]}`}
    >
      {children}
    </span>
  );
}

const planName = (code: string | null | undefined) => (code ? (t.plans[code] ?? code) : "");

/** Ligne secondaire et pastille d'un artisan de la liste. */
function rowState(row: ArtisanRow): { sub: string; badge: string; tone: Tone } {
  if (row.attention) {
    return {
      sub: t.attention[row.attention] ?? "",
      badge: t.badges[row.attention] ?? "",
      tone: ATTENTION_TONE[row.attention],
    };
  }
  if (row.sub_status === "active") {
    return {
      sub: row.first_paid_at
        ? t.subscribedSince(planName(row.plan_code), formatDayMonth(row.first_paid_at))
        : t.subscribed(planName(row.plan_code)),
      badge: t.badges.abonne ?? "",
      tone: "success",
    };
  }
  if (row.sub_status === "trialing" && row.trial_end) {
    return {
      sub: t.trialEnds(formatDayMonth(row.trial_end)),
      badge: t.badges.essai ?? "",
      tone: "primary",
    };
  }
  return { sub: t.statuses[row.status] ?? row.status, badge: "", tone: "neutral" };
}

function ArtisanLine({ row, first }: { row: ArtisanRow; first: boolean }) {
  const state = rowState(row);
  const name = sireneDisplayName(row.nom) ?? row.nom;
  const place = [row.metier, sireneDisplayName(row.commune)].filter(Boolean).join(" · ");
  return (
    <li className={first ? "" : "border-t border-border"}>
      <Link
        href={`/commercial/artisans/${row.id}` as Route}
        className="flex items-center gap-3 px-4 py-3 hover:bg-primary-softer focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none focus-visible:ring-inset"
      >
        <EnamelPlate text={initials(name)} className="w-11 shrink-0" />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <b className="truncate text-[0.9375rem]">{name}</b>
          <span className="truncate text-[0.8125rem] text-muted-foreground">
            {state.sub || place}
          </span>
        </span>
        {state.badge && <Pill tone={state.tone}>{state.badge}</Pill>}
      </Link>
    </li>
  );
}

// ---------------------------------------------------------------------------------------------
// Mes artisans

type Filter = "suivre" | "essai" | "abonnes" | "tous";

export function ArtisansScreen() {
  const { data: view } = useQuery(commercialQuery("artisans"));
  const rows = useMemo(() => view?.rows ?? [], [view]);
  const follow = useMemo(
    () =>
      rows
        .filter((r) => r.attention)
        .sort(
          (a, b) =>
            ATTENTION_ORDER.indexOf(a.attention as ArtisanAttention) -
            ATTENTION_ORDER.indexOf(b.attention as ArtisanAttention),
        ),
    [rows],
  );
  const [chosen, setChosen] = useState<Filter | null>(null);
  if (!view) return <PageLoading />;
  const filter: Filter = chosen ?? (follow.length ? "suivre" : "tous");
  const lists: Record<Filter, ArtisanRow[]> = {
    suivre: follow,
    essai: rows.filter((r) => r.sub_status === "trialing"),
    abonnes: rows.filter((r) => r.sub_status === "active" || r.sub_status === "past_due"),
    tous: rows,
  };
  const shown = lists[filter];
  const recent = filter === "suivre" ? rows.filter((r) => !r.attention).slice(0, 5) : [];

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10 xl:max-w-app xl:px-10">
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-display text-[1.875rem] leading-[1.05] font-extrabold tracking-[-0.035em] sm:text-[2.5rem]">
            {t.title}
          </h1>
          <SearchLink className="max-lg:hidden" />
        </div>
        {view.kind === "suspended" ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : rows.length === 0 ? (
          <EmptyState illustration="documents" className="py-8">
            {t.empty}
          </EmptyState>
        ) : (
          <>
            <p className="-mt-2 text-sm text-muted-foreground">
              {t.intro(rows.length, follow.length)}
            </p>
            <div
              role="group"
              aria-label={t.filtersLabel}
              className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0"
            >
              {(["suivre", "essai", "abonnes", "tous"] as const).map((f) => (
                <button
                  key={f}
                  type="button"
                  aria-pressed={filter === f}
                  onClick={() => setChosen(f)}
                  className={`min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold whitespace-nowrap focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
                    filter === f
                      ? "bg-foreground text-white"
                      : "border border-border bg-surface text-foreground"
                  }`}
                >
                  {f === "tous" ? t.filters[f] : `${t.filters[f]} · ${lists[f].length}`}
                </button>
              ))}
            </div>
            <div
              className={`grid grid-cols-1 items-start gap-5 xl:gap-8 ${shown.length > 0 && recent.length > 0 ? "xl:grid-cols-2" : ""}`}
            >
              {shown.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t.emptyFilter}</p>
              ) : (
                <section aria-labelledby="artisans-liste" className="flex flex-col gap-2">
                  <h2 id="artisans-liste" className={eyebrow}>
                    {filter === "suivre" ? t.sections.suivre : t.filters[filter]}
                  </h2>
                  <ul className={card}>
                    {shown.map((row, i) => (
                      <ArtisanLine key={row.id} row={row} first={i === 0} />
                    ))}
                  </ul>
                </section>
              )}
              {recent.length > 0 && (
                <section aria-labelledby="artisans-recents" className="flex flex-col gap-2">
                  <h2 id="artisans-recents" className={eyebrow}>
                    {t.sections.recents}
                  </h2>
                  <ul className={card}>
                    {recent.map((row, i) => (
                      <ArtisanLine key={row.id} row={row} first={i === 0} />
                    ))}
                  </ul>
                </section>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  );
}

// ---------------------------------------------------------------------------------------------
// Fiche d'un artisan

function daysAgo(day: string | null): string {
  const f = t.fiche;
  if (!day) return f.never;
  const today = new Date().toISOString().slice(0, 10);
  const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
  if (day === today) return f.today;
  if (day === yesterday) return f.yesterday;
  return formatDayMonth(`${day}T12:00:00Z`);
}

const JOURNEY = [
  "first_visit_at",
  "prepared_at",
  "signed_up_at",
  "submitted_at",
  "validated_at",
  "first_paid_at",
] as const;

export function ArtisanScreen({ params }: ScreenProps) {
  const id = params.id ?? "";
  const { data: view } = useQuery(commercialQuery("artisan", id));
  const a = view?.kind === "fiche" ? view.fiche : null;
  useEffect(() => {
    if (!a) return;
    rememberItem({
      kind: "artisan",
      id: a.id,
      nom: sireneDisplayName(a.nom) ?? a.nom,
      sub: [fr.commercialSearch.kinds.artisan, sireneDisplayName(a.commune)]
        .filter(Boolean)
        .join(" · "),
    });
  }, [a]);
  if (!view) return <PageLoading />;
  if (view.kind === "suspended") return <Alert tone="error">{fr.commercialSpace.suspended}</Alert>;
  if (view.kind === "absent" || !a) notFound();
  return <ArtisanFicheView a={a} now={view.now} />;
}

/** Rideau de son atelier : levé une fois validé et visible, baissé s'il est suspendu. */
function shopLift(a: ArtisanFiche): number {
  if (a.status === "valide") return a.visible ? 1 : 0.6;
  return { en_verification: 0.6, brouillon: 0.24 }[a.status] ?? 0;
}

function ArtisanFicheView({ a, now }: { a: ArtisanFiche; now: string }) {
  const f = t.fiche;
  const name = sireneDisplayName(a.nom) ?? a.nom;
  const sub = a.subscription;
  const tip = artisanCallTip({
    status: a.status,
    attention: a.attention,
    activity: a.activity,
    subscriptionStatus: sub?.status ?? null,
  });
  const trialPending = sub?.status === "trialing" && !a.journey.first_paid_at && sub.trial_end;
  const steps = JOURNEY.filter((k) => a.journey[k]);
  const levels = f.levels;
  const activity: { label: string; value: string; tone: "good" | "warn" | "calm" }[] = [
    {
      label: f.activity.demandes,
      value: levels.demandes?.[a.activity.demandes] ?? "",
      tone: a.activity.demandes === "aucune" ? "calm" : "good",
    },
    {
      label: f.activity.reponses,
      value: levels.reponses?.[a.activity.reponses ?? "none"] ?? "",
      tone: a.activity.reponses === "en_attente" ? "warn" : a.activity.reponses ? "good" : "calm",
    },
    {
      label: f.activity.devis,
      value: levels.devis?.[a.activity.devis] ?? "",
      tone: a.activity.devis === "ce_mois" ? "good" : "calm",
    },
    {
      label: f.activity.lastSeen,
      value: daysAgo(a.activity.last_seen),
      tone: a.attention === "calme" ? "warn" : a.activity.last_seen ? "good" : "calm",
    },
  ];
  const dot = { good: "bg-success", warn: "bg-warning", calm: "bg-border-strong" } as const;

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10 xl:max-w-app xl:px-10">
        <Link href={"/commercial/artisans" as Route} className={backLink}>
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>

        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2 xl:gap-8">
          <div className="flex min-w-0 flex-col gap-5">
            {/* Son atelier dans la rue : son nom sur l'enseigne, le rideau selon son état (ADR 0538). */}
            <header className="flex flex-col overflow-clip rounded-card bg-surface shadow-card">
              <ShopFront
                name={name}
                facade={facadeOf(a.metier)}
                lift={shopLift(a)}
                moment={skyMoment(new Date(now))}
              />
              <div className="flex flex-col gap-3 p-4 sm:p-6">
                <div className="flex min-w-0 flex-col gap-1">
                  <h1 className="font-display text-[1.5625rem] leading-[1.1] font-extrabold tracking-[-0.03em] sm:text-[2rem]">
                    {name}
                  </h1>
                  <span className="text-sm text-muted-foreground">
                    {[
                      a.metier,
                      [sireneDisplayName(a.commune), a.code_postal ? `(${a.code_postal})` : null]
                        .filter(Boolean)
                        .join(" "),
                      [a.first_name, a.last_name ? `${a.last_name[0]}.` : null]
                        .filter(Boolean)
                        .join(" "),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {a.attention && (
                    <Pill tone={ATTENTION_TONE[a.attention]}>{t.attention[a.attention]}</Pill>
                  )}
                  {sub?.status === "trialing" && sub.trial_end && a.attention !== "fin_essai" && (
                    <Pill tone="primary">{t.trialEnds(formatDayMonth(sub.trial_end))}</Pill>
                  )}
                  {sub?.status === "trialing" && sub.trial_end && a.attention === "fin_essai" && (
                    <Pill tone="warning">{t.trialEnds(formatDayMonth(sub.trial_end))}</Pill>
                  )}
                  {a.status === "valide" && a.visible && <Pill tone="success">{f.visible}</Pill>}
                  {a.status !== "valide" &&
                    a.attention !== "bloque" &&
                    a.attention !== "verification" && (
                      <Pill tone="neutral">{t.statuses[a.status] ?? a.status}</Pill>
                    )}
                  {sub?.plan_code && (
                    <Pill tone="primary">{f.planBadge(planName(sub.plan_code))}</Pill>
                  )}
                </div>
              </div>
            </header>

            <div className="grid grid-cols-3 gap-2">
              {a.phone ? (
                <a
                  href={`tel:${a.phone}`}
                  className="flex flex-col items-center gap-1.5 rounded-[1.125rem] bg-primary px-1 py-3 text-[0.8125rem] font-semibold text-white focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none"
                >
                  <Phone aria-hidden="true" className="size-5" />
                  {f.call}
                </a>
              ) : (
                <span className="flex flex-col items-center gap-1.5 rounded-[1.125rem] bg-surface px-1 py-3 text-[0.8125rem] font-semibold text-muted-foreground shadow-card">
                  <Phone aria-hidden="true" className="size-5" />
                  {f.call}
                </span>
              )}
              {a.phone ? (
                <a
                  href={`sms:${a.phone}`}
                  className="flex flex-col items-center gap-1.5 rounded-[1.125rem] bg-surface px-1 py-3 text-[0.8125rem] font-semibold shadow-card focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                >
                  <MessageCircle aria-hidden="true" className="size-5 text-primary-strong" />
                  {f.message}
                </a>
              ) : (
                <span className="flex flex-col items-center gap-1.5 rounded-[1.125rem] bg-surface px-1 py-3 text-[0.8125rem] font-semibold text-muted-foreground shadow-card">
                  <MessageCircle aria-hidden="true" className="size-5" />
                  {f.message}
                </span>
              )}
              {a.slug ? (
                <a
                  href={`/artisans/${a.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex flex-col items-center gap-1.5 rounded-[1.125rem] bg-surface px-1 py-3 text-[0.8125rem] font-semibold shadow-card focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                >
                  <ExternalLink aria-hidden="true" className="size-5 text-primary-strong" />
                  {f.publicPage}
                </a>
              ) : a.prospect_id ? (
                <Link
                  href={`/commercial/prospects/${a.prospect_id}` as Route}
                  className="flex flex-col items-center gap-1.5 rounded-[1.125rem] bg-surface px-1 py-3 text-[0.8125rem] font-semibold shadow-card focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                >
                  <ExternalLink aria-hidden="true" className="size-5 text-primary-strong" />
                  {f.prospect}
                </Link>
              ) : (
                <span className="flex flex-col items-center gap-1.5 rounded-[1.125rem] bg-surface px-1 py-3 text-[0.8125rem] font-semibold text-muted-foreground shadow-card">
                  <ExternalLink aria-hidden="true" className="size-5" />
                  {f.publicPage}
                </span>
              )}
            </div>

            {tip && (
              <section className="flex items-center gap-4 rounded-card bg-surface p-4 shadow-card sm:px-6">
                <RealObject name="combine" className="size-14" />
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className={eyebrow}>{f.tipTitle}</span>
                  <p className="text-[0.9375rem] leading-relaxed">{f.tips[tip]}</p>
                </div>
              </section>
            )}

            {a.missing.length > 0 && (
              <section aria-labelledby="fiche-manque" className="flex flex-col gap-2">
                <h2 id="fiche-manque" className={eyebrow}>
                  {f.missingTitle}
                </h2>
                <ul className={`${card} px-4 py-1`}>
                  {a.missing.map((m, i) => (
                    <li
                      key={m}
                      className={`py-3 text-sm first-letter:uppercase ${i ? "border-t border-border" : ""}`}
                    >
                      {stepLabels[m] ?? m}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-labelledby="fiche-activite" className="flex flex-col gap-2">
              <h2 id="fiche-activite" className={eyebrow}>
                {f.activityTitle}
              </h2>
              <ul className={card}>
                {activity.map((row, i) => (
                  <li
                    key={row.label}
                    className={`flex items-center gap-3 px-4 py-3 text-sm ${i ? "border-t border-border" : ""}`}
                  >
                    <span
                      aria-hidden="true"
                      className={`size-2.5 shrink-0 rounded-full ${dot[row.tone]}`}
                    />
                    <span className="flex-1">{row.label}</span>
                    <b className={row.tone === "warn" ? "text-warning" : ""}>{row.value}</b>
                  </li>
                ))}
              </ul>
              <p className="px-1 text-xs text-muted-foreground">{f.activityNote}</p>
            </section>
          </div>

          <div className="flex min-w-0 flex-col gap-5">
            {(steps.length > 0 || trialPending) && (
              <section aria-labelledby="fiche-parcours" className="flex flex-col gap-2">
                <h2 id="fiche-parcours" className={eyebrow}>
                  {f.journeyTitle}
                </h2>
                <ol className={`${card} flex flex-col gap-3.5 p-4`}>
                  {steps.map((k) => (
                    <li key={k} className="flex items-start gap-3">
                      <PencilBox state="fait" className="size-5.5" />
                      <span className="flex flex-col gap-0.5">
                        <b className="text-sm">{f.journey[k]}</b>
                        <span className="text-[0.8125rem] text-muted-foreground">
                          {formatDayMonth(a.journey[k] as string)}
                        </span>
                      </span>
                    </li>
                  ))}
                  {trialPending && (
                    <li className="flex items-start gap-3">
                      <PencilBox state="todo" className="size-5.5" />
                      <span className="flex flex-col gap-0.5">
                        <b className="text-sm">{f.journey.first_paid_at}</b>
                        <span className="text-[0.8125rem] text-muted-foreground">
                          {f.trialPending(formatDayMonth(sub.trial_end as string))}
                        </span>
                      </span>
                    </li>
                  )}
                </ol>
              </section>
            )}

            <section aria-labelledby="fiche-primes" className="flex flex-col gap-2">
              <h2 id="fiche-primes" className={eyebrow}>
                {f.bonusesTitle}
              </h2>
              {a.bonuses.length === 0 ? (
                <p className="text-sm text-muted-foreground">{f.bonusesEmpty}</p>
              ) : (
                <ul className={card}>
                  {a.bonuses.map((b, i) => (
                    <li
                      key={`${b.kind}-${i}`}
                      className={`flex items-center gap-3 px-4 py-3 ${i ? "border-t border-border" : ""}`}
                    >
                      <span className="flex flex-1 flex-col gap-0.5">
                        <b className="text-sm">{f.bonusKinds[b.kind] ?? b.kind}</b>
                        <span className="text-[0.8125rem] text-muted-foreground">
                          {b.status === "payee" && b.paid_at
                            ? f.bonusStatus.payee(formatDayMonth(b.paid_at))
                            : b.status === "validee"
                              ? f.bonusStatus.validee
                              : b.validate_after
                                ? f.bonusStatus.en_attente(formatDayMonth(b.validate_after))
                                : ""}
                        </span>
                      </span>
                      <b className={b.status === "payee" ? "" : "text-muted-foreground"}>
                        {(b.amount_cents / 100).toLocaleString("fr-FR", {
                          maximumFractionDigits: 0,
                        })}{" "}
                        €
                      </b>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section aria-labelledby="fiche-historique" className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-3">
                <h2 id="fiche-historique" className={eyebrow}>
                  {f.historyTitle}
                </h2>
                {a.prospect_id && (
                  <Link
                    href={`/commercial/prospects/${a.prospect_id}` as Route}
                    className="text-[0.8125rem] font-semibold text-primary-strong"
                  >
                    {f.addReport}
                  </Link>
                )}
              </div>
              {a.history.length === 0 ? (
                <p className="text-sm text-muted-foreground">{f.historyEmpty}</p>
              ) : (
                <ul className={`${card} flex flex-col p-4`}>
                  {a.history.map((h, i) => (
                    <li
                      key={`${h.at}-${i}`}
                      className={`flex flex-col gap-0.5 ${i ? "mt-3 border-t border-border pt-3" : ""}`}
                    >
                      <span className="text-xs text-muted-foreground">
                        {formatDayTime(h.at)} · {f.history[h.kind] ?? h.kind}
                      </span>
                      <span className="text-sm break-words">
                        {h.kind === "alerte"
                          ? (f.historyAlerts[h.text ?? ""] ?? h.text)
                          : h.kind === "inscription"
                            ? (f.historyVia[h.text ?? ""] ?? h.text)
                            : h.kind === "visite"
                              ? ((fr.commercialField.stop.outcomes as Record<string, string>)[
                                  h.text ?? ""
                                ] ?? h.text)
                              : h.text}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {a.notes && (
              <section aria-labelledby="fiche-notes" className="flex flex-col gap-2">
                <h2 id="fiche-notes" className={eyebrow}>
                  {f.notesTitle}
                </h2>
                <p className={`${card} p-4 text-sm whitespace-pre-line`}>{a.notes}</p>
              </section>
            )}

            <section aria-labelledby="fiche-entreprise" className="flex flex-col gap-2">
              <h2 id="fiche-entreprise" className={eyebrow}>
                {f.companyTitle}
              </h2>
              <dl className={`${card} grid grid-cols-[auto_minmax(0,1fr)] px-4 text-sm`}>
                {(
                  [
                    [f.company.legal, sireneDisplayName(a.raison_sociale)],
                    [f.company.boss, [a.first_name, a.last_name].filter(Boolean).join(" ") || null],
                    [f.company.phone, a.phone ? formatFrenchPhone(a.phone) : null],
                    [
                      f.company.zone,
                      a.zone ? f.company.zoneValue(a.zone.label, a.zone.radius_km) : null,
                    ],
                    [f.company.created, a.creation_year ? String(a.creation_year) : null],
                    [f.company.siret, a.siret],
                  ] as const
                )
                  .filter(([, v]) => v)
                  .map(([label, value], i) => (
                    <div key={label} className="contents">
                      <dt
                        className={`py-3 pr-4 text-muted-foreground ${i ? "border-t border-border" : ""}`}
                      >
                        {label}
                      </dt>
                      <dd
                        className={`py-3 text-right break-words ${i ? "border-t border-border" : ""}`}
                      >
                        {value}
                      </dd>
                    </div>
                  ))}
              </dl>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}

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
            href={h.href as Route}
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
                            : `/commercial/prospects/${r.id}`) as Route
                        }
                        className="flex items-center gap-3 px-4 py-3 hover:bg-primary-softer"
                      >
                        <EnamelPlate text={initials(r.nom)} className="w-11 shrink-0" />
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
                    href={href as Route}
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
                  href={`/commercial/prospects?q=${encodeURIComponent(q)}` as Route}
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
