"use client";

import type { Route } from "next";
import Link from "next/link";
import { SummaryTile, SummaryTiles } from "@/components/admin/money";
import { PageLoading } from "@/components/page-loading";
import { Alert, Card, StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { SecretaryPilot } from "@/lib/admin/secretary";
import { formatDayMonthShort } from "@/lib/format";
import { useAdminView } from "../use-admin-view";

const t = fr.admin.secretary;
const count = (n: number) => n.toLocaleString("fr-FR");
const minutes = (seconds: number) =>
  t.minutes((seconds / 60).toLocaleString("fr-FR", { maximumFractionDigits: 0 }));
const OUTCOMES = [
  "urgent",
  "rendez_vous",
  "message",
  "demarchage",
  "manque",
  "sans_suite",
] as const;

function LineCell({ pilot }: { pilot: SecretaryPilot }) {
  return (
    <div className="flex flex-col items-start gap-1">
      <div className="flex flex-wrap gap-1">
        <StatusBadge tone={pilot.ligne_branchee ? "success" : "neutral"}>
          {pilot.ligne_branchee ? t.line.connected : t.line.notConnected}
        </StatusBadge>
        {pilot.en_pause && <StatusBadge tone="warning">{t.line.paused}</StatusBadge>}
      </div>
      {pilot.mode_renvoi && (
        <span className="text-xs text-muted-foreground">{t.line.modes[pilot.mode_renvoi]}</span>
      )}
      {pilot.ligne_branchee && (
        <span className="text-xs text-muted-foreground">
          {pilot.verifiee_le
            ? t.line.verified(formatDayMonthShort(pilot.verifiee_le))
            : t.line.notVerified}
        </span>
      )}
    </div>
  );
}

function OutcomesCell({ pilot }: { pilot: SecretaryPilot }) {
  const parts = OUTCOMES.filter((key) => pilot.issues[key] > 0);
  if (parts.length === 0) return <span className="text-muted-foreground">{t.none}</span>;
  return (
    <span className="text-xs">
      {parts.map((key) => `${count(pilot.issues[key])} ${t.outcomes[key]}`).join(" · ")}
    </span>
  );
}

/**
 * Pilotes de la secrétaire (F-278, ADR 0474), affichés par le navigateur (ADR 0419) : par artisan,
 * la ligne (branchée, mode du renvoi, vérification, pause) et des compteurs. Aucun numéro, aucun
 * nom d'appelant, aucun résumé (règle 11).
 */
export function SecretaryScreen() {
  const { data } = useAdminView("secretaire");
  if (data === undefined) return <PageLoading inMain />;
  const { pilots, totals } = data;
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-[2rem] leading-[1.05] font-medium tracking-tight sm:text-[2.5rem]">
          {t.title}
        </h1>
        <p className="text-sm text-muted-foreground">{t.intro}</p>
      </div>
      {pilots === null ? (
        <Alert tone="error">{t.unavailable}</Alert>
      ) : (
        <>
          <SummaryTiles label={t.title}>
            <SummaryTile
              label={t.summary.pilots}
              value={count(totals.pilots)}
              hint={t.summary.pilotsHint(totals.connected)}
            />
            <SummaryTile
              label={t.summary.calls}
              value={count(totals.calls30)}
              hint={t.summary.callsHint(totals.calls7)}
            />
            <SummaryTile
              label={t.summary.transfers}
              value={count(totals.transfersOk)}
              hint={t.summary.transfersHint(totals.transfersFailed)}
              tone={totals.transfersFailed > 0 ? "warning" : "default"}
            />
            <SummaryTile
              label={t.summary.sms}
              value={count(totals.smsSent)}
              hint={t.summary.smsHint(totals.smsFailed)}
              tone={totals.smsFailed > 0 ? "warning" : "default"}
            />
          </SummaryTiles>
          <Card className="flex flex-col gap-3">
            {pilots.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.empty}</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="admin-table w-full min-w-[60rem] text-left text-sm">
                  <thead className="text-muted-foreground">
                    <tr>
                      <th scope="col" className="py-2 pr-4 font-normal">
                        {t.table.company}
                      </th>
                      <th scope="col" className="py-2 pr-4 font-normal">
                        {t.table.line}
                      </th>
                      <th scope="col" className="py-2 pr-4 text-right font-normal">
                        {t.table.calls}
                      </th>
                      <th scope="col" className="py-2 pr-4 font-normal">
                        {t.table.outcomes}
                      </th>
                      <th scope="col" className="py-2 pr-4 text-right font-normal">
                        {t.table.transfers}
                      </th>
                      <th scope="col" className="py-2 pr-4 text-right font-normal">
                        {t.table.sms}
                      </th>
                      <th scope="col" className="py-2 pr-4 text-right font-normal">
                        {t.table.spam}
                      </th>
                      <th scope="col" className="py-2 text-right font-normal">
                        {t.table.minutes}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {pilots.map((p) => (
                      <tr key={p.artisan_id} className="border-t border-border align-top">
                        <td className="py-3 pr-4 font-medium">
                          <Link
                            href={`/admin/artisans/${p.artisan_id}` as Route}
                            className="hover:underline"
                          >
                            {p.entreprise ?? t.noName}
                          </Link>
                        </td>
                        <td className="py-3 pr-4">
                          <LineCell pilot={p} />
                        </td>
                        <td className="py-3 pr-4 text-right">
                          {count(p.appels_7j)} / {count(p.appels_30j)}
                        </td>
                        <td className="py-3 pr-4">
                          <OutcomesCell pilot={p} />
                        </td>
                        <td className="py-3 pr-4 text-right">
                          {t.ratio(p.transferts_aboutis, p.transferts_echec)}
                          <span className="block text-xs text-muted-foreground">
                            {t.ratioHint.transfers}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-right">
                          {t.ratio(p.sms_envoyes_mois, p.sms_echec_mois)}
                          <span className="block text-xs text-muted-foreground">
                            {t.ratioHint.sms}
                          </span>
                        </td>
                        <td className="py-3 pr-4 text-right">{count(p.demarchages_30j)}</td>
                        <td className="py-3 text-right">{minutes(p.secondes_mois)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
