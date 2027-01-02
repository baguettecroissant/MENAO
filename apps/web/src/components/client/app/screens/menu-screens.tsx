"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { notFound, useSearchParams } from "next/navigation";
import { Suspense, useMemo, useState } from "react";
import { InviteArtisanForm } from "@/app/mon-espace/inviter-un-artisan/invite-form";
import type { ScreenProps } from "@/components/app/screens";
import { ChantierDocuments, type ChantierDocument } from "@/components/chantier/chantier-dossier";
import { GuaranteesCard, StepsCard } from "@/components/client/space/guide-cards";
import { TradePill } from "@/components/client/space/parts";
import { VisitingCard, type CardDraft } from "@/components/client/space/visiting-card";
import { EmptyState } from "@/components/empty-state";
import { ConversationMenu } from "@/components/messages/block";
import { Conversation } from "@/components/messages/conversation";
import { ProConversationPane, ProMessagesLayout } from "@/components/messages/pro-messages-layout";
import { MiniSheet } from "@/components/objects/sheet";
import { PageLoading } from "@/components/page-loading";
import { NeedForm } from "@/components/project/need-form";
import { NeedFormFromQuery } from "@/components/project/need-form-from-query";
import { SelectField, StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { clientKey, clientQuery } from "@/lib/client/queries";
import { formatDay, formatDayMonth } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { useMedia } from "@/lib/use-media";

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

/**
 * Écrans du menu de l'espace client, affichés par le navigateur (navigation sans serveur,
 * ADR 0417) : depuis le cache dès le clic, puis avec les données fraîches.
 */

const WIDE = "(min-width: 64rem)";

/** Messages du client (F-40) : une conversation par chantier, la plus récente en premier. */
export function MessagesScreen() {
  const t = fr.messages;
  const { data } = useQuery(clientQuery("messages"));
  const [now] = useState(() => new Date());
  const avatars = useMemo(() => new Map(Object.entries(data?.avatars ?? {})), [data]);
  const wide = useMedia(WIDE);
  if (!data) return <PageLoading />;
  // Ordinateur (F-461) : la dernière conversation est déjà ouverte, sans un panneau vide à côté.
  // Seulement là où elle se voit : l'ouvrir la marque comme lue.
  const latest = wide ? data.rows[0]?.chantier_id : undefined;
  if (latest) return <ConversationScreen params={{ id: latest }} />;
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
    <div className="flex flex-wrap items-center gap-3 rounded-card border border-border bg-surface p-3.5 shadow-card">
      <div className="flex min-w-48 flex-1 items-center gap-3">
        <MiniSheet kind="devis" signed={quote.signed} />
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="text-sm font-bold">{m.quoteTitle(quote.numero)}</p>
          <p className="text-xs text-pretty text-muted-foreground">
            {quote.signed
              ? m.quoteSigned(amount)
              : m.quoteDetail(amount, quote.validUntil ? formatDayMonth(quote.validUntil) : null)}
          </p>
        </div>
      </div>
      <Link
        href={`/mon-espace/devis/${quote.id}` as AnyRoute}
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
      <div className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
            {t.title}
          </h1>
          <p className="text-[0.9375rem] text-label sm:text-base">{t.subtitle}</p>
        </div>
        {/* Lot 107 : plus de compteurs au-dessus, les filtres portent déjà le nombre de chaque type. */}
        {data.sections.length > 0 && (
          <div role="group" aria-label={f.filtersLabel} className="flex flex-wrap gap-1.5 sm:gap-2">
            {DOC_FILTERS.map((k) => (
              <button
                key={k}
                type="button"
                aria-pressed={filter === k}
                onClick={() => setFilter(k)}
                className={`inline-flex min-h-10 items-center gap-1.5 rounded-full border px-2.5 text-sm font-semibold transition-colors sm:gap-2 sm:px-4 focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
                  filter === k
                    ? "border-ink bg-ink text-white"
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
          // Une chemise par chantier, sur deux colonnes dès que la place le permet (ADR 0440).
          <div className="-mb-6 gap-6 xl:columns-2 4xl:columns-3 [&>*]:mb-6 [&>*]:break-inside-avoid">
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

/** « Un autre endroit » dans « Pour quel logement ? ». */
const ELSEWHERE = "ailleurs";

/**
 * « Démarrer un chantier » dans l'espace client (maquettes « Démarrer un projet ») : même saisie que la page
 * publique (texte, dictée, photos, analyse), sans quitter l'espace ; les étapes et les garanties à
 * côté, sur le fond uni de l'espace (F-461).
 */
export function NewRequestScreen() {
  const t = fr.myChantiers;
  const n = t.newRequest;
  const { data } = useQuery(clientQuery("nouvelle-demande"));
  const asked = useSearchParams();
  const [picked, setPicked] = useState<string | null>(null);
  if (!data) return <PageLoading />;
  const { trades, homes } = data;
  // Plusieurs logements (F-477) : celui du lien (`?bien=`), sinon le premier ; « Redemander un
  // devis » garde l'adresse du chantier précédent.
  const choosing = homes.length > 0 && !asked.has("depuis");
  const wanted = picked ?? asked.get("bien");
  const home =
    homes.find((h) => h.id === wanted)?.id ?? (wanted === ELSEWHERE ? null : homes[0]?.id);
  const homeId = choosing ? (home ?? null) : undefined;
  return (
    <main className="mx-auto w-full max-w-app px-4 pt-5 pb-8 sm:px-6 sm:pt-8 lg:px-10 3xl:pt-12">
      <h1 className="text-[1.9375rem] leading-[1.05] sm:text-[2.5rem] 3xl:text-[3rem]">
        {t.start}
      </h1>
      <p className="mt-1.5 max-w-2xl text-base text-pretty text-label 3xl:text-lg">{n.intro}</p>
      <div className="@container mt-5 sm:mt-7">
        <div className="grid items-start gap-6 @4xl:grid-cols-[minmax(0,1fr)_minmax(19rem,min(34%,23.25rem))]">
          <div className="min-w-0">
            {choosing && (
              <div className="mb-4 max-w-xl">
                <SelectField
                  label={n.which}
                  name="logement"
                  value={homeId ?? ELSEWHERE}
                  onChange={(e) => setPicked(e.target.value)}
                >
                  {homes.map((h) => (
                    <option key={h.id} value={h.id}>
                      {[h.name, h.place].filter(Boolean).join(" · ")}
                    </option>
                  ))}
                  <option value={ELSEWHERE}>{n.elsewhere}</option>
                </SelectField>
              </div>
            )}
            <Suspense fallback={<NeedForm trades={trades} variant="cover" />}>
              <NeedFormFromQuery trades={trades} variant="cover" homeId={homeId} />
            </Suspense>
          </div>
          <div className="flex flex-col gap-4 lg:gap-6">
            <StepsCard title={n.howTitle} items={n.howSteps} stacked />
            <GuaranteesCard
              title={n.guaranteesTitle}
              items={[
                [n.verifiedTitle, n.verifiedText],
                [n.freeTitle, n.freeText],
              ]}
            />
          </div>
        </div>
      </div>
    </main>
  );
}

const BLANK_CARD: CardDraft = {
  company: "",
  name: "",
  trade: "",
  phone: "",
  email: "",
  city: "",
};

/**
 * « Invitez votre artisan de confiance » (ADR 0162) : le particulier donne les coordonnées d'un
 * artisan qui n'est pas sur MENAO ; suivi de ses invitations.
 */
export function InviteScreen() {
  const t = fr.inviteArtisan;
  const { data } = useQuery(clientQuery("inviter"));
  const [draft, setDraft] = useState<CardDraft | null>(null);
  if (!data) return <PageLoading />;
  const { invitations } = data;
  // Le formulaire à gauche ; à droite, la carte de visite qui se remplit (F-353), puis le suivi.
  return (
    <main className="mx-auto flex w-full max-w-app flex-col gap-6 px-4 py-6 sm:px-6 sm:py-10 lg:px-10">
      <div className="flex max-w-3xl flex-col gap-2">
        <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
          {t.title}
        </h1>
        <p className="text-[0.9375rem] text-label sm:text-base">{t.intro}</p>
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem] 3xl:grid-cols-[minmax(0,1fr)_30rem]">
        <section className="rounded-card border border-border bg-surface p-5 shadow-card sm:p-6">
          <InviteArtisanForm trades={data.trades} onDraft={setDraft} />
        </section>
        <div className="flex min-w-0 flex-col gap-8">
          <VisitingCard draft={draft ?? BLANK_CARD} className="mx-4 my-6 max-xl:hidden" />
          {invitations.length > 0 && (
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
      </div>
    </main>
  );
}
