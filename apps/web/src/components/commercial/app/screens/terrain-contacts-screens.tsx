"use client";

import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Check, Info, Mail, MessageCircle, Phone, Send, X } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { useEffect, useState } from "react";
import type { ScreenProps } from "@/components/app/screens";
import { ClaimButton, ReleaseButton } from "@/components/commercial/team/team-buttons";
import { useEmployee } from "@/components/commercial/employee";
import { EmptyState } from "@/components/empty-state";
import { RealObject, type ObjectName } from "@/components/objects/objects";
import { PageLoading } from "@/components/page-loading";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { commercialQuery } from "@/lib/commercial/queries";
import { formatDayMonth, formatDayTimeInline } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

/**
 * Contacts chauds de l'espace commercial, affichés par le navigateur (navigation sans serveur,
 * ADR 0418) : la liste, puis la fiche d'un contact pris en main.
 */

const t = fr.commercialTeam.hot;
const stepLabels = fr.admin.stalled.steps as Record<string, string>;
/** Premières étapes du dossier, montrées faites si elles ne manquent pas. */
const FIRST_STEPS = ["entreprise", "metiers", "zone", "charte"];

/** D'où il vient : un dossier commencé, une publicité, un rappel demandé. */
const OBJECT_OF = {
  inscription: "planchette",
  pub: "megaphone",
  rappel: "combine",
} as const satisfies Record<string, ObjectName>;

type Row = {
  id: string;
  source: string;
  company: string;
  trade: string;
  city: string;
  state: string;
  free_at: string;
  in_sector: boolean;
  steps: string[];
};

function ContactRow({ row }: { row: Row }) {
  const employee = useEmployee();
  const source = (row.source in OBJECT_OF ? row.source : "inscription") as keyof typeof OBJECT_OF;
  const missing = (row.steps ?? []).map((s) => stepLabels[s] ?? s).join(", ");
  return (
    <li className="flex gap-4 border-t border-border px-4 py-4 first:border-t-0 sm:px-5">
      <RealObject name={OBJECT_OF[source]} className="size-12" />
      <div className="flex min-w-0 flex-1 flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-5">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex flex-col">
            <b className="text-[0.90625rem]">{row.company || "—"}</b>
            <span className="text-[0.78125rem] text-muted-foreground">
              {[row.trade, row.city].filter(Boolean).join(" · ")}
            </span>
            <span className="mt-0.5 text-[0.8125rem] text-label">
              {t.reason[source]}
              {missing ? ` ${t.missing(missing)}` : ""}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <span className="rounded-full bg-background px-2 py-0.5 text-xs font-bold text-label">
              {t.source[source]}
            </span>
            {source === "pub" && !employee && (
              <span className="rounded-full bg-success-soft px-2 py-0.5 text-xs font-bold text-success">
                {t.pubBonus}
              </span>
            )}
          </div>
        </div>
        {row.state === "a_moi" ? (
          <Link
            href={`/commercial/contacts-chauds/${row.id}` as AnyRoute}
            className="shrink-0 self-start text-sm font-semibold text-primary-strong hover:underline sm:self-center"
          >
            {t.open}
          </Link>
        ) : row.state === "reserve_secteur" ? (
          <span className="text-[0.78125rem] text-muted-foreground">
            {t.reserved(formatDayTimeInline(row.free_at))}
          </span>
        ) : (
          <ClaimButton id={row.id} />
        )}
      </div>
    </li>
  );
}

function Section({ title, rows }: { title: string; rows: Row[] }) {
  if (rows.length === 0) return null;
  return (
    <section className="overflow-hidden rounded-card bg-surface shadow-card">
      <div className="flex items-baseline justify-between px-4 pt-4 pb-2 sm:px-5">
        <h2 className="text-[1.0625rem]">{title}</h2>
        <span className="text-[0.8125rem] font-semibold text-muted-foreground">{rows.length}</span>
      </div>
      <ul className="border-t border-border">
        {rows.map((row) => (
          <ContactRow key={row.id} row={row} />
        ))}
      </ul>
    </section>
  );
}

/**
 * Contacts chauds (F-199, lot 88, ADR 0399) : inscriptions pas finies, artisans venus de nos
 * publicités, demandes « Être rappelé ». Ceux du secteur d'abord ; le premier qui s'en occupe les
 * garde 7 jours.
 */
export function HotContactsScreen() {
  const { data: view } = useQuery(commercialQuery("contacts"));
  if (!view) return <PageLoading />;
  const rows: Row[] = view.kind === "list" ? view.rows : [];
  const mine = rows.filter((r) => r.state === "a_moi");
  const sector = rows.filter((r) => r.state !== "a_moi" && r.in_sector);
  const others = rows.filter((r) => r.state !== "a_moi" && !r.in_sector);

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10 xl:max-w-app xl:px-10">
        <div className="flex flex-col gap-3">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{t.title}</h1>
          <p className="flex items-center gap-4 rounded-card bg-surface px-4 py-3 text-[0.9375rem] leading-snug shadow-card sm:px-5">
            <RealObject name="cafe" className="size-14" />
            <span className="flex-1">{t.intro}</span>
          </p>
        </div>
        {view.kind === "suspended" ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : view.kind === "error" ? (
          <Alert tone="error">{fr.commercialProspects.errors.unavailable}</Alert>
        ) : rows.length === 0 ? (
          <EmptyState illustration="documents">{t.empty}</EmptyState>
        ) : (
          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[repeat(auto-fit,minmax(24rem,1fr))]">
            <Section title={t.mine} rows={mine} />
            <Section title={t.sector} rows={sector} />
            <Section title={t.others} rows={others} />
          </div>
        )}
      </div>
    </main>
  );
}

