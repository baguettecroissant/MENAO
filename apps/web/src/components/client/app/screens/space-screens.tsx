"use client";

import { clientChantierGauge } from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import {
  BadgeCheck,
  ChevronRight,
  Mail,
  MessageCircle,
  MessageSquareText,
  Search,
  Smartphone,
  Star,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { lazy, Suspense, useState } from "react";
import { BrandQr } from "@/components/brand/brand-qr";
import { ChantierCover } from "@/components/chantier/chantier-parts";
import { TradePill } from "@/components/client/space/parts";
import { tradeCover } from "@/components/client/space/trade-cover";
import { EmptyState } from "@/components/empty-state";
import ecranAccueil from "@/components/home-decors/assets/ecran-accueil.webp";
import ecranSuivi from "@/components/home-decors/assets/ecran-suivi.webp";
import { RealObject } from "@/components/objects/objects";
import { PageLoading } from "@/components/page-loading";
import { ScreenPhone } from "@/components/pro-landing/screen-phone";
import { ArtisanPhoto } from "@/components/project/artisan-photo";
import { Button, ButtonLink, TextLink } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { clientQuery } from "@/lib/client/queries";
import { rehirePath } from "@/lib/project/paths";
import type { AnyRoute } from "@/lib/route";
import { frenchSpacing } from "@/lib/site/typography";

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
    <main className="mx-auto flex w-full max-w-app animate-menao-fade-up flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:px-10 motion-reduce:animate-none">
      <PageTitle title={a.title} intro={a.intro} />
      {data.artisans.length === 0 ? (
        <EmptyState illustration="chantiers" title={a.emptyTitle} className="py-12">
          {a.empty}
        </EmptyState>
      ) : (
        // Une carte couchée par artisan : la photo à gauche, qui il est, puis ce qu'on peut faire (F-461).
        <ul className="grid gap-5 xl:grid-cols-2 4xl:grid-cols-3">
          {data.artisans.map((artisan) => {
            const cover = tradeCover(artisan.tradeCode)?.card ?? artisan.photoUrl;
            const step = clientChantierGauge(artisan.status);
            const state =
              step === null || step >= 4 ? a.finishedIn(artisan.year) : (a.state[step] ?? "");
            return (
              <li
                key={artisan.artisanId}
                className="flex flex-col overflow-hidden rounded-card border border-border bg-surface shadow-card sm:flex-row"
              >
                <div className="relative h-32 shrink-0 sm:h-auto sm:w-44 3xl:w-56">
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element -- URL signée ou photo précompressée (spec §4.4)
                    <img
                      src={cover}
                      alt=""
                      className="absolute inset-0 size-full object-cover sm:object-[82%_50%]"
                    />
                  ) : (
                    <ChantierCover
                      url={null}
                      trade={artisan.tradeLabel}
                      compact
                      className="size-full"
                    />
                  )}
                </div>
                <div className="flex min-w-0 flex-1 flex-col gap-4 p-5 sm:p-6">
                  <div className="flex items-center gap-3.5">
                    <ArtisanPhoto
                      url={artisan.avatarUrl}
                      name={artisan.name}
                      className="size-16 shrink-0 rounded-2xl"
                      initialsClassName="text-xl"
                    />
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <h2 className="text-[1.375rem] leading-tight font-bold">{artisan.name}</h2>
                      <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
                        <BadgeCheck aria-hidden="true" className="size-4 shrink-0 text-success" />
                        {[a.verified, artisan.city].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col items-start gap-2">
                    <TradePill code={artisan.tradeCode} label={artisan.tradeLabel} small />
                    <p className="text-[0.9375rem] text-label">
                      {artisan.title} · {state}
                    </p>
                    {/* Note : seulement après la clôture, comme dans l'appli (ADR 0439). */}
                    {artisan.score !== null ? (
                      <p className="flex items-center gap-2 text-[0.8125rem] text-muted-foreground">
                        <span aria-hidden="true" className="flex gap-0.5">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`size-4 ${artisan.score && n <= artisan.score ? "fill-[#f5b400] text-[#f5b400]" : "text-border-strong"}`}
                            />
                          ))}
                        </span>
                        {a.rated(artisan.score)}
                      </p>
                    ) : artisan.status === "cloture" ? (
                      <TextLink
                        href={`/mon-espace/chantiers/${artisan.chantierId}/avis` as AnyRoute}
                        className="self-start text-sm font-semibold"
                      >
                        {fr.chantier.reviewInvite.cta(artisan.name)}
                      </TextLink>
                    ) : null}
                  </div>
                  {/* Lot 107 : « Redemander un devis » sur chaque carte, comme le promet la page. */}
                  <div className="mt-auto flex flex-col gap-2 pt-1.5">
                    <ButtonLink
                      href={
                        rehirePath(artisan.artisanId, artisan.chantierId, artisan.name) as AnyRoute
                      }
                      size="md"
                    >
                      {a.rehire}
                    </ButtonLink>
                    <div className="flex gap-2">
                      <Link
                        href={`/mon-espace/chantiers/${artisan.chantierId}` as AnyRoute}
                        className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-border-strong bg-surface px-4 text-[0.9375rem] font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                      >
                        {a.chantier}
                      </Link>
                      <Link
                        href={`/mon-espace/messages/${artisan.chantierId}` as AnyRoute}
                        aria-label={a.write(artisan.name)}
                        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-border-strong bg-surface hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
                      >
                        <MessageCircle aria-hidden="true" className="size-5" />
                      </Link>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
          <li className="flex">
            <InviteCard />
          </li>
        </ul>
      )}
      {data.artisans.length === 0 && <InviteCard />}
    </main>
  );
}

