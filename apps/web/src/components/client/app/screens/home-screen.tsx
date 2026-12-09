"use client";

import {
  shortTitle,
  clientHomeFigures,
  isChantierFinished,
  logementProgress,
  upcomingIntervention,
  seasonIdeas,
  tradeDomain,
  type ChantierStatus,
  type ClientTodo,
  type ClientTodoKind,
  type LogementItem,
} from "@menao/core";
import {
  CLIENT_HERO_GRADIENT,
  CLIENT_NAV_COLORS,
  CLIENT_TODO_TONES,
  LOGEMENT_COLORS,
} from "@menao/ui-tokens";
import { useQuery } from "@tanstack/react-query";
import {
  BadgeCheck,
  Building2,
  CalendarDays,
  CircleCheck,
  FileText,
  Flower2,
  Heart,
  Leaf,
  MessageCircle,
  MessageSquareText,
  Search,
  ShieldCheck,
  Snowflake,
  SunMedium,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { AppDownloadModal } from "@/components/app-shell/app-download-modal";
import { FinishedChantierCard, type ClientChantier } from "@/components/chantier/chantier-card";
import { ChantierCover } from "@/components/chantier/chantier-parts";
import { ChantierStatusTag } from "@/components/chantier/chantier-status-tag";
import {
  CLIENT_TODO_ICONS,
  clientTodoAmount,
  clientTodoHref,
  type ClientTodoRow,
} from "@/components/chantier/client-todo-list";
import { CountUp } from "@/components/client/space/count-up";
import { LightBackdrop, LightMark } from "@/components/client/space/light-hero";
import { ChantierGauge, IconChip, TradePill, tradePhoto } from "@/components/client/space/parts";
import { EmptyState } from "@/components/empty-state";
import { PageLoading } from "@/components/page-loading";
import { ArtisanPhoto } from "@/components/project/artisan-photo";
import { DraftSearches } from "@/components/project/draft-searches";
import { PendingRequests } from "@/components/project/my-requests";
import { NeedForm } from "@/components/project/need-form";
import { SlotProposals } from "@/components/project/slot-proposals";
import { ButtonLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { chantierTag } from "@/lib/chantier/view";
import { clientKey, clientQuery } from "@/lib/client/queries";
import type { HomeView } from "@/lib/client/views";
import { useLiveRefresh, type LiveTable } from "@/lib/query/use-live-refresh";
import {
  formatDayInline,
  formatDayMonth,
  formatDayRelative,
  formatDayShort,
  formatTime,
  formatToday,
  keepHyphens,
} from "@/lib/format";

const t = fr.clientSpace;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const eurosRound = new Intl.NumberFormat("fr-FR", {
  style: "currency",
  currency: "EUR",
  maximumFractionDigits: 0,
});
const monthName = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "Europe/Paris" });
const parisMonth = new Intl.DateTimeFormat("en-US", { month: "numeric", timeZone: "Europe/Paris" });

const asMap = (record: Record<string, string>) => new Map(Object.entries(record));
const normalize = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Pastilles de métiers du bandeau : les demandes les plus courantes. */
const HERO_TRADES: readonly [code: string, emoji: string][] = [
  ["electricien", "⚡"],
  ["plombier", "💧"],
  ["chauffagiste", "🔥"],
  ["peintre", "🎨"],
  ["macon", "🧱"],
  ["menuisier", "🚪"],
];

const LIVE_HOME: readonly LiveTable[] = [{ table: "notifications" }, { table: "requests" }];

/**
 * Accueil du particulier (F-12, lot 96 « espace vivant », ADR 0435), affiché par le navigateur
 * (ADR 0417). Nouveau particulier : bandeau « Bonjour » et saisie directe, étapes, idées du mois,
 * Mon logement et garanties. Avec des chantiers : la chose à faire en tête, quatre chiffres, puis
 * les chantiers filtrés (en cours, demandes, terminés).
 */