const smsHref = (phone: string, body: string) => `sms:${phone}?&body=${encodeURIComponent(body)}`;
const waHref = (phone: string, body: string) =>
  `https://wa.me/${phone.replace(/^\+/, "")}?text=${encodeURIComponent(body)}`;

/** Commercial suspendu : aussi rendu par la page du serveur pour une adresse sans identifiant. */
export function HotContactSuspended() {
  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6">
      <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
    </main>
  );
}

/**
 * Contact chaud pris en main (F-199, ADR 0399) : où il en est, message prêt, rendre à l'équipe.
 * Une absence lue avant l'ouverture (contact pris juste avant) est relue avant d'être montrée.
 */
export function HotContactScreen({ params }: ScreenProps) {
  const employee = useEmployee();
  const id = params.id ?? "";
  const [openedAt] = useState(() => Date.now());
  const { data: view, dataUpdatedAt, refetch } = useQuery(commercialQuery("contact", id));
  const oldAbsence = view?.kind === "absent" && dataUpdatedAt < openedAt;
  useEffect(() => {
    if (oldAbsence) void refetch();
  }, [oldAbsence, refetch]);
  if (!view || oldAbsence) return <PageLoading />;
  if (view.kind === "suspended") return <HotContactSuspended />;
  if (view.kind === "absent") notFound();
  const { message } = view;
  const missing = new Set(view.steps);

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href={"/commercial/contacts-chauds" as AnyRoute}
          className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>
        <div className="flex flex-col gap-1">
          <h1 className="text-[2rem] leading-[1.05] sm:text-[2.5rem]">{view.company || "—"}</h1>
          <p className="text-sm text-label">
            {[view.trade, view.city, t.source[view.source]].filter(Boolean).join(" · ")}
          </p>
        </div>
        {view.source !== "rappel" && (
          <section className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[1.0625rem]">{t.where}</h2>
              <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-bold text-primary-strong">
                {t.keepUntil(formatDayMonth(view.keepUntil))}
              </span>
            </div>
            <ul className="flex flex-col gap-2">
              {[...FIRST_STEPS.filter((s) => !missing.has(s)), ...view.steps].map((step) => {
                const todo = missing.has(step);
                return (
                  <li key={step} className="flex items-center gap-2.5 text-sm">
                    <span
                      className={`flex size-5 items-center justify-center rounded-full text-white ${todo ? "bg-border-strong" : "bg-success"}`}
                    >
                      {todo ? (
                        <X aria-hidden="true" className="size-3" />
                      ) : (
                        <Check aria-hidden="true" className="size-3" />
                      )}
                    </span>
                    <span className={todo ? "text-label" : ""}>{stepLabels[step] ?? step}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-bold tracking-[0.05em] text-muted-foreground uppercase">
            {t.ready}
          </span>
          <p className="rounded-card border border-border bg-surface p-3.5 text-[0.90625rem] leading-relaxed">
            {message}
          </p>
        </div>
        {view.phone ? (
          <div className="grid grid-cols-3 gap-2">
            <a
              href={`tel:${view.phone}`}
              className="flex flex-col items-center gap-1.5 rounded-card bg-primary px-2 py-3.5 text-[0.84375rem] font-bold text-white"
            >
              <Phone aria-hidden="true" className="size-5" />
              {t.call}
            </a>
            <a
              href={smsHref(view.phone, message)}
              className="flex flex-col items-center gap-1.5 rounded-card border border-border-strong px-2 py-3.5 text-[0.84375rem] font-bold"
            >
              <Send aria-hidden="true" className="size-5" />
              {t.sms}
            </a>
            <a
              href={waHref(view.phone, message)}
              target="_blank"
              rel="noreferrer"
              className="flex flex-col items-center gap-1.5 rounded-card border border-border-strong px-2 py-3.5 text-[0.84375rem] font-bold"
            >
              <MessageCircle aria-hidden="true" className="size-5" />
              {t.whatsapp}
            </a>
          </div>
        ) : (
          <a
            href={`mailto:?subject=${encodeURIComponent("MENAO")}&body=${encodeURIComponent(message)}`}
            className="flex items-center justify-center gap-2 rounded-card border border-border-strong px-3 py-3 text-sm font-bold"
          >
            <Mail aria-hidden="true" className="size-4" />
            {t.email}
          </a>
        )}
        {view.source !== "rappel" && (
          <p className="flex items-start gap-2.5 rounded-card bg-background px-4 py-3 text-[0.8125rem] leading-snug text-label">
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {employee ? t.countedEmployee : view.source === "pub" ? t.countedPub : t.counted}
          </p>
        )}
        <ReleaseButton id={view.id} />
      </div>
    </main>
  );
}