/** « Invitez votre artisan de confiance » (ADR 0162), à côté des artisans déjà connus. */
function InviteCard() {
  return (
    <section
      aria-labelledby="inviter"
      className="group flex w-full flex-col items-start gap-4 rounded-card border border-border bg-surface p-5 shadow-card sm:flex-row sm:items-center sm:gap-6 sm:p-6"
    >
      <RealObject name="carte" className="size-20" />
      <div className="flex flex-1 flex-col gap-1">
        <h2 id="inviter" className="text-lg font-bold">
          {fr.inviteArtisan.title}
        </h2>
        <p className="text-[0.9375rem] text-label">{fr.inviteArtisan.cardText}</p>
      </div>
      <ButtonLink href="/mon-espace/inviter-un-artisan" variant="secondary" size="md" block={false}>
        {fr.inviteArtisan.cardAction}
      </ButtonLink>
    </section>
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
    <main className="mx-auto flex w-full max-w-[90rem] animate-menao-fade-up flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:px-10 motion-reduce:animate-none">
      <PageTitle title={h.title} intro={h.intro} />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] 3xl:grid-cols-[minmax(0,1fr)_26rem]">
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
                      {frenchSpacing(item.q)}
                      <ChevronRight
                        aria-hidden="true"
                        className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-90 motion-reduce:transition-none"
                      />
                    </summary>
                    <p className="pb-4 text-sm leading-relaxed text-label">
                      {frenchSpacing(item.a)}
                    </p>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </section>
        <aside className="flex flex-col gap-2.5 rounded-card border border-border bg-surface p-5 shadow-card sm:p-6 xl:sticky xl:top-8">
          <RealObject name="lettre" className="mx-auto mb-2 h-24 w-28" />
          <Button type="button" size="md" onClick={() => setAssistant(true)}>
            <MessageSquareText aria-hidden="true" className="size-4" />
            {h.askAssistant}
          </Button>
          <ButtonLink href="/contact" variant="secondary" size="md">
            <Mail aria-hidden="true" className="size-4" />
            {h.writeTeam}
          </ButtonLink>
          <p className="text-[0.8125rem] text-muted-foreground">{h.note}</p>
        </aside>
      </div>
      {assistant && (
        <Suspense fallback={null}>
          <ClientAssistantPanel
            trades={data.trades}
            onClose={() => setAssistant(false)}
            onUseDraft={(draft) => {
              setAssistant(false);
              const params = new URLSearchParams({ q: draft.description });
              if (draft.trade) params.set("metier", draft.trade);
              router.push(`/mon-espace/nouvelle-demande?${params}` as AnyRoute);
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
    <main className="mx-auto grid w-full max-w-[90rem] animate-menao-fade-up items-center gap-x-10 gap-y-8 px-4 py-6 sm:px-6 sm:py-10 lg:px-10 xl:grid-cols-[minmax(0,1fr)_minmax(0,30rem)] motion-reduce:animate-none">
      <div className="flex flex-col gap-6">
        <PageTitle title={a.title} intro={a.intro} />
        <section className="flex flex-col gap-5 rounded-card border border-border bg-surface p-5 shadow-card sm:flex-row sm:items-center sm:p-7">
          <BrandQr
            qr={data.qr}
            label={fr.appDownload.qrAlt}
            className="size-40 shrink-0 self-center rounded-input border border-border"
          />
          <div className="flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <Smartphone
                aria-hidden="true"
                className="mt-0.5 size-5 shrink-0 text-primary-strong"
              />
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
                      className="inline-flex min-h-12 flex-1 items-center justify-center rounded-full bg-ink px-6 text-[0.9375rem] font-semibold text-white hover:opacity-90"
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
      </div>
      {/* Les vrais écrans de l'application : l'accueil et le suivi d'un chantier. */}
      <div aria-hidden="true" className="flex items-start justify-center gap-5 pb-6 sm:gap-8">
        <div className="w-[42%] max-w-56">
          <ScreenPhone screen={ecranAccueil} alt="" />
        </div>
        <div className="mt-14 w-[42%] max-w-56">
          <ScreenPhone screen={ecranSuivi} alt="" />
        </div>
      </div>
    </main>
  );
}