export function HomeScreen() {
  const { data } = useQuery(clientQuery("accueil"));
  // En direct (P2-9) : créneaux proposés, réponses et devis arrivent sans recharger la page. Les
  // notifications du client suivent chaque action de l'artisan ; les règles d'accès filtrent.
  useLiveRefresh("accueil-client", "particulier", LIVE_HOME, clientKey("accueil"));
  const [now] = useState(() => new Date());
  if (!data) return <PageLoading />;
  const isNew = data.chantiers.length === 0 && data.requests.length === 0;
  return (
    <main>
      {data.appDownload && (
        <AppDownloadModal
          qr={data.appDownload.qr}
          appStoreUrl={data.appDownload.appStoreUrl}
          playStoreUrl={data.appDownload.playStoreUrl}
        />
      )}
      <div className="mx-auto flex w-full max-w-app animate-menao-fade-up flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8 motion-reduce:animate-none">
        {isNew ? <NewClientHome data={data} now={now} /> : <ActiveHome data={data} now={now} />}
      </div>
    </main>
  );
}

// ---------- Nouveau particulier ----------

function NewClientHome({ data, now }: { data: HomeView; now: Date }) {
  const month = Number(parisMonth.format(now)) - 1;
  return (
    <>
      <Hero data={data} now={now} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {data.proposals.length > 0 && <SlotProposals proposals={data.proposals} />}
          <Steps />
          <Ideas month={month} now={now} />
          {data.drafts.length > 0 && <DraftSearches drafts={data.drafts} />}
        </div>
        <aside className="flex flex-col gap-4">
          <LogementCard logement={data.logement} />
          <Guarantees />
        </aside>
      </div>
    </>
  );
}

