"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Euro, FileSignature, ShieldCheck } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { InviteArtisanForm } from "@/app/mon-espace/inviter-un-artisan/invite-form";
import type { ScreenProps } from "@/components/app/screens";
import { ChantierDocuments, type ChantierDocument } from "@/components/chantier/chantier-dossier";
import { TradePill } from "@/components/client/space/parts";
import { EmptyState } from "@/components/empty-state";
import { ConversationMenu } from "@/components/messages/block";
import { Conversation } from "@/components/messages/conversation";
import { ProConversationPane, ProMessagesLayout } from "@/components/messages/pro-messages-layout";
import { PageLoading } from "@/components/page-loading";
import { sheetCard } from "@/components/pro/sheet";
import { NeedForm } from "@/components/project/need-form";
import { NeedFormFromQuery } from "@/components/project/need-form-from-query";
import { StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { clientKey, clientQuery } from "@/lib/client/queries";
import { formatDay, formatDayMonth } from "@/lib/format";

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/**
 * Écrans du menu de l'espace client, affichés par le navigateur (navigation sans serveur,
 * ADR 0417) : depuis le cache dès le clic, puis avec les données fraîches.
 */

/** Messages du client (F-40) : une conversation par chantier, la plus récente en premier. */
export function MessagesScreen() {
  const t = fr.messages;
  const { data } = useQuery(clientQuery("messages"));
  const [now] = useState(() => new Date());
  const avatars = useMemo(() => new Map(Object.entries(data?.avatars ?? {})), [data]);
  if (!data) return <PageLoading />;
  // Refonte « Nette » (ADR 0256) : mêmes deux colonnes que l'espace pro.
  return (
    <ProMessagesLayout
      base="/mon-espace/messages"
      subtitle={t.subtitleClient}
      rows={data.rows}
      avatarUrls={avatars}
      now={now}
      tradeCodes={data.tradeCodes}
      empty={
        data.rows.length === 0 ? (
          <EmptyState illustration="messages">{t.emptyClient}</EmptyState>
        ) : undefined
      }
    />
  );
}

/** Conversation du client avec l'artisan de son chantier (F-40), la liste à gauche. */
export function ConversationScreen({ params }: ScreenProps) {
  const t = fr.messages;
  const id = params.id ?? "";
  const queryClient = useQueryClient();
  const { data: view } = useQuery(clientQuery("conversation", id));
  const { data: list } = useQuery(clientQuery("messages"));
  const [now] = useState(() => new Date());
  const avatars = useMemo(() => new Map(Object.entries(list?.avatars ?? {})), [list]);
  if (!view || !list) return <PageLoading />;
  if (view.kind === "absent") notFound();
  // Blocage (F-344) : il vaut pour toutes les conversations avec cette entreprise.
  const blockChanged = () => {
    void queryClient.invalidateQueries({ queryKey: clientKey("conversation") });
    void queryClient.invalidateQueries({ queryKey: clientKey("messages") });
  };
  return (
    <ProMessagesLayout
      base="/mon-espace/messages"
      subtitle={t.subtitleClient}
      rows={list.rows}
      avatarUrls={avatars}
      now={now}
      activeId={id}
      tradeCodes={list.tradeCodes}
    >
      <ProConversationPane
        backHref="/mon-espace/messages"
        chantierHref={`/mon-espace/chantiers/${id}`}
        title={view.title}
        otherName={view.artisanName}
        avatar={view.avatar}
        phone={null}
        badge={<TradePill code={view.tradeCode} label={view.tradeLabel} small />}
        chantierButton={fr.clientSpace.messages.seeChantier}
        menu={
          <ConversationMenu
            chantierId={id}
            otherName={view.artisanName}
            audience="client"
            block={view.block}
            onChange={blockChanged}
          />
        }
      >
        <Conversation
          chantierId={id}
          otherName={view.artisanName}
          messages={view.messages}
          hasOlder={view.hasOlder}
          lock={view.lock}
          block={view.block}
          onBlockChange={blockChanged}
          insert={
            view.quote && {
              at: view.quote.at,
              day: view.quote.day,
              node: <QuoteInThread quote={view.quote} />,
            }
          }
          onChange={() => {
            void queryClient.invalidateQueries({ queryKey: clientKey("conversation", id) });
            void queryClient.invalidateQueries({ queryKey: clientKey("messages") });
          }}
        />
      </ProConversationPane>
    </ProMessagesLayout>
  );
}

const DOC_FILTERS = ["all", "devis", "facture", "pv"] as const;
type DocFilter = (typeof DOC_FILTERS)[number];

/** Devis du chantier dans le fil de la conversation (lot 96, F-237). */
function QuoteInThread({
  quote,
}: {
  quote: {
    id: string;
    numero: string;
    signed: boolean;
    validUntil: string | null;
    totalCents: number | null;
  };
}) {
  const m = fr.clientSpace.messages;
  const amount = euros.format((quote.totalCents ?? 0) / 100);
  return (
    <div className="flex items-center gap-3 rounded-card border border-border bg-surface p-3.5 shadow-card">
      <span
        aria-hidden="true"
        className="flex size-11 shrink-0 items-center justify-center rounded-input bg-primary-soft text-primary-strong"
      >
        <FileSignature className="size-5" />
      </span>
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="truncate text-sm font-bold">{m.quoteTitle(quote.numero)}</p>
        <p className="truncate text-xs text-muted-foreground">
          {quote.signed
            ? m.quoteSigned(amount)
            : m.quoteDetail(amount, quote.validUntil ? formatDayMonth(quote.validUntil) : null)}
        </p>
      </div>
      <Link
        href={`/mon-espace/devis/${quote.id}` as Route}
        className={`inline-flex min-h-10 shrink-0 items-center rounded-full px-4 text-sm font-semibold focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
          quote.signed
            ? "border border-border bg-surface hover:bg-background"
            : "bg-primary text-primary-foreground hover:bg-primary-strong"
        }`}
      >
        {quote.signed ? m.quoteSee : m.quoteOpen}
      </Link>
    </div>
  );
}

/**
 * « Mes documents » (maquette « Mes chantiers - Mobile », onglet Documents) : devis, factures et
 * PV de réception de tous les chantiers du client, servis après contrôle d'accès.
 */
export function DocumentsScreen() {
  const t = fr.clientDocuments;
  const f = fr.clientSpace.documents;
  const { data } = useQuery(clientQuery("documents"));
  const [filter, setFilter] = useState<DocFilter>("all");
  if (!data) return <PageLoading />;
  const keep = (d: ChantierDocument) => filter === "all" || d.kind === filter;
  const all = data.sections.flatMap((s) => s.documents);
  const count = (k: DocFilter) =>
    k === "all" ? all.length : all.filter((d) => d.kind === k).length;
  const label = { all: f.all, devis: f.quotes, facture: f.invoices, pv: f.pv } as const;
  const sections = data.sections
    .map((s) => ({ ...s, documents: s.documents.filter(keep) }))
    .filter((s) => s.documents.length > 0);
  // Refonte « Nette » (ADR 0256) : grand titre, une carte par chantier ; lot 96 (F-237) : filtres
  // par type et couleur du métier de chaque chantier.
  return (
    <main>
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
            {t.title}
          </h1>
          <p className="text-[0.9375rem] text-label sm:text-base">{t.subtitle}</p>
        </div>
        {/* Lot 107 : plus de compteurs au-dessus, les filtres portent déjà le nombre de chaque type. */}
        {data.sections.length > 0 && (
          <div role="group" aria-label={f.filtersLabel} className="flex flex-wrap gap-2">
            {DOC_FILTERS.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={filter === k}
                onClick={() => setFilter(k)}
                className={`inline-flex min-h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
                  filter === k
                    ? "border-foreground bg-foreground text-surface"
                    : "border-border bg-surface text-label hover:bg-background"
                }`}
              >
                {label[k]}
                <span
                  className={`rounded-full px-1.5 text-xs ${filter === k ? "bg-surface/20" : "bg-background"}`}
                >
                  {count(k)}
                </span>
              </button>
            ))}
          </div>
        )}
        {data.sections.length === 0 ? (
          <EmptyState illustration="documents">{t.empty}</EmptyState>
        ) : sections.length === 0 ? (
          <p className="text-sm text-muted-foreground">{f.none}</p>
        ) : (
          // Grand écran (ADR 0440) : les chantiers sur deux colonnes.
          <div className="grid items-start gap-6 3xl:grid-cols-2">
            {sections.map((section) => (
              <ChantierDocuments
                key={section.id}
                title={section.title}
                issuer={section.issuer}
                headingId={`documents-${section.id}`}
                documents={section.documents}
                badge={
                  section.projectId ? (
                    <TradePill code={data.tradeCodes[section.projectId]} small />
                  ) : null
                }
              />
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

/**
 * « Démarrer un chantier » depuis l'espace client (F-05, ADR 0042) : même saisie que la page
 * publique (texte, dictée, photos, analyse), sans quitter l'espace.
 */
export function NewRequestScreen() {
  const t = fr.myChantiers;
  const n = t.newRequest;
  const { data } = useQuery(clientQuery("nouvelle-demande"));
  if (!data) return <PageLoading />;
  const { trades } = data;
  // Refonte « Nette » (lot 48, ADR 0317) : la saisie du lot 12 à gauche, « Comment ça marche » et
  // les garanties à droite, dans l'espace client.
  return (
    <main className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[1.75rem] leading-[1.05] sm:text-[2rem]">{t.start}</h1>
        <p className="text-base text-label">{n.intro}</p>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21.25rem]">
        <div className="min-w-0">
          <Suspense fallback={<NeedForm trades={trades} />}>
            <NeedFormFromQuery trades={trades} />
          </Suspense>
        </div>
        <div className="flex flex-col gap-4">
          <section aria-labelledby="comment-ca-marche" className={sheetCard}>
            <h2 id="comment-ca-marche" className="text-base font-bold tracking-tight">
              {n.howTitle}
            </h2>
            <ol className="flex flex-col">
              {n.howSteps.map(([title, text], index) => (
                <li key={title} className="flex gap-3 border-t border-border py-2.5">
                  <span className="flex size-[1.625rem] shrink-0 items-center justify-center rounded-full bg-foreground text-[0.8125rem] font-bold text-white">
                    {index + 1}
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <b className="text-[0.90625rem] font-semibold">{title}</b>
                    <span className="text-[0.84375rem] text-muted-foreground">{text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <section aria-labelledby="garanties" className={sheetCard}>
            <h2 id="garanties" className="text-base font-bold tracking-tight">
              {n.guaranteesTitle}
            </h2>
            <ul className="flex flex-col">
              <li className="flex items-center gap-3 border-t border-border py-2.5">
                <span className="flex size-[2.125rem] shrink-0 items-center justify-center rounded-[0.625rem] bg-success-soft text-success">
                  <ShieldCheck aria-hidden="true" className="size-[1.0625rem]" />
                </span>
                <span className="flex flex-col">
                  <b className="text-[0.90625rem] font-semibold">{n.verifiedTitle}</b>
                  <span className="text-[0.8125rem] text-muted-foreground">{n.verifiedText}</span>
                </span>
              </li>
              <li className="flex items-center gap-3 border-t border-border py-2.5">
                <span className="flex size-[2.125rem] shrink-0 items-center justify-center rounded-[0.625rem] bg-background text-label">
                  <Euro aria-hidden="true" className="size-[1.0625rem]" />
                </span>
                <span className="flex flex-col">
                  <b className="text-[0.90625rem] font-semibold">{n.freeTitle}</b>
                  <span className="text-[0.8125rem] text-muted-foreground">{n.freeText}</span>
                </span>
              </li>
            </ul>
          </section>
        </div>
      </div>
    </main>
  );
}

/**
 * « Invitez votre artisan de confiance » (ADR 0162) : le particulier donne les coordonnées d'un
 * artisan qui n'est pas sur MENAO ; suivi de ses invitations.
 */
export function InviteScreen() {
  const t = fr.inviteArtisan;
  const { data } = useQuery(clientQuery("inviter"));
  if (!data) return <PageLoading />;
  const { invitations } = data;
  const hasList = invitations.length > 0;
  // Refonte « Nette » (ADR 0256) : le formulaire à gauche, les invitations à droite.
  return (
    <main className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10">
      <div className="flex max-w-3xl flex-col gap-2">
        <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
          {t.title}
        </h1>
        <p className="text-[0.9375rem] text-label sm:text-base">{t.intro}</p>
      </div>
      <div
        className={`grid items-start gap-6 ${hasList ? "lg:grid-cols-[minmax(0,1fr)_22rem]" : "max-w-3xl"}`}
      >
        <section className="rounded-card border border-border bg-surface p-5 shadow-card sm:p-6">
          <InviteArtisanForm trades={data.trades} />
        </section>
        {hasList && (
          <section
            aria-labelledby="invitations"
            className="overflow-hidden rounded-card border border-border bg-surface shadow-card"
          >
            <h2 id="invitations" className="px-5 pt-4 pb-2.5 text-lg">
              {t.listTitle}
            </h2>
            <ul className="divide-y divide-border border-t border-border">
              {invitations.map((invitation) => (
                <li key={invitation.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-semibold">{invitation.company}</span>
                    <span className="text-[0.8125rem] text-muted-foreground">
                      {t.sentOn(formatDay(invitation.created_at))}
                    </span>
                  </span>
                  <StatusBadge tone={invitation.status === "inscrit" ? "success" : "neutral"}>
                    {t.status[invitation.status]}
                  </StatusBadge>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </main>
  );
}
