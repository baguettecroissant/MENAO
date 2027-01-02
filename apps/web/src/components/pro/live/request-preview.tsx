"use client";

import { responseWindow, shortTitle } from "@menao/core";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Camera, Clock, Euro, MapPin, Route as RouteIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { OpportunityActions } from "@/app/pro/(espace)/demandes/[id]/opportunity-actions";
import { useProSpace } from "@/components/pro/app/space-context";
import type { InboxItem } from "@/components/pro/inbox-list";
import { TradeTools } from "@/components/objects/trade-tools";
import { SheetChip } from "@/components/pro/sheet";
import { fr } from "@/i18n/fr";
import { ficheQuery } from "@/lib/artisan/fiche-queries";
import { formatDayShort, formatTimeAgo } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { ResponseRing } from "./live-kit";

const t = fr.proLive.requests;
const tr = fr.pro.onboarding.requests;
const panel =
  "flex flex-col overflow-hidden rounded-[1.5rem] border border-border bg-surface shadow-card";

/**
 * Aperçu d'une demande à côté de la liste (page Demandes en grand écran, lot 102, F-246,
 * ADR 0444) : bandeau photo (sinon les outils du métier), anneau du délai, quatre repères, le mot du
 * particulier, puis les boutons de la fiche (proposer des créneaux, fixer un rendez-vous, refuser).
 * Même lecture que la fiche (`ficheQuery("demande")`, ADR 0415) : ouvrir la fiche ensuite est
 * instantané.
 */
