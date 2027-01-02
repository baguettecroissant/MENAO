"use client";

import { isAwaitingQuote, isJournalOpen, teamCan, type ChantierStatus } from "@menao/core";
import { useQuery } from "@tanstack/react-query";
import {
  CalendarX2,
  Camera,
  FileText,
  Mic,
  ReceiptEuro,
  Share2,
  StickyNote,
  UserPlus,
  UserRound,
} from "lucide-react";
import { useState } from "react";
import { callAgentVisit } from "@/components/pro/agent/agent";
import { useAgentAvailable } from "@/components/pro/agent/use-agent";
import { NewQuoteDrawer } from "@/components/pro/clients/new-quote-drawer";
import { FoldRow } from "@/components/pro/fold";
import { Thumb } from "@/components/pro/live/live-kit";
import { fr } from "@/i18n/fr";
import { agendaActivityQuery } from "@/lib/artisan/agenda-queries";
import type { AgendaActivity } from "@/lib/artisan/agenda-data";
import { createClient } from "@/lib/supabase/client";
import { useProSpace } from "../app/space-context";
import { QuickMenu, type QuickAction } from "./quick-menu";

const t = fr.pro.quick;

type Chantier = AgendaActivity["chantiers"][number];

/** Un chantier dans une liste du menu. */
function ChantierRow({ chantier: c, href }: { chantier: Chantier; href: string }) {
  const client = [c.client_first_name, c.client_last_name].filter(Boolean).join(" ");
  return (
    <FoldRow
      visual={
        <Thumb
          url={null}
          trade={c.trade_code}
          seed={c.chantier_id}
          className="size-11 rounded-xl"
        />
      }
      title={c.title}
      detail={[client, c.ville_nom].filter(Boolean).join(" · ")}
      href={href}
    />
  );
}

/**
 * Le menu « + » de l'espace artisan (F-454) : les mêmes actions qu'avant sur l'accueil (préparer un
 * devis, bloquer un créneau, partager sa fiche), plus la dépense, la photo et le client. Chacun voit
 * ce que sa place permet (ADR 0241).
 */
export function SpaceQuickMenu() {
  const { artisanId, teamPosition, software } = useProSpace();
  const [supabase] = useState(createClient);
  const agent = useAgentAvailable();
  const [asked, setAsked] = useState(false);
  const [quote, setQuote] = useState(false);
  const { data } = useQuery({ ...agendaActivityQuery(supabase, artisanId), enabled: asked });
  const chantiers = data?.chantiers ?? [];
  const money = teamCan(teamPosition, "money");
  const toQuote = chantiers.filter((c) => isAwaitingQuote(c.status as ChantierStatus));
  const open = chantiers.filter((c) => isJournalOpen(c.status as ChantierStatus));

  const actions: (QuickAction | false)[] = [
    money && {
      key: "devis",
      icon: FileText,
      title: t.quote,
      detail: t.quoteDetail,
      step: {
        title: t.quote,
        content: (
          <>
            <FoldRow
              icon={UserRound}
              title={t.forMyClient}
              detail={t.forMyClientHint}
              onClick={() => setQuote(true)}
            />
            {toQuote.map((c) => (
              <ChantierRow
                key={c.chantier_id}
                chantier={c}
                href={`/pro/chantiers/${c.chantier_id}/devis`}
              />
            ))}
            <FoldRow icon={FileText} title={t.allQuotes} href="/pro/devis" />
          </>
        ),
      },
    },
    money &&
      agent && {
        key: "visite",
        icon: Mic,
        title: fr.pro.agent.visit.action,
        detail: fr.pro.agent.visit.actionDetail,
        onClick: callAgentVisit,
      },
    money && {
      key: "depense",
      icon: ReceiptEuro,
      title: t.expense,
      detail: t.expenseDetail,
      href: "/pro/depenses/nouvelle",
    },
    {
      key: "photo",
      icon: Camera,
      title: t.photo,
      detail: t.photoDetail,
      step: {
        title: t.photoFor,
        content:
          open.length === 0 ? (
            <p className="px-4 pt-1 pb-3 text-muted-foreground">
              {data ? t.photoEmpty : t.loading}
            </p>
          ) : (
            open.map((c) => (
              <ChantierRow
                key={c.chantier_id}
                chantier={c}
                href={`/pro/chantiers/${c.chantier_id}#journal`}
              />
            ))
          ),
      },
    },
    {
      key: "note",
      icon: StickyNote,
      title: t.note,
      detail: t.noteDetail,
      href: "/pro/notes?ajouter=note",
    },
    teamCan(teamPosition, "agenda") && {
      key: "creneau",
      icon: CalendarX2,
      title: t.block,
      detail: t.blockDetail,
      href: "/pro/agenda?ajouter=creneau",
    },
    money && {
      key: "client",
      icon: UserPlus,
      title: t.client,
      href: "/pro/clients?ajouter=client",
    },
    teamPosition === "patron" &&
      !software && {
        key: "fiche",
        icon: Share2,
        title: t.share,
        href: "/pro/partager",
      },
  ];
  return (
    <>
      <QuickMenu
        actions={actions.filter((a): a is QuickAction => a !== false)}
        onOpen={() => setAsked(true)}
        talks={agent}
      />
      {quote && <NewQuoteDrawer start="clients" onClose={() => setQuote(false)} />}
    </>
  );
}
