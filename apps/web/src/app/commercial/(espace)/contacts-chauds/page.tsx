import { Flame, Hourglass, Megaphone, Phone } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { ClaimButton } from "@/components/commercial/team/team-buttons";
import { EmptyState } from "@/components/empty-state";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { getCommercialSpace } from "@/lib/commercial/space";
import { formatDayTimeInline } from "@/lib/format";

const t = fr.commercialTeam.hot;
const steps = fr.admin.stalled.steps as Record<string, string>;

export const metadata: Metadata = { title: `${t.title} — MENAO`, robots: { index: false } };

const ICONS = { inscription: Hourglass, pub: Megaphone, rappel: Phone } as const;
const TONES = {
  inscription: "bg-warning-soft text-warning",
  pub: "bg-primary-soft text-primary-strong",
  rappel: "bg-background text-label",
} as const;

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
  claimed_at: string;
};

function ContactRow({ row }: { row: Row }) {
  const source = (row.source in ICONS ? row.source : "inscription") as keyof typeof ICONS;
  const Icon = ICONS[source];
  const missing = (row.steps ?? []).map((s) => steps[s] ?? s).join(", ");
  return (
    <li className="flex gap-3 border-t border-border px-4 py-3.5 first:border-t-0">
      <span
        className={`flex size-[2.375rem] shrink-0 items-center justify-center rounded-xl ${TONES[source]}`}
      >
        <Icon aria-hidden="true" className="size-5" />
      </span>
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
          {source === "pub" && (
            <span className="rounded-full bg-success-soft px-2 py-0.5 text-xs font-bold text-success">
              {t.pubBonus}
            </span>
          )}
        </div>
        {row.state === "a_moi" ? (
          <Link
            href={`/commercial/contacts-chauds/${row.id}` as Route}
            className="self-start text-sm font-semibold text-primary-strong hover:underline"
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
    <section className="overflow-hidden rounded-card border border-border bg-surface shadow-card">
      <div className="flex items-baseline justify-between px-4 pt-3.5 pb-2">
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
export default async function CommercialHotContactsPage() {
  const space = await getCommercialSpace("/commercial/contacts-chauds");
  const { data, error } = space.active
    ? await space.supabase.rpc("commercial_hot_contacts")
    : { data: null, error: null };
  const rows = (data ?? []) as Row[];
  const mine = rows.filter((r) => r.state === "a_moi");
  const sector = rows.filter((r) => r.state !== "a_moi" && r.in_sector);
  const others = rows.filter((r) => r.state !== "a_moi" && !r.in_sector);

  return (
    <main className="bg-background">
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-6 sm:px-6 sm:py-10">
        <div className="flex flex-col gap-3">
          <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight sm:text-[2rem]">
            {t.title}
          </h1>
          <p className="flex items-start gap-2.5 rounded-card bg-success-soft px-4 py-3 text-[0.84375rem] leading-snug">
            <Flame aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
            {t.intro}
          </p>
        </div>
        {!space.active ? (
          <Alert tone="error">{fr.commercialSpace.suspended}</Alert>
        ) : error ? (
          <Alert tone="error">{fr.commercialProspects.errors.unavailable}</Alert>
        ) : rows.length === 0 ? (
          <EmptyState illustration="documents">{t.empty}</EmptyState>
        ) : (
          <>
            <Section title={t.mine} rows={mine} />
            <Section title={t.sector} rows={sector} />
            <Section title={t.others} rows={others} />
          </>
        )}
      </div>
    </main>
  );
}
