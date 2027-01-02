"use client";

import {
  HOME_FILTER_LABELS,
  LOGEMENT_USAGES,
  LOGEMENT_USAGE_TEXTS,
  findHomes,
  homeActivity,
  homeFilters,
  homeName,
  homePlaceLine,
  isLogementUsage,
  logementProgress,
  type ClientLogement,
  type HomeFilter,
  type LogementUsage,
} from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarDays,
  Check,
  ChevronRight,
  Flame,
  House,
  KeyRound,
  MapPin,
  Pencil,
  Plus,
  ReceiptText,
  Ruler,
  Search,
  ShieldCheck,
  Store,
  Sun,
  Trash2,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, useTransition } from "react";
import buildingOn from "@/components/client/space/assets/building-on.avif";
import villaOn from "@/components/client/space/assets/villa-on.avif";
import { HomeFacade } from "@/components/client/space/home-facade";
import { HouseNumber } from "@/components/client/space/house-number";
import { PageLoading } from "@/components/page-loading";
import { Alert, Button, ButtonLink, Field, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { deleteHome } from "@/lib/client/logement-actions";
import { clientQuery } from "@/lib/client/queries";
import type { LogementView } from "@/lib/client/views";
import { formatDay, formatDayMonth } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { LogementForm, refreshHomes, type Home } from "./logement-form";

const t = fr.clientSpace;
const m = t.homes;
const PATH = "/mon-espace/logement";
const homePath = (id: string) => `${PATH}?bien=${id}` as AnyRoute;
const ADD = `${PATH}?ajouter=1` as AnyRoute;
const ring = "focus-visible:ring-4 focus-visible:ring-primary/25 focus-visible:outline-none";

const ROWS: readonly [key: keyof typeof t.logement.fields, icon: LucideIcon][] = [
  ["adresse", MapPin],
  ["type", Building2],
  ["surface", Ruler],
  ["annee", CalendarDays],
  ["chauffage", Flame],
  ["statut", ReceiptText],
];

function rowValue(key: keyof typeof t.logement.fields, l: Home | null): string | null {
  if (!l) return null;
  const lt = t.logement;
  switch (key) {
    case "adresse":
      return (
        [l.adresse, [l.code_postal, l.ville_nom].filter(Boolean).join("\u00a0")]
          .filter(Boolean)
          .join(", ") || null
      );
    case "type": {
      if (!l.type) return null;
      const floor =
        l.type === "appartement" && l.etage !== null
          ? `${lt.floor(l.etage)}${l.ascenseur ? ` ${lt.withLift}` : ""}`
          : null;
      return [lt.types[l.type], floor].filter(Boolean).join(" · ");
    }
    case "surface":
      return lt.surfaceValue(l.surface_m2, l.pieces) || null;
    case "annee":
      return l.annee_construction ? String(l.annee_construction) : null;
    case "chauffage":
      return l.chauffage ? (lt.chauffages[l.chauffage] ?? null) : null;
    case "statut":
      return l.statut ? (lt.statuts[l.statut] ?? null) : null;
  }
}

/**
 * « Mon logement » (F-237) et « Mes logements » (F-477, ADR 0638). Un seul bien : la fiche d'avant,
 * avec un lien pour en ajouter un. Plusieurs : la liste, puis la fiche de chacun (`?bien=`).
 */
export function LogementScreen() {
  const { data } = useQuery(clientQuery("logement"));
  const search = useSearchParams();
  if (!data) return <PageLoading />;
  const { homes } = data;
  if (search.has("ajouter")) return <AddHome homes={homes} />;
  const chosen = homes.find((home) => home.id === search.get("bien"));
  if (homes.length > 1 && !chosen) return <HomesList data={data} />;
  const home = chosen ?? homes[0] ?? null;
  return <HomeSheet key={home?.id ?? "nouveau"} data={data} home={home} />;
}

const jobsOf = (data: LogementView, home: Home) =>
  data.jobs.filter((job) => job.logementId === home.id);

// ---------- Mes logements ----------

const USAGE_ICONS: Record<LogementUsage, LucideIcon> = {
  principale: House,
  secondaire: Sun,
  location: KeyRound,
  client: Users,
  autre: Store,
};

const BADGE_TONES: Record<LogementUsage, string> = {
  principale: "",
  secondaire: "bg-[#fff1c7] text-[#7a5200]",
  location: "bg-success-soft text-success",
  client: "bg-[#efe6fb] text-[#5b2f9c]",
  autre: "bg-background text-label",
};

function UsageBadge({ usage, className = "" }: { usage: string; className?: string }) {
  if (!isLogementUsage(usage)) return null;
  const { badge } = LOGEMENT_USAGE_TEXTS[usage];
  if (!badge) return null;
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-bold whitespace-nowrap ${BADGE_TONES[usage]} ${className}`}
    >
      {badge}
    </span>
  );
}

const PAGE =
  "mx-auto flex w-full max-w-app animate-menao-fade-up flex-col px-4 py-6 sm:px-6 sm:py-10 lg:px-10 motion-reduce:animate-none";

function HomesList({ data }: { data: LogementView }) {
  const { homes } = data;
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<HomeFilter>("tous");
  const filters = homeFilters(homes);
  // Un filtre vidé par une suppression revient à « Tous ».
  const active = filters.some((f) => f.key === filter) ? filter : "tous";
  const found = findHomes(homes, active, query);
  return (
    <main className={`${PAGE} gap-5 sm:gap-6`}>
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-display text-[2rem] leading-[1.05] font-bold tracking-tight sm:text-[2.5rem]">
          {m.title}
        </h1>
        <ButtonLink href={ADD} size="md" block={false}>
          <Plus aria-hidden="true" className="size-4" />
          {m.add}
        </ButtonLink>
      </div>
      <label className="relative block">
        <span className="sr-only">{m.searchLabel}</span>
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted-foreground"
        />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={m.search}
          className="h-13 w-full rounded-full border border-border bg-surface pr-5 pl-12 text-base shadow-card placeholder:text-muted-foreground focus:border-primary focus:shadow-focus focus:outline-none"
        />
      </label>
      {filters.length > 1 && (
        <div role="group" aria-label={m.filtersLabel} className="flex flex-wrap gap-2">
          {filters.map(({ key, count }) => (
            <button
              key={key}
              type="button"
              aria-pressed={active === key}
              onClick={() => setFilter(key)}
              className={`min-h-11 rounded-full border px-4 text-sm font-semibold whitespace-nowrap ${ring} ${
                active === key
                  ? "border-foreground bg-foreground text-surface"
                  : "border-border bg-surface text-foreground hover:border-border-strong"
              }`}
            >
              {HOME_FILTER_LABELS[key]} · {count}
            </button>
          ))}
        </div>
      )}
      {found.length > 0 ? (
        <ul className="grid gap-3 lg:grid-cols-2 3xl:grid-cols-3">
          {found.map((home) => (
            <HomeRow key={home.id} home={home} data={data} />
          ))}
        </ul>
      ) : (
        <p role="status" className="rounded-card bg-surface p-6 text-label shadow-card">
          {m.none}
        </p>
      )}
    </main>
  );
}

function HomeRow({ home, data }: { home: Home; data: LogementView }) {
  const activity = homeActivity(jobsOf(data, home));
  const place = homePlaceLine(home);
  return (
    <li className="flex">
      <Link
        href={homePath(home.id)}
        className={`flex w-full min-w-0 items-center gap-4 rounded-card border border-border bg-surface p-3 pr-4 shadow-card transition-colors hover:border-primary/40 ${ring}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4) */}
        <img
          src={(home.type === "maison" ? villaOn : buildingOn).src}
          alt=""
          className="size-16 shrink-0 rounded-[1.1rem] object-cover sm:size-20"
        />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0 font-semibold break-words">{homeName(home)}</span>
            <UsageBadge usage={home.usage} />
          </span>
          <span className="truncate text-sm text-muted-foreground">{place ?? m.noAddress}</span>
          {activity && (
            <span
              className={`text-sm font-semibold ${activity.kind === "fini" ? "text-label" : "text-primary-strong"}`}
            >
              {activity.label}
            </span>
          )}
        </span>
        <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
      </Link>
    </li>
  );
}

