"use client";

import {
  LOGEMENT_CHAUFFAGES,
  LOGEMENT_STATUTS,
  LOGEMENT_TYPES,
  clientChantierGauge,
  logementProgress,
  type LogementKind,
} from "@menao/core";
import { CLIENT_NAV_COLORS, LOGEMENT_COLORS } from "@menao/ui-tokens";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck,
  Building2,
  CalendarDays,
  ChevronRight,
  Flame,
  HeartHandshake,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Pencil,
  ReceiptText,
  Ruler,
  ShieldCheck,
  Search,
  Smartphone,
  Star,
  type LucideIcon,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { lazy, Suspense, useActionState, useState } from "react";
import { BrandQr } from "@/components/brand/brand-qr";
import { ChantierCover } from "@/components/chantier/chantier-parts";
import {
  HouseIllustration,
  IconChip,
  TradePill,
  tradePhoto,
} from "@/components/client/space/parts";
import { EmptyState } from "@/components/empty-state";
import { PageLoading } from "@/components/page-loading";
import { ArtisanPhoto } from "@/components/project/artisan-photo";
import { Alert, Button, ButtonLink, Field, SelectField, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { initialFormState } from "@/lib/auth/form";
import { saveLogement } from "@/lib/client/logement-actions";
import { clientKey, clientQuery } from "@/lib/client/queries";
import type { LogementView } from "@/lib/client/views";
import { formatDay, formatDayMonth } from "@/lib/format";
import { rehirePath } from "@/lib/project/paths";
import { useActionSuccess } from "@/lib/use-action-success";

const t = fr.clientSpace;

const ClientAssistantPanel = lazy(() =>
  import("@/components/project/client-assistant-panel").then((m) => ({
    default: m.ClientAssistantPanel,
  })),
);

const normalize = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

function PageTitle({ title, intro }: { title: string; intro: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h1 className="font-display text-[2rem] leading-[1.05] font-bold tracking-tight sm:text-[2.5rem]">
        {title}
      </h1>
      <p className="text-[0.9375rem] text-label sm:text-base">{intro}</p>
    </div>
  );
}

// ---------- Mes artisans ----------

/** « Mes artisans » (F-237) : redemander un devis ou écrire, en un clic. */
export function ArtisansScreen() {
  const { data } = useQuery(clientQuery("artisans"));
  if (!data) return <PageLoading />;
  const a = t.artisans;
  return (
    <main className="mx-auto flex w-full max-w-app animate-menao-fade-up flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10 motion-reduce:animate-none">
      <PageTitle title={a.title} intro={a.intro} />
      {data.artisans.length === 0 ? (
        <EmptyState illustration="chantiers" title={a.emptyTitle} className="py-12">
          {a.empty}
        </EmptyState>
      ) : (
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 3xl:grid-cols-4 4xl:grid-cols-5">
          {data.artisans.map((artisan) => {
            const cover = artisan.photoUrl ?? tradePhoto(artisan.tradeCode);
            const step = clientChantierGauge(artisan.status);
            const state =
              step === null || step >= 4 ? a.finishedIn(artisan.year) : (a.state[step] ?? "");
            return (
              <li
                key={artisan.artisanId}
                className="flex flex-col overflow-hidden rounded-card border border-border bg-surface shadow-card"
              >
                <div className="relative h-24">
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element -- URL signée ou photo précompressée (spec §4.4)
                    <img src={cover} alt="" className="size-full object-cover" />
                  ) : (
                    <ChantierCover
                      url={null}
                      trade={artisan.tradeLabel}
                      compact
                      className="size-full"
                    />
                  )}
                  <ArtisanPhoto
                    url={artisan.avatarUrl}
                    name={artisan.name}
                    className="absolute -bottom-7 left-4 size-14 rounded-full ring-4 ring-surface"
                    initialsClassName="text-base"
                  />
                </div>
                <div className="flex flex-1 flex-col gap-2.5 px-4 pt-9 pb-4">
                  <h2 className="font-sans text-base font-bold">{artisan.name}</h2>
                  <div className="flex flex-wrap items-center gap-2 text-[0.8125rem] text-muted-foreground">
                    <TradePill code={artisan.tradeCode} label={artisan.tradeLabel} small />
                    <span className="inline-flex items-center gap-1">
                      <BadgeCheck aria-hidden="true" className="size-3.5 text-success" />
                      {[a.verified, artisan.city].filter(Boolean).join(" · ")}
                    </span>
                  </div>
                  <p className="text-sm text-label">
                    {artisan.title} · {state}
                  </p>
                  {/* Note : seulement après la clôture, comme dans l'appli (ADR 0439). */}
                  {artisan.score !== null ? (
                    <p className="flex items-center gap-2 text-[0.8125rem] text-muted-foreground">
                      <span aria-hidden="true" className="flex gap-0.5">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <Star
                            key={n}
                            className={`size-3.5 ${artisan.score && n <= artisan.score ? "fill-[#f5b400] text-[#f5b400]" : "text-border-strong"}`}
                          />
                        ))}
                      </span>
                      {a.rated(artisan.score)}
                    </p>
                  ) : artisan.status === "cloture" ? (
                    <TextLink
                      href={`/mon-espace/chantiers/${artisan.chantierId}/avis` as Route}
                      className="self-start text-sm font-semibold"
                    >
                      {fr.chantier.reviewInvite.cta(artisan.name)}
                    </TextLink>
                  ) : null}
                  {/* Lot 107 : « Redemander un devis » sur chaque carte, comme le promet la page. */}
                  <div className="mt-auto flex items-center gap-2 pt-2">
                    <ButtonLink
                      href={
                        rehirePath(artisan.artisanId, artisan.chantierId, artisan.name) as Route
                      }
                      size="md"
                      className="flex-1"
                    >
                      {a.rehire}
                    </ButtonLink>
                    <Link
                      href={`/mon-espace/messages/${artisan.chantierId}` as Route}
                      aria-label={a.write(artisan.name)}
                      className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border bg-surface hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                    >
                      <MessageCircle aria-hidden="true" className="size-5" />
                    </Link>
                    <Link
                      href={`/mon-espace/chantiers/${artisan.chantierId}` as Route}
                      className="inline-flex min-h-11 shrink-0 items-center rounded-full border border-border bg-surface px-4 text-sm font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                    >
                      {a.chantier}
                    </Link>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <section
        aria-labelledby="inviter"
        className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5 shadow-card sm:flex-row sm:items-center"
      >
        <IconChip color={CLIENT_NAV_COLORS.artisans} className="size-11 rounded-[0.875rem]">
          <HeartHandshake className="size-5" />
        </IconChip>
        <div className="flex flex-1 flex-col gap-0.5">
          <h2 id="inviter" className="font-sans text-base font-bold">
            {fr.inviteArtisan.title}
          </h2>
          <p className="text-sm text-muted-foreground">{fr.inviteArtisan.cardText}</p>
        </div>
        <ButtonLink
          href="/mon-espace/inviter-un-artisan"
          variant="secondary"
          size="md"
          block={false}
        >
          {fr.inviteArtisan.cardAction}
        </ButtonLink>
      </section>
    </main>
  );
}

// ---------- Mon logement ----------

type Logement = NonNullable<LogementView["principale"]>;

const ROWS: readonly [key: keyof typeof t.logement.fields, icon: LucideIcon][] = [
  ["adresse", MapPin],
  ["type", Building2],
  ["surface", Ruler],
  ["annee", CalendarDays],
  ["chauffage", Flame],
  ["statut", ReceiptText],
];

function rowValue(key: keyof typeof t.logement.fields, l: Logement | null): string | null {
  if (!l) return null;
  const lt = t.logement;
  switch (key) {
    case "adresse":
      return (
        [l.adresse, [l.code_postal, l.ville_nom].filter(Boolean).join(" ")]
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

/** « Mon logement » (F-237) : décrit une fois, repris dans chaque demande envoyée. */
export function LogementScreen() {
  const { data } = useQuery(clientQuery("logement"));
  const [kind, setKind] = useState<LogementKind>("principale");
  const [editing, setEditing] = useState(false);
  if (!data) return <PageLoading />;
  const lt = t.logement;
  const logement = data[kind];
  const progress = logementProgress(logement);
  const complete = progress.done === progress.total;
  return (
    <main className="mx-auto flex w-full max-w-app animate-menao-fade-up flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10 motion-reduce:animate-none">
      <section
        aria-labelledby="logement-titre"
        className="overflow-hidden rounded-card border border-border bg-surface shadow-card"
      >
        <div className="flex flex-col gap-5 bg-[linear-gradient(135deg,#f3efff_0%,#ffffff_70%)] p-5 sm:flex-row sm:items-center sm:p-7">
          <HouseIllustration
            className="w-32 shrink-0 sm:w-36"
            stroke={LOGEMENT_COLORS.fg}
            fill="#ede9fe"
          />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <h1
              id="logement-titre"
              className="font-display text-[1.75rem] leading-[1.05] font-bold tracking-tight sm:text-[2rem]"
            >
              {lt.title}
              {kind === "secondaire" && (
                <span className="ml-2 align-middle text-base font-semibold text-muted-foreground">
                  · {lt.secondaire}
                </span>
              )}
            </h1>
            <p className="text-[0.9375rem] text-label">{lt.intro}</p>
            <span
              role="progressbar"
              aria-label={lt.title}
              aria-valuemin={0}
              aria-valuemax={progress.total}
              aria-valuenow={progress.done}
              className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#ede9fe]"
            >
              <span
                className="block h-full rounded-full transition-[width] duration-500"
                style={{
                  width: `${(progress.done / progress.total) * 100}%`,
                  backgroundColor: LOGEMENT_COLORS.bar,
                }}
              />
            </span>
            <span className="text-[0.8125rem] font-semibold" style={{ color: LOGEMENT_COLORS.fg }}>
              {complete ? lt.complete : lt.progress(progress.done, progress.total)}
              {logement?.updated_at && ` · ${lt.updated(formatDayMonth(logement.updated_at))}`}
            </span>
          </div>
        </div>
        <div className="flex flex-col gap-4 p-5 sm:p-6">
          {editing ? (
            <LogementForm
              key={kind}
              kind={kind}
              logement={logement}
              onDone={() => setEditing(false)}
            />
          ) : (
            <>
              <dl className="grid gap-3 sm:grid-cols-2">
                {ROWS.map(([key, Icon]) => {
                  const value = rowValue(key, logement);
                  return (
                    <div
                      key={key}
                      className="flex items-center gap-3 rounded-2xl bg-background px-4 py-3.5"
                    >
                      <Icon
                        aria-hidden="true"
                        className="size-[1.125rem] shrink-0"
                        style={{ color: LOGEMENT_COLORS.fg }}
                      />
                      <div className="flex min-w-0 flex-col-reverse">
                        <dd
                          className={`truncate text-[0.9375rem] ${value ? "font-semibold text-foreground" : "text-muted-foreground"}`}
                        >
                          {value ?? lt.toComplete}
                        </dd>
                        <dt className="text-xs font-semibold text-label">{lt.fields[key]}</dt>
                      </div>
                    </div>
                  );
                })}
              </dl>
              <div className="flex flex-wrap items-center gap-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  block={false}
                  onClick={() => setEditing(true)}
                >
                  <Pencil aria-hidden="true" className="size-4" />
                  {lt.edit}
                </Button>
                {kind === "principale" ? (
                  <button
                    type="button"
                    onClick={() => setKind("secondaire")}
                    className="text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                  >
                    {data.secondaire ? lt.secondaryEdit : lt.secondaryHint}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setKind("principale")}
                    className="text-sm text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                  >
                    {lt.backToMain}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </section>
      {data.works.length > 0 && <HomeWorksSection works={data.works} />}
    </main>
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
              href={`/mon-espace/chantiers/${work.chantierId}` as Route}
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

function LogementForm({
  kind,
  logement,
  onDone,
}: {
  kind: LogementKind;
  logement: Logement | null;
  onDone: () => void;
}) {
  const lt = t.logement;
  const f = lt.form;
  const queryClient = useQueryClient();
  const [state, action, pending] = useActionState(saveLogement, initialFormState);
  const [type, setType] = useState(logement?.type ?? "");
  useActionSuccess(state, () => {
    void queryClient.invalidateQueries({ queryKey: clientKey("logement") });
    void queryClient.invalidateQueries({ queryKey: clientKey("accueil") });
    onDone();
  });
  const err = state.fieldErrors ?? {};
  const value = (name: string, fallback: unknown) =>
    state.values?.[name] ?? (fallback === null || fallback === undefined ? "" : String(fallback));
  return (
    <form action={action} className="flex flex-col gap-4" noValidate>
      <input type="hidden" name="kind" value={kind} />
      {state.error && <Alert tone="error">{state.error}</Alert>}
      <div className="grid gap-4 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <Field
          label={f.adresse}
          name="adresse"
          autoComplete="street-address"
          defaultValue={value("adresse", logement?.adresse)}
          errors={err.adresse}
        />
        <Field
          label={f.codePostal}
          name="code_postal"
          inputMode="numeric"
          autoComplete="postal-code"
          maxLength={5}
          defaultValue={value("code_postal", logement?.code_postal)}
          errors={err.code_postal}
        />
        <Field
          label={f.ville}
          name="ville_nom"
          autoComplete="address-level2"
          defaultValue={value("ville_nom", logement?.ville_nom)}
          errors={err.ville_nom}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          label={f.type}
          name="type"
          value={type}
          onChange={(e) => setType(e.target.value)}
          errors={err.type}
        >
          <option value="">{f.choose}</option>
          {LOGEMENT_TYPES.map((v) => (
            <option key={v} value={v}>
              {lt.types[v]}
            </option>
          ))}
        </SelectField>
        {type === "appartement" && (
          <>
            <Field
              label={f.etage}
              name="etage"
              inputMode="numeric"
              hint={f.etageHint}
              defaultValue={value("etage", logement?.etage)}
              errors={err.etage}
            />
            <SelectField
              label={f.ascenseur}
              name="ascenseur"
              defaultValue={value("ascenseur", logement?.ascenseur)}
              errors={err.ascenseur}
            >
              <option value="">{f.choose}</option>
              <option value="true">{f.yes}</option>
              <option value="false">{f.no}</option>
            </SelectField>
          </>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field
          label={f.surface}
          name="surface_m2"
          inputMode="numeric"
          defaultValue={value("surface_m2", logement?.surface_m2)}
          errors={err.surface_m2}
        />
        <Field
          label={f.pieces}
          name="pieces"
          inputMode="numeric"
          defaultValue={value("pieces", logement?.pieces)}
          errors={err.pieces}
        />
        <Field
          label={f.annee}
          name="annee_construction"
          inputMode="numeric"
          maxLength={4}
          defaultValue={value("annee_construction", logement?.annee_construction)}
          errors={err.annee_construction}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label={f.chauffage}
          name="chauffage"
          defaultValue={value("chauffage", logement?.chauffage)}
          errors={err.chauffage}
        >
          <option value="">{f.choose}</option>
          {LOGEMENT_CHAUFFAGES.map((v) => (
            <option key={v} value={v}>
              {lt.chauffages[v]}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={f.statut}
          name="statut"
          defaultValue={value("statut", logement?.statut)}
          errors={err.statut}
        >
          <option value="">{f.choose}</option>
          {LOGEMENT_STATUTS.map((v) => (
            <option key={v} value={v}>
              {lt.statuts[v]}
            </option>
          ))}
        </SelectField>
      </div>
      <div className="flex flex-wrap gap-3">
        <Button type="submit" size="md" block={false} disabled={pending}>
          {lt.save}
        </Button>
        <Button type="button" variant="secondary" size="md" block={false} onClick={onDone}>
          {lt.cancel}
        </Button>
      </div>
    </form>
  );
}

// ---------- Aide et support ----------

/** « Aide et support » (F-237) : les réponses d'abord, puis l'assistant et l'équipe. */
export function HelpScreen() {
  const { data } = useQuery(clientQuery("aide"));
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [assistant, setAssistant] = useState(false);
  if (!data) return <PageLoading />;
  const h = t.help;
  const needle = normalize(query.trim());
  const items = data.sections.flatMap((s) => s.items);
  const shown = needle
    ? items.filter((item) => normalize(`${item.q} ${item.a}`).includes(needle))
    : items;
  return (
    <main className="mx-auto flex w-full max-w-3xl animate-menao-fade-up flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10 motion-reduce:animate-none">
      <PageTitle title={h.title} intro={h.intro} />
      <section className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5 shadow-card sm:p-6">
        <label className="flex h-12 items-center gap-2 rounded-input border border-border bg-surface px-3.5 text-muted-foreground focus-within:ring-4 focus-within:ring-primary/20">
          <Search aria-hidden="true" className="size-4 shrink-0" />
          <span className="sr-only">{h.searchLabel}</span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={h.search}
            className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none placeholder:text-muted-foreground"
          />
        </label>
        {shown.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">{h.none}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {shown.map((item) => (
              <li key={item.q}>
                <details className="group">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-3 font-semibold [&::-webkit-details-marker]:hidden">
                    {item.q}
                    <ChevronRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90 motion-reduce:transition-none"
                    />
                  </summary>
                  <p className="pb-4 text-sm leading-relaxed text-label">{item.a}</p>
                </details>
              </li>
            ))}
          </ul>
        )}
        <div className="flex flex-col gap-2.5 pt-2">
          <Button type="button" size="md" onClick={() => setAssistant(true)}>
            <MessageSquareText aria-hidden="true" className="size-4" />
            {h.askAssistant}
          </Button>
          <ButtonLink href="/contact" variant="secondary" size="md">
            <Mail aria-hidden="true" className="size-4" />
            {h.writeTeam}
          </ButtonLink>
          <p className="text-[0.8125rem] text-muted-foreground">{h.note}</p>
        </div>
      </section>
      {assistant && (
        <Suspense fallback={null}>
          <ClientAssistantPanel
            trades={data.trades}
            onClose={() => setAssistant(false)}
            onUseDraft={(draft) => {
              setAssistant(false);
              const params = new URLSearchParams({ q: draft.description });
              if (draft.trade) params.set("metier", draft.trade);
              router.push(`/mon-espace/nouvelle-demande?${params}` as Route);
            }}
          />
        </Suspense>
      )}
    </main>
  );
}

// ---------- Application MENAO ----------

/** « Application MENAO » (F-237) : le code à scanner et les liens des magasins. */
export function AppScreen() {
  const { data } = useQuery(clientQuery("application"));
  if (!data) return <PageLoading />;
  const a = t.app;
  const stores: [string | null, string][] = [
    [data.appStoreUrl, a.appStore],
    [data.playStoreUrl, a.playStore],
  ];
  return (
    <main className="mx-auto flex w-full max-w-3xl animate-menao-fade-up flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10 motion-reduce:animate-none">
      <PageTitle title={a.title} intro={a.intro} />
      <section className="flex flex-col gap-5 rounded-card border border-border bg-surface p-5 shadow-card sm:flex-row sm:items-center sm:p-7">
        <BrandQr
          qr={data.qr}
          label={fr.appDownload.qrAlt}
          className="size-40 shrink-0 self-center rounded-input border border-border"
        />
        <div className="flex flex-col gap-4">
          <div className="flex items-start gap-3">
            <IconChip color={CLIENT_NAV_COLORS.accueil} className="size-10 rounded-xl">
              <Smartphone className="size-5" />
            </IconChip>
            <p className="text-[0.9375rem] leading-relaxed text-label">{a.text}</p>
          </div>
          {stores.some(([url]) => url) ? (
            <div className="flex flex-wrap gap-2.5">
              {stores.map(([url, label]) =>
                url ? (
                  <a
                    key={label}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full bg-foreground px-6 text-[0.9375rem] font-semibold text-white hover:opacity-90"
                  >
                    {label}
                  </a>
                ) : null,
              )}
            </div>
          ) : (
            <p className="text-sm font-medium text-muted-foreground">{a.soon}</p>
          )}
          <p className="text-[0.8125rem] text-muted-foreground">{a.scan}</p>
        </div>
      </section>
    </main>
  );
}