export function RequestPreview({ id, row, now }: { id: string; row?: InboxItem; now: Date }) {
  const { today } = useProSpace();
  const queryClient = useQueryClient();
  const { data: view, isError } = useQuery(ficheQuery(queryClient, "demande", id));
  const fullHref = `/pro/demandes/${id}` as AnyRoute;

  if (!view) {
    return isError ? (
      <Message text={t.gone} />
    ) : (
      <div role="status" aria-label={t.loading} className={`${panel} motion-safe:animate-pulse`}>
        <div className="h-52 bg-background" />
        <div className="flex flex-col gap-3 p-5">
          <div className="h-6 w-2/3 rounded-md bg-background" />
          <div className="h-4 w-1/2 rounded-md bg-background" />
          <div className="grid grid-cols-2 gap-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-14 rounded-2xl bg-background" />
            ))}
          </div>
        </div>
      </div>
    );
  }
  if (view.kind === "absent") return <Message text={t.gone} />;
  if (view.kind === "chantier") {
    return (
      <Message
        text={t.accepted}
        action={
          <Link
            href={`/pro/chantiers/${view.chantierId}` as AnyRoute}
            className="inline-flex items-center gap-1 text-sm font-semibold text-primary-strong hover:underline"
          >
            {t.openChantier}
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </Link>
        }
      />
    );
  }

  const r = view.r;
  const title = (r.summary && shortTitle(r.summary)) || r.trade || tr.title;
  const cover = view.photoUrls[0] ?? null;
  const waiting = r.status === "envoyee";
  const { hours } = responseWindow(r.created_at, r.expires_at, now);
  const who = [r.client.first_name, formatTimeAgo(r.created_at, now)].filter(Boolean).join(", ");
  const km = row?.distance_km;
  const budget = r.budget ?? row?.budget ?? null;
  const when =
    r.date_mode === "date" && r.date_souhaitee
      ? t.whenDate(formatDayShort(`${r.date_souhaitee}T12:00:00Z`))
      : r.date_mode === "des_que_possible"
        ? t.whenAsap
        : t.whenUnknown;
  const place = [r.code_postal, r.ville_nom].filter(Boolean).join(" ");

  return (
    <article aria-labelledby={`apercu-${id}`} className={panel}>
      <div className="relative h-52 shrink-0">
        {cover ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire, sans optimisation payante (règle 13) */}
            <img src={cover} alt="" className="absolute inset-0 size-full object-cover" />
            <span
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-b from-transparent from-40% to-[rgb(10_14_26/0.6)]"
            />
          </>
        ) : (
          <TradeTools trade={row?.trade_code} seed={id} show="row" className="h-full" />
        )}
        <span className="absolute top-3.5 left-3.5 flex flex-wrap gap-1.5">
          {r.trade && <OnImage>{r.trade}</OnImage>}
          {r.urgence && <OnImage danger>{tr.urgent}</OnImage>}
        </span>
        {view.photoUrls.length > 0 && (
          <span className="absolute right-3.5 bottom-3 inline-flex items-center gap-1.5 rounded-pill bg-[rgb(17_23_40/0.6)] px-2.5 py-1 text-[0.8125rem] font-semibold text-white">
            <Camera aria-hidden="true" className="size-3.5" />
            {t.photos(view.photoUrls.length)}
          </span>
        )}
      </div>

      <div className="flex flex-col gap-4 p-5">
        <div className="flex items-center gap-3.5">
          {waiting && (
            <ResponseRing createdAt={r.created_at} expiresAt={r.expires_at} now={now} size={58} />
          )}
          <div className="flex min-w-0 flex-col gap-1">
            <h2 id={`apercu-${id}`} className="text-[1.375rem] leading-tight sm:text-2xl">
              {title}
            </h2>
            {waiting ? (
              <span
                className={`text-sm font-semibold ${hours < 24 ? "text-danger" : "text-label"}`}
              >
                {[fr.proLive.hoursLeftLabel(hours), who].filter(Boolean).join(" · ")}
              </span>
            ) : (
              <span className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <SheetChip tone={r.status === "acceptee" ? "success" : "neutral"} dot>
                  {tr.status[r.status]}
                </SheetChip>
                {who}
              </span>
            )}
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-2">
          <Info icon={<Euro className="size-4" />} label={t.budget}>
            {budget ? fr.search.budgets[budget] : t.unknown}
          </Info>
          <Info icon={<RouteIcon className="size-4" />} label={t.distanceLabel}>
            {km !== null && km !== undefined ? t.distance(km) : t.unknown}
          </Info>
          <Info icon={<Clock className="size-4" />} label={t.when}>
            {when}
          </Info>
          <Info icon={<MapPin className="size-4" />} label={t.place}>
            {place || t.unknown}
          </Info>
        </dl>

        {r.description && (
          <figure className="flex flex-col gap-1">
            <figcaption className="text-[0.8125rem] font-semibold text-muted-foreground">
              {t.clientWords}
            </figcaption>
            <blockquote className="line-clamp-5 text-[0.9375rem] leading-relaxed text-label">
              « {r.description} »
            </blockquote>
          </figure>
        )}

        {r.autres_metiers.length > 0 && (
          <p className="rounded-input bg-primary-softer px-4 py-3 text-sm text-primary-strong">
            {fr.pro.onboarding.requests.otherTrades(r.autres_metiers.join(", "))}
          </p>
        )}

        {view.open && (
          <div className="flex flex-col gap-2 border-t border-border pt-4">
            <OpportunityActions
              requestId={r.id}
              clientFirstName={r.client.first_name}
              minDate={today}
              canRefuse={r.status === "envoyee"}
              partnersAfterRefusal={view.partners.some((p) => p.sameProject)}
              agenda={view.agenda}
              proposedSlots={view.proposedSlots}
              layout="stack"
            />
          </div>
        )}

        <Link
          href={fullHref}
          className="inline-flex items-center gap-1 self-start rounded-md text-sm font-semibold text-primary-strong hover:underline focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
        >
          {t.openFull}
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </Link>
      </div>
    </article>
  );
}

function OnImage({ children, danger = false }: { children: ReactNode; danger?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-chip bg-white/95 px-2.5 py-1 text-xs font-bold whitespace-nowrap ${
        danger ? "text-danger" : "text-primary-strong"
      }`}
    >
      {danger && <span aria-hidden="true" className="size-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

function Info({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-2.5 rounded-2xl bg-background p-3">
      <dt className="contents">
        <span aria-hidden="true" className="row-span-2 text-label">
          {icon}
        </span>
        <span className="col-start-2 text-xs text-muted-foreground">{label}</span>
      </dt>
      <dd className="col-start-2 truncate text-sm font-bold">{children}</dd>
    </div>
  );
}

function Message({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className={`${panel} items-start gap-3 p-6`}>
      <p className="text-sm text-label">{text}</p>
      {action}
    </div>
  );
}