// ---------- Ajouter un bien ----------

/** « À quoi correspond ce logement ? », puis sa fiche. */
function AddHome({ homes }: { homes: Home[] }) {
  const router = useRouter();
  const hasMain = homes.some((home) => home.usage === "principale");
  const usages = LOGEMENT_USAGES.filter((usage) => usage !== "principale" || !hasMain);
  const [usage, setUsage] = useState<LogementUsage | null>(null);
  const [name, setName] = useState("");
  const [missing, setMissing] = useState(false);
  const [step, setStep] = useState<"usage" | "fiche">("usage");
  const [preview, setPreview] = useState<ClientLogement | null>(null);
  const back = (
    <button
      type="button"
      aria-label={m.back}
      onClick={() => (step === "fiche" ? setStep("usage") : router.push(PATH))}
      className={`grid size-11 place-items-center rounded-full bg-primary-soft text-primary-strong ${ring}`}
    >
      <ArrowLeft aria-hidden="true" className="size-5" />
    </button>
  );
  if (step === "fiche" && usage) {
    const lit = logementProgress(preview);
    return (
      <main className={`${PAGE} gap-5`}>
        {back}
        <section className="overflow-hidden rounded-card border border-border bg-surface shadow-card xl:grid xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <HomeFacade
            type={preview?.type === "maison" ? "maison" : "appartement"}
            floor={preview?.etage ?? null}
            done={lit.done}
            total={lit.total}
            className="h-44 w-full sm:h-64 xl:h-auto xl:min-h-[36rem]"
          />
          <div className="flex min-w-0 flex-col gap-6 p-5 sm:p-7 xl:p-9 3xl:p-14">
            <h1 className="font-display text-[1.75rem] leading-[1.05] font-bold tracking-tight sm:text-[2.25rem]">
              {name.trim() || LOGEMENT_USAGE_TEXTS[usage].choice}
            </h1>
            <LogementForm
              usage={usage}
              nom={name.trim() || null}
              logement={null}
              named={homes.length > 0 || usage !== "principale"}
              usages={usages}
              onPreview={setPreview}
              onSaved={(id) => router.replace(id ? homePath(id) : PATH)}
              onCancel={() => setStep("usage")}
            />
          </div>
        </section>
      </main>
    );
  }
  return (
    <main className={PAGE}>
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (!usage) return;
          if (usage === "client" && !name.trim()) {
            setMissing(true);
            return;
          }
          setStep("fiche");
          window.scrollTo(0, 0);
        }}
        className="mx-auto flex w-full max-w-xl flex-col gap-5"
      >
        {back}
        <h1 className="font-display text-[2rem] leading-[1.05] font-bold tracking-tight text-balance sm:text-[2.5rem]">
          {m.question}
        </h1>
        <fieldset className="flex flex-col gap-2.5">
          <legend className="sr-only">{m.question}</legend>
          {usages.map((key) => {
            const Icon = USAGE_ICONS[key];
            const on = usage === key;
            return (
              <label
                key={key}
                className={`flex cursor-pointer items-center gap-4 rounded-card border-2 p-4 shadow-card has-focus-visible:ring-4 has-focus-visible:ring-primary/25 ${
                  on ? "border-primary bg-primary-softer" : "border-transparent bg-surface"
                }`}
              >
                <input
                  type="radio"
                  name="usage"
                  value={key}
                  checked={on}
                  onChange={() => setUsage(key)}
                  className="sr-only"
                />
                <span
                  className={`grid size-12 shrink-0 place-items-center rounded-full ${on ? "bg-primary text-white" : "bg-background text-label"}`}
                >
                  <Icon aria-hidden="true" className="size-6" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-semibold">{LOGEMENT_USAGE_TEXTS[key].choice}</span>
                  <span className="text-sm text-muted-foreground">
                    {LOGEMENT_USAGE_TEXTS[key].hint}
                  </span>
                </span>
                {on && (
                  <Check
                    aria-hidden="true"
                    className="size-6 shrink-0 text-primary"
                    strokeWidth={3}
                  />
                )}
              </label>
            );
          })}
        </fieldset>
        {usage && usage !== "principale" && (
          <Field
            label={usage === "client" ? m.clientName : m.name}
            labelNote={usage === "client" ? undefined : m.optional}
            name="nom-du-bien"
            value={name}
            maxLength={80}
            placeholder={m.examples[usage]}
            onChange={(e) => {
              setName(e.target.value);
              setMissing(false);
            }}
            errors={missing ? [m.clientNameMissing] : undefined}
          />
        )}
        <Button type="submit" disabled={!usage}>
          {m.next}
          <ArrowRight aria-hidden="true" className="size-5" />
        </Button>
      </form>
    </main>
  );
}

