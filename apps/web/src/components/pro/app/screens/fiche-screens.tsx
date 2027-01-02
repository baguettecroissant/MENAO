"use client";

import { messageTemplates } from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ConversationMenu } from "@/components/messages/block";
import { Conversation } from "@/components/messages/conversation";
import { ProConversationPane, ProMessagesLayout } from "@/components/messages/pro-messages-layout";
import { PageLoading } from "@/components/page-loading";
import { useReadyReply } from "@/components/pro/agent/ready-reply";
import { ExpenseDetailView } from "@/components/pro/expense-detail";
import { RequestOpportunityView } from "@/components/pro/request-opportunity";
import { ficheKey, ficheQuery } from "@/lib/artisan/fiche-queries";
import { conversationsQuery } from "@/lib/artisan/menu-queries";
import { useLiveRefresh, type LiveTable } from "@/lib/query/use-live-refresh";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/client";
import { useProSpace } from "../space-context";
import { Gone } from "../gone";
import type { ScreenProps } from "./registry";

/**
 * Fiches à identifiant de l'espace pro, affichées par le navigateur (navigation sans serveur,
 * ADR 0415) : déjà lues (lien à l'écran, visite précédente), elles s'ouvrent sans attendre.
 */

/** Opportunité (F-17) : fixer un rendez-vous ou refuser ; ensuite, la fiche du chantier. */
export function RequestScreen({ params }: ScreenProps) {
  const id = params.id ?? "";
  const { today } = useProSpace();
  const queryClient = useQueryClient();
  const { data: view } = useQuery(ficheQuery(queryClient, "demande", id));
  const chantierId = view?.kind === "chantier" ? view.chantierId : null;
  // Rendez-vous fixé : la demande s'ouvre sur le chantier, comme la page du serveur (redirection).
  useEffect(() => {
    if (chantierId) window.history.replaceState(null, "", `/pro/chantiers/${chantierId}`);
  }, [chantierId]);

  if (!view || view.kind === "chantier") return <PageLoading />;
  if (view.kind === "absent") return <Gone kind="demande" />;
  return (
    <RequestOpportunityView
      r={view.r}
      photoUrls={view.photoUrls}
      left={view.left}
      open={view.open}
      minDate={today}
      trades={view.trades}
      agenda={view.agenda}
      proposedSlots={view.proposedSlots}
      clientReputation={view.clientReputation}
      partners={view.partners}
      draftCard={view.draftCard}
      size={view.size}
      jobRange={view.jobRange}
      tradeCode={view.tradeCode}
      km={view.km}
    />
  );
}

/** Un nouveau message relit la liste des conversations (les règles d'accès filtrent). */
const LIVE: readonly LiveTable[] = [{ table: "messages" }];

/**
 * Conversation avec le client d'un chantier (F-40) ; en grand écran, la liste des conversations
 * reste à gauche (ADR 0249).
 */
export function ConversationScreen({ params }: ScreenProps) {
  const id = params.id ?? "";
  const { artisanId, teamPosition } = useProSpace();
  const [supabase] = useState(createClient);
  const [now] = useState(() => new Date());
  const queryClient = useQueryClient();
  const query = ficheQuery(queryClient, "conversation", id);
  const { data: view } = useQuery(query);
  const list = conversationsQuery(supabase, artisanId);
  const { data } = useQuery(list);
  useLiveRefresh("conversations", artisanId, LIVE, list.queryKey);
  const ready = useReadyReply(id);
  const avatars = useMemo(() => new Map(Object.entries(data?.avatarUrls ?? {})), [data]);

  if (!data) return <PageLoading />;
  // La liste reste en place pendant que la conversation arrive (F-454).
  if (!view)
    return (
      <ProMessagesLayout rows={data.rows} avatarUrls={avatars} now={now} activeId={id}>
        <div className="p-5">
          <PageLoading inMain cards={1} />
        </div>
      </ProMessagesLayout>
    );
  if (view.kind === "absent") return <Gone kind="conversation" />;
  const avatarPath = data.rows.find((r) => r.chantier_id === id)?.other_avatar_path;
  // Blocage (F-344) : il vaut pour toutes les conversations avec ce client.
  const blockChanged = () => {
    void queryClient.invalidateQueries({ queryKey: ficheKey("conversation", id).slice(0, -1) });
    void queryClient.invalidateQueries({ queryKey: list.queryKey });
  };
  return (
    <ProMessagesLayout rows={data.rows} avatarUrls={avatars} now={now} activeId={id}>
      <ProConversationPane
        chantierHref={`/pro/chantiers/${id}`}
        title={view.title}
        otherName={view.clientName}
        avatar={avatarPath ? (avatars.get(avatarPath) ?? null) : null}
        phone={view.phone}
        menu={
          <ConversationMenu
            chantierId={id}
            otherName={view.clientName}
            audience="artisan"
            block={view.block}
            onChange={blockChanged}
          />
        }
      >
        <Conversation
          chantierId={id}
          otherName={view.clientName}
          messages={view.messages}
          hasOlder={view.hasOlder}
          lock={view.lock}
          block={view.block}
          onBlockChange={blockChanged}
          ready={ready}
          tools={{
            templates: messageTemplates(view.templates),
            firstName: view.firstName,
            visitLabel: view.visitLabel,
            address: view.address,
            canProposeSlots: teamPosition === "patron" || teamPosition === "chef",
            canManageTemplates: teamPosition === "patron",
            quoteHref: `/pro/chantiers/${id}/devis` as AnyRoute,
          }}
          onChange={() => void queryClient.invalidateQueries({ queryKey: query.queryKey })}
        />
      </ProConversationPane>
    </ProMessagesLayout>
  );
}

/** Fiche d'une dépense (F-62). `?piece=echec` : la pièce n'a pas pu être rangée. */
export function ExpenseScreen({ params }: ScreenProps) {
  const id = params.id ?? "";
  const { today } = useProSpace();
  const search = useSearchParams();
  const queryClient = useQueryClient();
  const { data: view } = useQuery(ficheQuery(queryClient, "depense", id));
  if (!view) return <PageLoading />;
  if (view.kind === "absent") return <Gone kind="depense" />;
  return (
    <ExpenseDetailView
      expense={view.expense}
      documentUrl={view.documentUrl}
      priceChanges={view.priceChanges}
      originalUrl={view.originalUrl}
      today={today}
      documentFailed={search.get("piece") === "echec"}
    />
  );
}
