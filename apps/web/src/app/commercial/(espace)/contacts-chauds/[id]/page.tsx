import { HOT_KEEP_DAYS, callbackMessage, relanceMessage } from "@menao/core";
import { ArrowLeft, Check, Info, Mail, MessageCircle, Phone, Send, X } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReleaseButton } from "@/components/commercial/team/team-buttons";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { getCommercialSpace } from "@/lib/commercial/space";
import { formatDayMonth } from "@/lib/format";

const t = fr.commercialTeam.hot;
const stepLabels = fr.admin.stalled.steps as Record<string, string>;
/** Premières étapes du dossier, montrées faites si elles ne manquent pas. */
const FIRST_STEPS = ["entreprise", "metiers", "zone", "charte"];

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

const smsHref = (phone: string, body: string) => `sms:${phone}?&body=${encodeURIComponent(body)}`;
const waHref = (phone: string, body: string) =>
  `https://wa.me/${phone.replace(/^\+/, "")}?text=${encodeURIComponent(body)}`;

/** Contact chaud pris en main (F-199, ADR 0399) : où il en est, message prêt, rendre à l'équipe. */
export default async function CommercialHotContactPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const space = await getCommercialSpace(`/commercial/contacts-chauds/${id}`);
  if (!space.active) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-6">
        <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
      </main>
    );
  }
  const { data } = await space.supabase.rpc("commercial_hot_contacts");
  const row = (data ?? []).find((r) => r.id === id && r.state === "a_moi");
  if (!row) notFound();
  const advisor = space.account.firstName ?? "";
  const message =
    row.source === "rappel"
      ? callbackMessage({ firstName: row.first_name, advisor })
      : relanceMessage({ steps: row.steps ?? [], artisanFirstName: row.first_name, advisor });
  const keepUntil = new Date(new Date(row.claimed_at).getTime() + HOT_KEEP_DAYS * 86_400_000);
  const missing = new Set(row.steps ?? []);

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <Link
          href={"/commercial/contacts-chauds" as Route}
          className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          {t.back}
        </Link>
        <div className="flex flex-col gap-1">
          <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight">
            {row.company || "—"}
          </h1>
          <p className="text-sm text-label">
            {[row.trade, row.city, t.source[row.source]].filter(Boolean).join(" · ")}
          </p>
        </div>
        {row.source !== "rappel" && (
          <section className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[1.0625rem]">{t.where}</h2>
              <span className="rounded-full bg-primary-soft px-2.5 py-0.5 text-xs font-bold text-primary-strong">
                {t.keepUntil(formatDayMonth(keepUntil.toISOString()))}
              </span>
            </div>
            <ul className="flex flex-col gap-2">
              {[...FIRST_STEPS.filter((s) => !missing.has(s)), ...(row.steps ?? [])].map((step) => {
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
        {row.phone ? (
          <div className="grid grid-cols-3 gap-2">
            <a
              href={`tel:${row.phone}`}
              className="flex flex-col items-center gap-1.5 rounded-card bg-primary px-2 py-3.5 text-[0.84375rem] font-bold text-white"
            >
              <Phone aria-hidden="true" className="size-5" />
              {t.call}
            </a>
            <a
              href={smsHref(row.phone, message)}
              className="flex flex-col items-center gap-1.5 rounded-card border border-border-strong px-2 py-3.5 text-[0.84375rem] font-bold"
            >
              <Send aria-hidden="true" className="size-5" />
              {t.sms}
            </a>
            <a
              href={waHref(row.phone, message)}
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
        {row.source !== "rappel" && (
          <p className="flex items-start gap-2.5 rounded-card bg-background px-4 py-3 text-[0.8125rem] leading-snug text-label">
            <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {row.source === "pub" ? t.countedPub : t.counted}
          </p>
        )}
        <ReleaseButton id={row.id} />
      </div>
    </main>
  );
}