// ---------- La fiche d'un bien ----------

/**
 * La fiche d'un bien, décrite une fois, reprise dans chaque demande envoyée. La façade (F-353) la
 * suit, même pendant la saisie : maison ou immeuble, étage, fenêtres allumées.
 */
function HomeSheet({ data, home }: { data: LogementView; home: Home | null }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<ClientLogement | null>(null);
  const lt = t.logement;
  const several = data.homes.length > 1;
  const usage: LogementUsage = home && isLogementUsage(home.usage) ? home.usage : "principale";
  const own = !home || (usage === "principale" && !several);
  const title = own ? lt.title : homeName(home!);
  const progress = logementProgress(home);
  const complete = progress.done === progress.total;
  const shown = (editing && draft) || home;
  const lit = logementProgress(shown);
  const jobs = several && home ? jobsOf(data, home) : [];
  const chantiers = new Set(jobs.map((job) => job.chantierId));
  const works = several ? data.works.filter((w) => chantiers.has(w.chantierId)) : data.works;
  const close = () => {
    setEditing(false);
    setDraft(null);
  };
  return (
    <main className={`${PAGE} gap-6`}>
      {several && (
        <Link
          href={PATH}
          className={`-mb-2 inline-flex min-h-11 items-center gap-2 self-start rounded-full pr-3 text-sm font-semibold text-primary-strong ${ring}`}
        >
          <ArrowLeft aria-hidden="true" className="size-5" />
          {m.title}
        </Link>
      )}
      <section
        aria-labelledby="logement-titre"
        className="overflow-hidden rounded-card border border-border bg-surface shadow-card xl:grid xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]"
      >
        <div className="relative h-64 sm:h-80 xl:h-auto xl:min-h-[36rem] 4xl:min-h-[46rem]">
          <HomeFacade
            type={shown?.type === "maison" ? "maison" : shown?.type ? "appartement" : null}
            floor={shown?.etage ?? null}
            done={lit.done}
            total={lit.total}
            className="size-full"
          />
          <HouseNumber
            address={shown?.adresse ?? null}
            className="absolute bottom-4 left-4 w-18 sm:bottom-6 sm:left-6 sm:w-22"
          />
        </div>
        <div className="flex min-w-0 flex-col gap-6 p-5 sm:p-7 xl:justify-center xl:p-9 3xl:p-14">
          <div className="flex flex-col gap-3">
            {home && !own && <UsageBadge usage={home.usage} className="self-start" />}
            <h1
              id="logement-titre"
              className="font-display text-[2rem] leading-[1.05] font-bold tracking-tight break-words sm:text-[2.5rem]"
            >
              {title}
            </h1>
            <p className="max-w-2xl text-[0.9375rem] text-label sm:text-base">{lt.intro}</p>
            <span
              role="progressbar"
              aria-label={title}
              aria-valuemin={0}
              aria-valuemax={progress.total}
              aria-valuenow={progress.done}
              className="mt-1 h-2 overflow-hidden rounded-full bg-border/80"
            >
              <span
                className="block h-full rounded-full bg-[#eda21c] transition-[width] duration-500"
                style={{ width: `${(progress.done / progress.total) * 100}%` }}
              />
            </span>
            <span className="text-sm font-semibold text-label">
              {complete ? lt.complete : lt.progress(progress.done, progress.total)}
              {home?.updated_at && ` · ${lt.updated(formatDayMonth(home.updated_at))}`}
            </span>
          </div>
          {editing ? (
            <LogementForm
              usage={usage}
              logement={home}
              named={!own}
              usages={LOGEMENT_USAGES.filter(
                (key) =>
                  key !== "principale" ||
                  usage === "principale" ||
                  !data.homes.some((h) => h.usage === "principale"),
              )}
              onPreview={setDraft}
              onSaved={close}
              onCancel={close}
            />
          ) : (
            <>
              <dl className="grid gap-x-8 sm:grid-cols-2">
                {ROWS.filter(([key]) => key !== "statut" || usage !== "client").map(
                  ([key, Icon]) => {
                    const value = rowValue(key, home);
                    return (
                      <div key={key} className="relative border-t border-border py-4 pl-9">
                        <dt className="text-[0.8125rem] text-label">
                          <Icon
                            aria-hidden="true"
                            className="absolute top-1/2 left-0 size-5 -translate-y-1/2 text-primary-strong"
                          />
                          {lt.fields[key]}
                        </dt>
                        <dd
                          className={`mt-0.5 text-base ${value ? "font-semibold text-foreground" : "text-muted-foreground"}`}
                        >
                          {value ?? lt.toComplete}
                        </dd>
                      </div>
                    );
                  },
                )}
              </dl>
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <Button
                  type="button"
                  variant={complete ? "secondary" : "primary"}
                  size="md"
                  block={false}
                  onClick={() => setEditing(true)}
                >
                  <Pencil aria-hidden="true" className="size-4" />
                  {lt.edit}
                </Button>
                {several && home ? (
                  <DeleteHome home={home} onDeleted={() => router.replace(PATH)} />
                ) : (
                  <Link
                    href={ADD}
                    className={`inline-flex min-h-11 items-center gap-2 rounded-full px-1 text-sm font-semibold text-primary-strong hover:underline ${ring}`}
                  >
                    <Plus aria-hidden="true" className="size-4" />
                    {m.addAnother}
                  </Link>
                )}
              </div>
            </>
          )}
        </div>
      </section>
      {several && home && <HomeJobsSection home={home} jobs={jobs} />}
      {works.length > 0 && <HomeWorksSection works={works} />}
    </main>
  );
}

