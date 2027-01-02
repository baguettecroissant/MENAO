import { isOwnExchange } from "@menao/core";
import { ArrowLeft } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { TicketReplyForm } from "@/components/dispute/ticket-reply-form";
import { TicketThread } from "@/components/dispute/ticket-thread";
import { Alert, ButtonLink, StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDateNumeric } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { createClient } from "@/lib/supabase/server";

const t = fr.exchanges;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const tone = { ouvert: "primary", en_cours: "success", resolu: "neutral" } as const;

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

/**
 * Un échange avec l'équipe MENAO (ADR 0041) : message d'origine, fil des réponses, et réponse du
 * déclarant tant que l'échange n'est pas clos. Un litige garde sa page (/signalements). Le texte
 * d'un dossier ouvert par MENAO, écrit pour l'équipe, ne s'affiche pas (F-428, ADR 0596).
 */
export default async function ExchangePage({ params }: PageProps<"/echanges/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth || auth.claims.is_anonymous) redirect(`/connexion?next=/echanges/${id}` as AnyRoute);
  const [{ data: ticket }, { data: rows }] = await Promise.all([
    supabase
      .from("tickets")
      .select("id, type, status, subject, message, project_id, created_at")
      .eq("id", id)
      .eq("user_id", auth.claims.sub)
      .maybeSingle(),
    supabase
      .from("ticket_messages")
      .select("id, from_staff, body, created_at")
      .eq("ticket_id", id)
      .order("created_at"),
  ]);
  if (!ticket) notFound();
  if (ticket.type === "litige") redirect(`/signalements/${id}` as AnyRoute);
  const type = ticket.type;
  const entries = (rows ?? []).map((r) => ({
    id: r.id,
    fromStaff: r.from_staff,
    body: r.body,
    photoUrl: null,
    createdAt: r.created_at,
  }));

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
      <Link
        href="/echanges"
        className="inline-flex items-center gap-1.5 self-start rounded-sm text-sm font-semibold text-muted-foreground hover:text-foreground focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {t.back}
      </Link>
      {/* Refonte « Nette » (ADR 0258) : pastilles du type et de l'état, grand titre. */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-chip bg-background px-2 py-0.5 text-xs font-semibold text-label">
            {t.types[type]}
          </span>
          <StatusBadge tone={tone[ticket.status]}>{t.statuses[ticket.status]}</StatusBadge>
        </div>
        <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
          {ticket.subject ?? t.types[type]}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t.sentOn(formatDateNumeric(ticket.created_at))}
        </p>
      </div>
      {type === "demande_sans_reponse" && ticket.project_id && ticket.status !== "resolu" && (
        <section className="flex flex-col items-start gap-4 rounded-card border border-border bg-surface p-5 shadow-card sm:p-6">
          <p className="text-[0.9375rem] leading-relaxed text-label">{t.noAnswer.text}</p>
          <ButtonLink href={`/recherche/${ticket.project_id}/artisans` as AnyRoute} size="md">
            {t.noAnswer.action}
          </ButtonLink>
        </section>
      )}
      {ticket.message && isOwnExchange(type) && (
        <section
          aria-labelledby="echange-message"
          className="flex flex-col gap-2 rounded-card border border-border bg-surface p-5 shadow-card sm:p-6"
        >
          <h2 id="echange-message" className="text-[1.0625rem]">
            {t.yourMessage}
          </h2>
          <p className="text-[0.9375rem] leading-relaxed whitespace-pre-line text-label">
            {ticket.message}
          </p>
        </section>
      )}
      <section
        aria-labelledby="echange-fil"
        className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5 shadow-card sm:p-6"
      >
        <h2 id="echange-fil" className="text-[1.0625rem]">
          {t.thread}
        </h2>
        <TicketThread
          entries={entries}
          labels={{ staff: t.support, reporter: t.you }}
          emptyText={t.noMessages}
        />
        {ticket.status === "resolu" ? (
          <Alert tone="info">{t.closed}</Alert>
        ) : (
          <TicketReplyForm ticketId={id} label={t.messageLabel} submit={t.messageSubmit} />
        )}
      </section>
    </main>
  );
}
