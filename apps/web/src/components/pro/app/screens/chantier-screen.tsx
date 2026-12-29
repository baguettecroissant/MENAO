"use client";

import { canAmend, teamMemberName } from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { PageLoading } from "@/components/page-loading";
import { amendmentsSummary, ChantierAmendments } from "@/components/pro/chantier-amendments";
import { ChantierAppointmentView } from "@/components/pro/chantier-appointment";
import { ArtisanFollowUpView } from "@/components/pro/chantier-follow-up";
import { ChantierTeamForm } from "@/components/pro/chantier-team";
import { ficheQuery } from "@/lib/artisan/fiche-queries";
import { fetchInvoiceEReporting, invoiceEReportingKey } from "@/lib/artisan/money-data";
import { createClient } from "@/lib/supabase/client";
import { quoteEditorQuery } from "@/lib/artisan/quote-editor-queries";
import { useLiveRefresh, type LiveTable } from "@/lib/query/use-live-refresh";
import { useProSpace } from "../space-context";
import { Gone } from "../gone";
import type { ScreenProps } from "./registry";

/** Étape du chantier, visite ou message : la fiche se relit. */
const LIVE: readonly LiveTable[] = [
  { table: "chantier_events" },
  { table: "appointments" },
  { table: "messages" },
];

/**
 * Fiche d'un chantier (F-18, F-22, ADR 0410), affichée par le navigateur (navigation sans
 * serveur, ADR 0415) : vue du rendez-vous jusqu'à l'acompte, puis vue du chantier.
 */
export function ChantierScreen({ params }: ScreenProps) {
  const id = params.id ?? "";
  const { artisanId, today } = useProSpace();
  const search = useSearchParams();
  const [now] = useState(() => new Date());
  const queryClient = useQueryClient();
  const query = ficheQuery(queryClient, "chantier", id);
  const { data: view } = useQuery(query);
  // Mention de déclaration sous les factures du dossier (lot 121) : le patron et les chefs.
  const [supabase] = useState(createClient);
  const money = !!view && view.kind !== "absent" && view.rights.money;
  const { data: ereporting } = useQuery({
    queryKey: invoiceEReportingKey(artisanId),
    queryFn: () => fetchInvoiceEReporting(supabase),
    enabled: money,
  });
  useLiveRefresh(`chantier-${id}`, artisanId, LIVE, query.queryKey);
  // Devis attendu (ADR 0411) : l'éditeur est lu d'avance, il s'ouvrira sans attendre.
  const awaitingQuote =
    view?.kind === "rdv" &&
    view.rights.money &&
    (view.c.chantier.status === "rdv_planifie" || view.c.chantier.status === "devis_en_revision");
  useEffect(() => {
    if (awaitingQuote) void queryClient.prefetchQuery(quoteEditorQuery(id));
  }, [awaitingQuote, id, queryClient]);

  if (!view) return <PageLoading />;
  if (view.kind === "absent") return <Gone kind="chantier" />;
  // Avenants (lot 112 F1, ADR 0488), rangés avec les devis et factures.
  const status = view.c.chantier.status;
  const amendments =
    view.rights.decisions && (canAmend(status) || view.amendments.length > 0)
      ? {
          summary: amendmentsSummary(view.amendments),
          block: (
            <ChantierAmendments chantierId={id} status={status} amendments={view.amendments} />
          ),
        }
      : null;
  const team = view.team && {
    names: view.team
      .filter((m) => m.assigned)
      .map((m) => teamMemberName({ ...m, email: null }))
      .join(", "),
    form: <ChantierTeamForm chantierId={id} members={view.team} />,
  };

  if (view.kind === "suivi") {
    return (
      <ArtisanFollowUpView
        c={view.c}
        data={view.data}
        line={
          // Liens des e-mails et retour d'un avenant signé sur place.
          search.get("onglet") === "dossier" || search.get("avenant") === "signe"
            ? "dossier"
            : search.get("onglet") === "argent"
              ? "argent"
              : null
        }
        startConfirmed={search.get("demarrage") === "confirme"}
        today={today}
        now={now}
        rights={view.rights}
        tradeCode={view.tradeCode}
        amendments={amendments}
        team={team}
        onsitePaymentUntil={view.onsitePaymentUntil}
        ereporting={view.rights.money ? (ereporting ?? null) : null}
      />
    );
  }
  return (
    <ChantierAppointmentView
      c={view.c}
      photoUrls={view.photoUrls}
      trades={view.trades}
      hasDraft={view.hasDraft}
      draftCard={view.draftCard}
      sentQuote={view.sentQuote}
      remindedAt={view.remindedAt}
      now={now}
      deposit={view.deposit}
      invoice={view.invoice}
      minDate={view.minDate}
      agenda={view.agenda}
      visitPhotoUrls={view.visitPhotoUrls}
      visitUpcoming={view.visitUpcoming}
      onsitePaymentUntil={view.onsitePaymentUntil}
      rights={view.rights}
      tradeCode={view.tradeCode}
      amendments={amendments}
      amendmentSigned={search.get("avenant") === "signe"}
      team={team}
    />
  );
}