function DeleteHome({ home, onDeleted }: { home: Home; onDeleted: () => void }) {
  const queryClient = useQueryClient();
  const [pending, start] = useTransition();
  const [failed, setFailed] = useState(false);
  return (
    <>
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          if (!window.confirm(m.deleteConfirm(homeName(home)))) return;
          setFailed(false);
          start(async () => {
            const result = await deleteHome(home.id).catch(() => ({ ok: false }));
            if (!result.ok) {
              setFailed(true);
              return;
            }
            await refreshHomes(queryClient);
            onDeleted();
          });
        }}
        className={`inline-flex min-h-11 items-center gap-2 rounded-full px-1 text-sm font-semibold text-muted-foreground hover:text-danger ${ring}`}
      >
        <Trash2 aria-hidden="true" className="size-4" />
        {m.delete}
      </button>
      {failed && (
        <div className="w-full">
          <Alert tone="error">{t.logement.error}</Alert>
        </div>
      )}
    </>
  );
}

/** Demandes, devis et chantiers du bien, et le bouton pour en commencer un ici. */
function HomeJobsSection({ home, jobs }: { home: Home; jobs: LogementView["jobs"] }) {
  return (
    <section
      aria-labelledby="chantiers-du-bien"
      className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5 shadow-card sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="chantiers-du-bien" className="text-[1.0625rem] font-medium">
          {m.jobs}
        </h2>
        <ButtonLink
          href={`/mon-espace/nouvelle-demande?bien=${home.id}` as AnyRoute}
          size="md"
          block={false}
        >
          <Plus aria-hidden="true" className="size-4" />
          {m.start}
        </ButtonLink>
      </div>
      {jobs.length === 0 ? (
        <p className="text-[0.9375rem] text-muted-foreground">{m.noJob}</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {jobs.map((job) => {
            const text = (
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold">{job.title}</span>
                <span className="text-sm text-muted-foreground">
                  {[job.artisanName, job.statusLabel].filter(Boolean).join(" · ")}
                </span>
              </span>
            );
            const box = "flex min-h-16 items-center gap-3 rounded-2xl bg-background px-4 py-3";
            return (
              <li key={job.id}>
                {job.chantierId ? (
                  <Link
                    href={`/mon-espace/chantiers/${job.chantierId}` as AnyRoute}
                    className={`${box} hover:bg-primary-softer ${ring}`}
                  >
                    {text}
                    <ChevronRight
                      aria-hidden="true"
                      className="size-5 shrink-0 text-muted-foreground"
                    />
                  </Link>
                ) : (
                  <div className={box}>{text}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/**
 * Travaux réalisés (F-269) : les chantiers réceptionnés, avec l'artisan, l'adresse du chantier et
 * les garanties encore en cours (`homeWorks`, @menao/core), et le lien vers leur dossier.
 */
function HomeWorksSection({ works }: { works: LogementView["works"] }) {
  const w = t.logement.works;
  return (
    <section
      aria-labelledby="travaux-realises"
      className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5 shadow-card sm:p-6"
    >
      <h2 id="travaux-realises" className="text-[1.0625rem] font-medium">
        {w.title}
      </h2>
      <ul className="flex flex-col gap-3">
        {works.map((work) => (
          <li
            key={work.chantierId}
            className="flex flex-col gap-2 rounded-2xl bg-background px-4 py-3.5 sm:flex-row sm:items-start sm:justify-between"
          >
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-[0.9375rem] font-semibold">{work.title}</p>
              <p className="text-sm text-muted-foreground">
                {[
                  w.receivedOn(formatDay(work.receivedOn)),
                  work.artisanName && w.by(work.artisanName),
                  work.address,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
              {work.warranties.length > 0 ? (
                <ul className="flex flex-col gap-0.5">
                  {work.warranties.map((g) => (
                    <li key={g.kind} className="flex items-center gap-2 text-sm">
                      <ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-success" />
                      {w.warrantyUntil(fr.warranties.kinds[g.kind].label, formatDay(g.until))}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">{w.noWarranty}</p>
              )}
            </div>
            <TextLink
              href={`/mon-espace/chantiers/${work.chantierId}` as AnyRoute}
              className="shrink-0 text-sm font-semibold"
            >
              {w.open}
            </TextLink>
          </li>
        ))}
      </ul>
    </section>
  );
}