function Hero({ data, now }: { data: HomeView; now: Date }) {
  return (
    <section
      aria-labelledby="bonjour"
      style={{ background: CLIENT_HERO_GRADIENT.css }}
      className="relative overflow-hidden rounded-[1.75rem] px-5 py-7 text-white sm:px-10 sm:py-10 lg:min-h-[30rem] lg:py-12"
    >
      <LightBackdrop mood={data.heroMood} />
      <div className="relative flex items-center lg:min-h-[24rem]">
        <div className="flex w-full min-w-0 flex-col gap-4 lg:max-w-[38rem]">
          <div className="flex items-start justify-between gap-4">
            <div className="flex flex-col gap-2">
              <span className="text-sm font-semibold text-white/85">{formatToday(now)}</span>
              <h1
                id="bonjour"
                className="font-display text-[2.25rem] leading-[1.05] font-bold tracking-tight sm:text-[2.75rem]"
              >
                {t.hello(data.firstName)}
              </h1>
            </div>
            <LightMark mood={data.heroMood} className="-my-3 -mr-3 w-32 lg:hidden" />
          </div>
          <p className="max-w-2xl text-[0.9375rem] leading-relaxed text-white/90 sm:text-[1.0625rem]">
            <span className="sm:hidden">{t.hero.introShort}</span>
            <span className="max-sm:hidden">{t.hero.intro}</span>
          </p>
          <div>
            <NeedForm
              trades={data.trades}
              variant="hero"
              chips={(selected, toggle) => (
                <div
                  role="group"
                  aria-label={t.hero.chipsLabel}
                  className="flex w-full flex-wrap gap-2"
                >
                  {HERO_TRADES.filter(([code]) => data.trades.some((tr) => tr.code === code)).map(
                    ([code, emoji]) => (
                      <button
                        key={code}
                        type="button"
                        aria-pressed={selected === code}
                        onClick={() => toggle(code)}
                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-white/30 bg-white/15 px-3.5 text-sm font-semibold text-white transition-colors hover:bg-white/25 focus-visible:ring-4 focus-visible:ring-white/40 focus-visible:outline-none aria-pressed:bg-white aria-pressed:text-primary-strong"
                      >
                        <span aria-hidden="true">{emoji}</span>
                        {tradeDomain(code)}
                      </button>
                    ),
                  )}
                </div>
              )}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

const STEP_ICONS: readonly [LucideIcon, { fg: string; bg: string }][] = [
  [MessageSquareText, CLIENT_NAV_COLORS.accueil],
  [Users, { fg: "#c2410c", bg: "#ffedd5" }],
  [FileText, CLIENT_NAV_COLORS.messages],
];

function Steps() {
  return (
    <section
      aria-labelledby="comment"
      className="rounded-card border border-border bg-surface p-5 shadow-card sm:p-6"
    >
      <h2 id="comment" className="text-lg font-bold tracking-tight">
        {t.steps.title}
      </h2>
      <ol className="mt-5 grid gap-5 sm:grid-cols-3">
        {t.steps.items.map(([title, text], i) => {
          const [Icon, color] = STEP_ICONS[i]!;
          return (
            <li key={title} className="relative flex flex-col gap-2">
              <div className="flex items-center">
                <span className="relative">
                  <IconChip color={color} className="size-14 rounded-2xl">
                    <Icon className="size-6" />
                  </IconChip>
                  <span
                    aria-hidden="true"
                    style={{ backgroundColor: color.fg }}
                    className="absolute -top-2 -right-2 flex size-6 items-center justify-center rounded-full text-xs font-bold text-white ring-2 ring-surface"
                  >
                    {i + 1}
                  </span>
                </span>
                {i < 2 && (
                  <span
                    aria-hidden="true"
                    className="mx-2 hidden h-px flex-1 border-t-2 border-dashed border-border sm:block"
                  />
                )}
              </div>
              <h3 className="mt-1 font-sans text-base font-bold">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{text}</p>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** Icône de la saison : hiver, printemps, été, automne. */
function seasonIcon(month: number): { Icon: LucideIcon; color: string } {
  if (month >= 2 && month <= 4) return { Icon: Flower2, color: "#be185d" };
  if (month >= 5 && month <= 7) return { Icon: SunMedium, color: "#c2410c" };
  if (month >= 8 && month <= 10) return { Icon: Leaf, color: "#a16207" };
  return { Icon: Snowflake, color: "#0284c7" };
}

function Ideas({ month, now }: { month: number; now: Date }) {
  const { Icon, color } = seasonIcon(month);
  return (
    <section aria-labelledby="idees" className="flex flex-col gap-3.5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="idees" className="flex items-center gap-2 text-lg font-bold tracking-tight">
          <Icon aria-hidden="true" style={{ color }} className="size-[1.125rem]" />
          {t.ideas.title(monthName.format(now))}
        </h2>
        <Link href="/metiers" className="text-sm font-semibold text-primary-strong hover:underline">
          {t.ideas.all}
        </Link>
      </div>
      <ul className="-mx-4 flex snap-x gap-3.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:px-0 lg:grid-cols-4 4xl:grid-cols-6">
        {seasonIdeas(month).map((idea) => {
          const photo = tradePhoto(idea.trade);
          return (
            <li key={idea.id} className="w-[11.5rem] shrink-0 snap-start sm:w-auto">
              <Link
                href={
                  `/mon-espace/nouvelle-demande?q=${encodeURIComponent(idea.need)}&metier=${idea.trade}` as Route
                }
                aria-label={t.ideas.ask(idea.title)}
                className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-card transition-shadow hover:shadow-raised focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
              >
                {photo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- photos précompressées, sans optimisation payante (spec §4.4)
                  <img src={photo} alt="" loading="lazy" className="h-36 w-full object-cover" />
                ) : (
                  <ChantierCover url={null} trade={idea.trade} compact className="h-36 w-full" />
                )}
                <TradePill
                  code={idea.trade}
                  label={idea.domain}
                  small
                  className="absolute top-2.5 left-2.5"
                />
                <span className="flex flex-col gap-0.5 px-3.5 py-3">
                  <b className="text-[0.90625rem] leading-snug font-bold">{idea.title}</b>
                  <span className="text-[0.8125rem] text-muted-foreground">{idea.hint}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const LOGEMENT_ITEMS: readonly LogementItem[] = ["adresse", "type", "surface", "chauffage"];

/** Valeur d'une rubrique de « Mon logement », une fois renseignée. */
function logementValue(item: LogementItem, l: NonNullable<HomeView["logement"]>): string {
  const lt = t.logement;
  switch (item) {
    case "adresse":
      return [l.adresse, l.ville_nom].filter(Boolean).join(", ");
    case "type":
      return [
        l.type ? lt.types[l.type] : null,
        l.type === "appartement" && l.etage !== null ? lt.floor(l.etage) : null,
      ]
        .filter(Boolean)
        .join(", ");
    case "surface":
      return [l.surface_m2 ? `${l.surface_m2} m²` : null, l.annee_construction]
        .filter(Boolean)
        .join(" · ");
    case "chauffage":
      return l.chauffage ? (lt.chauffages[l.chauffage] ?? "") : "";
  }
}

export function LogementCard({ logement }: { logement: HomeView["logement"] }) {
  const progress = logementProgress(logement);
  const lc = t.logementCard;
  return (
    <section
      aria-labelledby="mon-logement"
      className="flex flex-col gap-3.5 rounded-card border border-border bg-surface p-5 shadow-card"
    >
      <div className="flex items-center gap-3">
        <IconChip color={CLIENT_NAV_COLORS.logement} className="size-11 rounded-[0.875rem]">
          <Building2 className="size-[1.375rem]" />
        </IconChip>
        <div className="flex flex-col">
          <h2 id="mon-logement" className="font-sans text-base font-bold">
            {lc.title}
          </h2>
          <span className="text-[0.8125rem] text-muted-foreground">
            {lc.progress(progress.done, progress.total)}
          </span>
        </div>
      </div>
      <span
        role="progressbar"
        aria-label={lc.title}
        aria-valuemin={0}
        aria-valuemax={progress.total}
        aria-valuenow={progress.done}
        className="h-1.5 overflow-hidden rounded-full bg-border/70"
      >
        <span
          className="block h-full rounded-full transition-[width] duration-500"
          style={{
            width: `${(progress.done / progress.total) * 100}%`,
            backgroundColor: LOGEMENT_COLORS.bar,
          }}
        />
      </span>
      <p className="text-[0.84375rem] leading-relaxed text-label">{lc.text}</p>
      <ul className="flex flex-col gap-2.5">
        {LOGEMENT_ITEMS.map((item) => {
          const done = progress.items[item] && logement;
          return (
            <li key={item} className="flex items-center gap-2.5 text-[0.84375rem]">
              <CircleCheck
                aria-hidden="true"
                className={`size-[1.0625rem] shrink-0 ${done ? "text-success" : "text-border-strong"}`}
              />
              <span className="flex-1 text-label">{lc.items[item]}</span>
              <span
                className={`max-w-[55%] truncate text-right ${done ? "font-semibold text-foreground" : "text-muted-foreground"}`}
              >
                {done ? logementValue(item, logement) : lc.toComplete}
              </span>
            </li>
          );
        })}
      </ul>
      <ButtonLink href="/mon-espace/logement" variant="secondary" size="md">
        {progress.done === progress.total ? lc.see : lc.complete}
      </ButtonLink>
    </section>
  );
}

const GUARANTEE_ICONS: readonly [LucideIcon, { fg: string; bg: string }][] = [
  [ShieldCheck, CLIENT_NAV_COLORS.messages],
  [Heart, CLIENT_NAV_COLORS.artisans],
  [Wallet, CLIENT_NAV_COLORS.accueil],
];

function Guarantees() {
  return (
    <section
      aria-labelledby="garanties"
      className="flex flex-col gap-3.5 rounded-card border border-border bg-surface p-5 shadow-card"
    >
      <h2 id="garanties" className="text-base font-bold tracking-tight">
        {t.guarantees.title}
      </h2>
      <ul className="flex flex-col gap-3.5">
        {t.guarantees.items.map(([title, text], i) => {
          const [Icon, color] = GUARANTEE_ICONS[i]!;
          return (
            <li key={title} className="flex items-start gap-3">
              <IconChip color={color} className="size-[2.125rem] rounded-[0.6875rem]">
                <Icon className="size-[1.0625rem]" />
              </IconChip>
              <span className="flex flex-col gap-0.5">
                <b className="text-[0.875rem] font-semibold">{title}</b>
                <span className="text-[0.8125rem] leading-snug text-muted-foreground">{text}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------- Avec des chantiers ----------

type Tab = "active" | "requests" | "finished";

function ActiveHome({ data, now }: { data: HomeView; now: Date }) {
  const maps = useMemo(
    () => ({
      photos: asMap(data.photoUrls),
      projectPhotos: asMap(data.projectPhotoUrls),
      avatars: asMap(data.avatars),
      chantierOf: asMap(data.chantierOf),
      cancelled: new Set(data.cancelledByClient),
      reviewed: new Set(data.reviewedChantiers),
      slotsWaiting: new Set(data.proposals.map((p) => p.requestId)),
    }),
    [data],
  );
  // Sans chantier en cours, les demandes envoyées s'ouvrent d'abord (lot 107) : sinon l'accueil
  // d'un client qui vient d'envoyer sa première demande paraîtrait vide.
  const [tab, setTab] = useState<Tab>(() =>
    !data.chantiers.some((c) => !isChantierFinished(c.status as ChantierStatus)) &&
    data.requests.some((r) => !r.chantier_id)
      ? "requests"
      : "active",
  );
  const [query, setQuery] = useState("");
  const { chantiers, requests, todos } = data;
  // Créneaux proposés par un artisan : une action du client, comptée avec « À faire ».
  const waiting = todos.length + data.proposals.length;
  const active = chantiers.filter((c) => !isChantierFinished(c.status as ChantierStatus));
  const finished = chantiers.filter((c) => isChantierFinished(c.status as ChantierStatus));
  const pending = requests.filter((r) => !r.chantier_id);
  const needle = normalize(query.trim());
  const match = (...texts: (string | null | undefined)[]) =>
    !needle || normalize(texts.filter(Boolean).join(" ")).includes(needle);
  const shownActive = active.filter((c) => match(c.title, c.artisan_name, c.trade_label));
  const shownFinished = finished.filter((c) => match(c.title, c.artisan_name, c.trade_label));
  const shownRequests = requests.filter(
    (r) => r.chantier_id || match(r.summary, r.trade_label, r.artisan_name),
  );
  const shownPending = shownRequests.filter((r) => !r.chantier_id);
  const photoOf = (path: string | null) => (path ? (maps.photos.get(path) ?? null) : null);
  // Chiffres de l'accueil (ADR 0251), mêmes règles que l'application (`clientHomeFigures`).
  // Lot 107 : seuls le prochain passage et le total payé restent, le reste doublait le bandeau
  // (choses à faire) ou les onglets (chantiers en cours).
  const figures = clientHomeFigures(
    chantiers.map((c) => ({ ...c, status: c.status as ChantierStatus })),
    now,
  );
  const tabs: [Tab, string, number][] = [
    ["active", t.filters.active, active.length],
    ["requests", t.filters.requests, pending.length],
    ["finished", t.filters.finished, finished.length],
  ];
  const finishedOn = new Map(chantiers.map((c) => [c.chantier_id, c.finished_at]));

  const figureTiles = (
    <dl className={`grid grid-cols-2 gap-3 ${todos.length > 0 ? "lg:grid-cols-1" : ""}`}>
      <Figure
        label={t.figures.next}
        value={
          figures.next
            ? `${formatDayRelative(figures.next.at, t.figures)} · ${formatTime(figures.next.at)}`
            : "—"
        }
        hint={
          figures.next
            ? [figures.next.artisan, figures.next.title].filter(Boolean).join(" · ")
            : null
        }
      />
      <Figure
        label={t.figures.paid}
        value={<CountUp value={Math.round(figures.paidCents / 100)} format={eurosRound.format} />}
        hint={t.figures.paidHint}
      />
    </dl>
  );

  return (
    <>
      <section
        aria-labelledby="bonjour"
        style={{ background: CLIENT_HERO_GRADIENT.css }}
        className="relative overflow-hidden rounded-[1.75rem] px-5 py-6 text-white sm:px-8 sm:py-7"
      >
        <div className="relative flex items-center gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <span className="text-sm font-semibold text-white/85">{formatToday(now)}</span>
            <h1
              id="bonjour"
              className="font-display text-[2rem] leading-[1.05] font-bold tracking-tight sm:text-[2.5rem]"
            >
              {t.hello(data.firstName)}
            </h1>
            <p className="text-[0.9375rem] text-white/90 sm:text-base">
              {waiting > 0 ? t.todoCount(waiting) : t.upToDate}
            </p>
          </div>
          <LightMark mood={data.heroMood} className="-my-6 -mr-4 w-28 sm:-my-8 sm:-mr-2 sm:w-40" />
        </div>
      </section>

      {/* Rendez-vous à choisir (point 16) : une action qui attend le client, en tête comme « À faire ». */}
      {data.proposals.length > 0 && <SlotProposals proposals={data.proposals} />}

      {todos.length > 0 ? (
        <div className="grid items-start gap-4 lg:grid-cols-3 lg:gap-5">
          <section
            aria-labelledby="a-faire"
            className="overflow-hidden rounded-card border border-border bg-surface shadow-card lg:col-span-2"
          >
            <h2
              id="a-faire"
              className="px-4 pt-4 pb-1.5 font-display text-[1.1875rem] font-bold tracking-tight sm:px-5 sm:text-xl"
            >
              {t.todoTitle}
            </h2>
            <ul>
              {todos.map((todo, i) => (
                <li
                  key={`${todo.kind}-${todo.row.chantier_id}`}
                  className={i > 0 ? "border-t border-border" : undefined}
                >
                  <TodoRow
                    todo={todo}
                    validUntil={data.quoteDates[todo.row.chantier_id]?.validUntil}
                    finishedAt={finishedOn.get(todo.row.chantier_id) ?? null}
                  />
                </li>
              ))}
            </ul>
          </section>
          {figureTiles}
        </div>
      ) : (
        figureTiles
      )}

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div
          role="tablist"
          aria-label={t.filters.label}
          className="flex self-start rounded-full border border-border bg-surface p-1 shadow-card"
        >
          {tabs.map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={tab === key}
              onClick={() => setTab(key)}
              className="min-h-10 rounded-full px-3.5 text-sm font-semibold whitespace-nowrap text-label transition-colors hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none aria-selected:bg-foreground aria-selected:text-surface sm:px-4 sm:text-[0.9375rem]"
            >
              {label} · {count}
            </button>
          ))}
        </div>
        <label className="flex h-11 items-center gap-2 rounded-input border border-border bg-surface px-3.5 text-muted-foreground focus-within:ring-4 focus-within:ring-primary/20 sm:w-72">
          <Search aria-hidden="true" className="size-4 shrink-0" />
          <span className="sr-only">{t.filters.searchLabel}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.filters.search}
            className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground sm:text-sm"
          />
        </label>
      </div>

      <div role="tabpanel" aria-label={tabs.find(([key]) => key === tab)?.[1]}>
        {tab === "active" &&
          (shownActive.length > 0 ? (
            <ul className="grid gap-5 lg:grid-cols-2 2xl:grid-cols-3 4xl:grid-cols-4">
              {shownActive.map((c) => (
                <li key={c.chantier_id} className="flex">
                  <ChantierTile
                    c={c}
                    tradeCode={data.tradeCodes[c.project_id] ?? null}
                    photoUrl={photoOf(c.photo_path)}
                    avatarUrl={maps.avatars.get(c.artisan_id) ?? null}
                    quoteDates={data.quoteDates[c.chantier_id] ?? null}
                    workSlots={data.workSlots[c.chantier_id] ?? []}
                    now={now}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState illustration="chantiers" className="py-8">
              {needle ? t.filters.none : t.filters.empty.active}
            </EmptyState>
          ))}
        {/* Demandes en attente : seulement sous leur onglet (lot 107), plus sous les chantiers. */}
        {tab === "requests" && (
          <div className="flex flex-col gap-8">
            {shownPending.length > 0 ? (
              <section aria-label={t.pending}>
                <PendingRequests
                  rows={shownRequests}
                  photoUrls={maps.projectPhotos}
                  avatarUrls={maps.avatars}
                  now={now}
                  cancelledByClient={maps.cancelled}
                  chantierOf={maps.chantierOf}
                  slotsWaiting={maps.slotsWaiting}
                />
              </section>
            ) : (
              <EmptyState illustration="demandes" className="py-8">
                {needle ? t.filters.none : t.filters.empty.requests}
              </EmptyState>
            )}
            {data.drafts.length > 0 && <DraftSearches drafts={data.drafts} />}
          </div>
        )}
        {tab === "finished" &&
          (shownFinished.length > 0 ? (
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 3xl:grid-cols-4 4xl:grid-cols-5">
              {shownFinished.map((c) => (
                <li key={c.chantier_id}>
                  <FinishedChantierCard
                    c={c}
                    photoUrl={photoOf(c.photo_path)}
                    reviewed={maps.reviewed.has(c.chantier_id)}
                  />
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState illustration="chantiers" className="py-8">
              {needle ? t.filters.none : t.filters.empty.finished}
            </EmptyState>
          ))}
      </div>
    </>
  );
}

function Figure({ label, value, hint }: { label: string; value: ReactNode; hint: string | null }) {
  return (
    <div className="flex min-w-0 flex-col-reverse gap-1 rounded-card border border-border bg-surface p-4 shadow-card sm:p-5">
      {hint && <span className="truncate text-[0.8125rem] text-muted-foreground">{hint}</span>}
      <dd className="font-display text-[1.25rem] leading-tight font-bold tracking-tight text-balance tabular-nums sm:text-[1.5rem]">
        {value}
      </dd>
      <dt className="text-[0.8125rem] font-semibold text-label">{label}</dt>
    </div>
  );
}

/** Couleurs des lignes « À faire » (lot 107) : argent, signature, réception, avis. */
const TODO_TONES: Record<ClientTodoKind, { fg: string; bg: string }> = {
  payer_acompte: CLIENT_TODO_TONES.argent,
  payer_demarrage: CLIENT_TODO_TONES.argent,
  payer_solde: CLIENT_TODO_TONES.argent,
  signer_devis: CLIENT_TODO_TONES.signature,
  valider_reception: CLIENT_TODO_TONES.reception,
  confirmer_levee: CLIENT_TODO_TONES.reception,
  donner_avis: CLIENT_TODO_TONES.avis,
};

/** Ligne « À faire » (lot 107) : quoi faire et pour qui, le détail, et l'action. */
function TodoRow({
  todo,
  validUntil,
  finishedAt,
}: {
  todo: ClientTodo<ClientTodoRow>;
  validUntil: string | null | undefined;
  finishedAt: string | null;
}) {
  const Icon = CLIENT_TODO_ICONS[todo.kind];
  const amount = clientTodoAmount(todo);
  const tone = TODO_TONES[todo.kind];
  const money =
    todo.kind === "payer_acompte" || todo.kind === "payer_demarrage" || todo.kind === "payer_solde";
  const detail = [
    todo.row.title,
    amount !== null ? euros.format(amount / 100) : null,
    todo.kind === "signer_devis" && validUntil
      ? t.card.signBefore(formatDayInline(validUntil))
      : null,
    (todo.kind === "valider_reception" || todo.kind === "confirmer_levee") && finishedAt
      ? t.finishedOn(formatDayMonth(finishedAt))
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
  // Même libellé accessible que la liste « À faire maintenant » (ADR 0132).
  const m = fr.myChantiers;
  const label = [
    todo.kind === "donner_avis" ? m.todo.donner_avis(todo.row.artisan_name) : m.todo[todo.kind],
    m.todoDetail(todo.row.title, todo.row.artisan_name),
    amount !== null ? euros.format(amount / 100) : null,
  ]
    .filter(Boolean)
    .join(", ");
  const short = t.todoActionShort[todo.kind];
  return (
    <Link
      href={clientTodoHref(todo) as Route}
      aria-label={label}
      className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-background focus-visible:bg-background focus-visible:outline-none sm:gap-3.5 sm:px-5"
    >
      <span
        aria-hidden="true"
        style={{ color: tone.fg, backgroundColor: tone.bg }}
        className="flex size-10 shrink-0 items-center justify-center rounded-[0.875rem]"
      >
        <Icon className="size-5" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="text-[0.9375rem] leading-snug font-bold">
          {t.todoHeadline[todo.kind](todo.row.artisan_name)}
        </b>
        <span className="text-[0.8125rem] leading-snug text-muted-foreground">{detail}</span>
      </span>
      <span
        aria-hidden="true"
        className={`inline-flex min-h-10 shrink-0 items-center rounded-full px-3.5 text-sm font-bold transition-colors sm:px-4 ${
          money
            ? "bg-primary text-primary-foreground group-hover:bg-primary-strong"
            : "bg-primary-soft text-primary-strong group-hover:bg-primary/15"
        }`}
      >
        {short ? (
          <>
            <span className="sm:hidden">{short}</span>
            <span className="max-sm:hidden">{t.todoAction[todo.kind]}</span>
          </>
        ) : (
          t.todoAction[todo.kind]
        )}
      </span>
    </Link>
  );
}

/** Carte d'un chantier en cours (lot 96) : photo en grand, métier, état, artisan, jauge. */
function ChantierTile({
  c,
  tradeCode,
  photoUrl,
  avatarUrl,
  quoteDates,
  workSlots,
  now,
}: {
  c: ClientChantier;
  tradeCode: string | null;
  photoUrl: string | null;
  avatarUrl: string | null;
  quoteDates: { sentAt: string | null; validUntil: string | null } | null;
  /** Jours de travaux à venir (F-268). */
  workSlots: readonly { startsAt: string }[];
  now: Date;
}) {
  const status = c.status as ChantierStatus;
  const href = `/mon-espace/chantiers/${c.chantier_id}` as Route;
  const cover = photoUrl ?? tradePhoto(tradeCode);
  // Même règle que l'appli (ADR 0439) : un rendez-vous à venir s'affiche même chantier commencé.
  const next = upcomingIntervention(
    { status, appointmentAt: c.appointment_at, startAt: c.start_at },
    now,
    workSlots,
  );
  const toSign = status === "devis_envoye" && quoteDates?.sentAt;
  const upcoming = next && new Date(next.startsAt) >= now;
  return (
    <article className="flex w-full flex-col overflow-hidden rounded-card border border-border bg-surface shadow-card">
      <Link
        href={href}
        className="group relative block h-44 overflow-hidden focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none"
      >
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element -- URL signée ou photo précompressée (spec §4.4)
          <img
            src={cover}
            alt=""
            className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transition-none"
          />
        ) : (
          <ChantierCover url={null} trade={c.trade_label} className="size-full" />
        )}
        <span
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent"
        />
        <TradePill code={tradeCode} label={c.trade_label} className="absolute top-3 left-3" />
        <span className="absolute top-3 right-3">
          <ChantierStatusTag
            tag={chantierTag({
              status,
              startAt: c.start_at,
              finishedAt: c.finished_at,
              closedAt: c.closed_at,
              receivedAt: c.received_at,
            })}
          />
        </span>
        <h3 className="absolute right-4 bottom-3 left-4 font-display text-xl leading-tight font-bold tracking-tight text-white drop-shadow-sm sm:text-[1.375rem]">
          {keepHyphens(shortTitle(c.title))}
        </h3>
      </Link>
      <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <ArtisanPhoto
            url={avatarUrl}
            name={c.artisan_name}
            className="size-10 shrink-0 rounded-full"
            initialsClassName="text-sm"
          />
          <div className="flex min-w-0 flex-1 flex-col">
            <b className="truncate text-[0.9375rem] font-bold">{c.artisan_name}</b>
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <BadgeCheck aria-hidden="true" className="size-3.5 text-success" />
              {t.card.verified}
            </span>
          </div>
          <Link
            href={`/mon-espace/messages/${c.chantier_id}` as Route}
            aria-label={t.card.write(c.artisan_name)}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-foreground transition-colors hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <MessageCircle aria-hidden="true" className="size-5" />
          </Link>
        </div>
        <ChantierGauge status={status} />
        {(toSign || upcoming) && (
          <p className="mt-auto flex items-center gap-2 rounded-xl bg-background px-3.5 py-2.5 text-sm text-label">
            <CalendarDays aria-hidden="true" className="size-4 shrink-0 text-primary" />
            {toSign ? (
              <span>
                {t.card.quoteReceived(formatDayMonth(quoteDates!.sentAt!))}
                {quoteDates?.validUntil && (
                  <>
                    {" · "}
                    <b className="font-semibold text-foreground">
                      {t.card.signBefore(formatDayInline(quoteDates.validUntil))}
                    </b>
                  </>
                )}
              </span>
            ) : (
              <span>
                {t.card.next}{" "}
                <b className="font-semibold text-foreground">
                  {formatDayRelative(next!.startsAt, t.figures, formatDayShort)} ·{" "}
                  {formatTime(next!.startsAt)}
                </b>
              </span>
            )}
          </p>
        )}
      </div>
    </article>
  );
}
