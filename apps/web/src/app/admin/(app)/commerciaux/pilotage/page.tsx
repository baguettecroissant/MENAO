import { funnelRates, parisToday, pilotPeriod } from "@menao/core";
import { AlertTriangle, ArrowLeft, Hourglass, TrendingUp } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { z } from "zod";
import { Alert, Card } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { requireAdmin } from "@/lib/admin/guard";

const t = fr.commercialTeam.pilot;
const PERIODS = ["mois", "trimestre", "debut"] as const;

export const metadata: Metadata = { title: `${t.title} — ${fr.admin.title}` };

const n = z.number().int().nonnegative();
const rowsSchema = z.object({
  rows: z.array(
    z.object({
      commercial_id: z.string(),
      nom: z.string(),
      suivis: n,
      visites: n,
      inscrits: n,
      valides: n,
      abonnes: n,
      bloques: n,
    }),
  ),
});

const rate = (v: number | null) => (v === null ? "—" : `${v} %`);

/**
 * Pilotage des conseillers (F-199, lot 88, ADR 0399) : l'entonnoir de l'équipe (visites,
 * inscrits, validés, abonnés payants) puis chaque conseiller, sur la période choisie. Admins.
 */
export default async function AdminCommercialPilotPage({
  searchParams,
}: {
  searchParams: Promise<{ periode?: string }>;
}) {
  const { periode } = await searchParams;
  const kind = PERIODS.find((p) => p === periode) ?? "mois";
  const { from, to } = pilotPeriod(kind, parisToday());
  const { supabase } = await requireAdmin();
  const { data, error } = await supabase.rpc("admin_commercial_funnel", { p_from: from, p_to: to });
  const parsed = rowsSchema.safeParse(data);
  const rows = parsed.success ? parsed.data.rows : [];
  const team = rows.reduce(
    (acc, r) => ({
      visits: acc.visits + r.visites,
      signups: acc.signups + r.inscrits,
      validated: acc.validated + r.valides,
      subscribed: acc.subscribed + r.abonnes,
    }),
    { visits: 0, signups: 0, validated: 0, subscribed: 0 },
  );
  const rates = funnelRates(team);
  const max = Math.max(1, team.visits, team.signups);
  const blocked = rows.reduce((sum, r) => sum + r.bloques, 0);
  const low = rows.find(
    (r) =>
      r.visites >= 8 &&
      (funnelRates({
        visits: r.visites,
        signups: r.inscrits,
        validated: r.valides,
        subscribed: r.abonnes,
      }).visitToValidated ?? 100) < 20,
  );
  const best = [...rows].sort((a, b) => b.abonnes - a.abonnes)[0];
  const c = t.columns;
  const steps = [
    [t.steps.visites, team.visits, "bg-primary-soft"],
    [t.steps.inscrits, team.signups, "bg-[#b9c6ff]"],
    [t.steps.valides, team.validated, "bg-primary"],
    [t.steps.abonnes, team.subscribed, "bg-success"],
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <Link
        href={"/admin/commerciaux" as Route}
        className="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft aria-hidden="true" className="size-4" />
        {t.back}
      </Link>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[2rem] leading-tight font-bold tracking-tight">{t.title}</h1>
        <p className="text-label">{t.lead}</p>
      </div>
      <nav className="flex flex-wrap gap-2" aria-label={t.title}>
        {PERIODS.map((p) => (
          <Link
            key={p}
            href={`/admin/commerciaux/pilotage?periode=${p}` as Route}
            aria-current={p === kind ? "page" : undefined}
            className={`rounded-full px-3.5 py-2 text-sm font-semibold ${p === kind ? "bg-foreground text-background" : "border border-border-strong"}`}
          >
            {t.periods[p]}
          </Link>
        ))}
      </nav>
      {error || !parsed.success ? (
        <Alert tone="error">{fr.commercialProspects.errors.unavailable}</Alert>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            <Card className="flex flex-col gap-4">
              <h2 className="text-lg font-bold">{t.team}</h2>
              <div className="flex items-end gap-3" aria-hidden="true">
                {steps.map(([label, value, tone]) => (
                  <div key={label} className="flex flex-1 flex-col gap-1.5">
                    <span
                      className={`rounded-lg ${tone}`}
                      style={{ height: `${Math.max(8, Math.round((value / max) * 120))}px` }}
                    />
                    <b className="text-lg tabular-nums">{value}</b>
                    <span className="text-xs text-muted-foreground">{label}</span>
                  </div>
                ))}
              </div>
              <p className="text-sm text-label">
                {t.rates(rate(rates.visitToValidated), rate(rates.validatedToSubscribed))}
              </p>
            </Card>
            <Card className="flex flex-col gap-3">
              <h2 className="text-lg font-bold">{t.watch}</h2>
              {low && (
                <p className="flex gap-2.5 text-sm">
                  <AlertTriangle
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-warning"
                  />
                  {t.watchLow(low.nom, low.visites, low.valides)}
                </p>
              )}
              {blocked > 0 && (
                <p className="flex gap-2.5 text-sm">
                  <Hourglass aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
                  {t.watchBlocked(blocked)}
                </p>
              )}
              {best && best.abonnes > 0 && (
                <p className="flex gap-2.5 text-sm">
                  <TrendingUp aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                  {t.watchBest(best.nom, best.abonnes)}
                </p>
              )}
              {!low && blocked === 0 && !(best && best.abonnes > 0) && (
                <p className="text-sm text-muted-foreground">{t.watchNone}</p>
              )}
            </Card>
          </div>
          <Card className="overflow-x-auto">
            <table className="w-full min-w-[48rem] text-left text-sm">
              <thead className="text-xs font-bold tracking-[0.04em] text-muted-foreground uppercase">
                <tr className="border-b border-border">
                  {[c.name, c.suivis, c.visites, c.inscrits, c.valides, c.abonnes, c.rate].map(
                    (h) => (
                      <th key={h} scope="col" className="py-2 pr-3">
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {rows.map((r) => (
                  <tr key={r.commercial_id}>
                    <th scope="row" className="py-3 pr-3 font-semibold">
                      {r.nom}
                    </th>
                    <td className="py-3 pr-3 tabular-nums">{r.suivis}</td>
                    <td className="py-3 pr-3 tabular-nums">{r.visites}</td>
                    <td className="py-3 pr-3 tabular-nums">{r.inscrits}</td>
                    <td className="py-3 pr-3 tabular-nums">{r.valides}</td>
                    <td className="py-3 pr-3 tabular-nums">{r.abonnes}</td>
                    <td className="py-3 pr-3 font-semibold tabular-nums">
                      {rate(
                        funnelRates({
                          visits: r.visites,
                          signups: r.inscrits,
                          validated: r.valides,
                          subscribed: r.abonnes,
                        }).visitToValidated,
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <p className="text-xs text-muted-foreground">{t.note}</p>
        </>
      )}
    </div>
  );
}
