"use client";

import { SPOT_CHECK_RATE, daysUntil, expiryStatus } from "@menao/core";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ComplianceHeader, ComplianceRowsTable } from "@/components/admin/compliance";
import { Pagination } from "@/components/admin/list-controls";
import { PageLoading } from "@/components/page-loading";
import { Alert, Button, Card, StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { drawSpotChecks } from "@/lib/admin/actions";
import type { AdminViews } from "@/lib/admin/views";
import { SpotCheckForm } from "@/app/admin/(app)/conformite/controles/spot-check-form";
import type { AnyRoute } from "@/lib/route";
import { useAdminView } from "../use-admin-view";

/**
 * Rubrique « Conformité » (ADR 0283), affichée par le navigateur (navigation sans serveur,
 * ADR 0419) : renouvellements, échéances et contrôles aléatoires du mois (ADR 0121).
 */

const t = fr.admin.watch;
const docT = fr.pro.onboarding.documents;
const sc = fr.admin.spotChecks;
const monthFormat = new Intl.DateTimeFormat("fr-FR", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const dateTime = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Paris",
});

/** Onglet « Renouvellements » : documents déposés par des artisans validés ou suspendus. */
export function ComplianceRenewalsScreen() {
  const { data: view } = useAdminView("conformite");
  if (view === undefined) return <PageLoading inMain />;
  return (
    <div className="flex flex-col gap-6">
      <ComplianceHeader current="renewals" counts={view.counts} />
      <Card>
        <section aria-label={t.renewals} className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">{t.renewals}</h2>
          <ComplianceRowsTable rows={view.rows} empty={t.noRenewals} />
        </section>
      </Card>
    </div>
  );
}

/** Onglet « Échéances » : sous 30 jours ou déjà expirés, les plus proches d'abord. */
export function ComplianceExpiringScreen() {
  const { data: view } = useAdminView("conformite-echeances");
  if (view === undefined) return <PageLoading inMain />;
  return (
    <div className="flex flex-col gap-6">
      <ComplianceHeader current="expiring" counts={view.counts} />
      <Card>
        <section aria-label={t.expiring} className="flex flex-col gap-3">
          <h2 className="text-lg font-medium">{t.expiring}</h2>
          <ComplianceRowsTable
            rows={view.rows}
            empty={t.noExpiring}
            status={(row) => {
              if (!row.dateFin) return null;
              const s = expiryStatus(row.dateFin);
              const days = daysUntil(row.dateFin);
              if (s === "ok") return null;
              return (
                <span className={s === "bientot" ? "text-warning" : "font-medium text-danger"}>
                  {s === "expire" ? docT.expiry.expire : docT.expiry[s](days)}
                </span>
              );
            }}
          />
        </section>
      </Card>
    </div>
  );
}

type SpotCheck = AdminViews["conformite-controles"]["rows"][number];

/**
 * Onglet « Contrôles du mois » (ADR 0121) : chaque mois, 5 % des artisans validés sont tirés au
 * sort et leur dossier est revérifié ; résultat noté ici. `tirage` (retour du tirage) n'est qu'un
 * message.
 */
export function SpotChecksScreen() {
  const tirage = useSearchParams().get("tirage") ?? undefined;
  const { data: view, isPlaceholderData } = useAdminView("conformite-controles");
  if (view === undefined) return <PageLoading inMain />;
  const { rows, older, period } = view;
  const done = rows.filter((r) => r.result !== null).length;
  const drawnCount = tirage === undefined || tirage === "erreur" ? null : Number(tirage);

  return (
    <div className="flex flex-col gap-6">
      <ComplianceHeader
        current="spotChecks"
        counts={view.counts}
        lead={sc.intro(SPOT_CHECK_RATE * 100)}
      />

      <Card>
        <section aria-labelledby="mois" className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 id="mois" className="text-lg font-medium">
                {sc.month(monthFormat.format(new Date(`${period}T00:00:00Z`)))}
              </h2>
              <p className="text-sm text-muted-foreground">
                {sc.target(done, rows.length, view.target)}
              </p>
            </div>
            <form action={drawSpotChecks}>
              <Button type="submit" variant="secondary" className="sm:w-auto sm:px-4">
                {sc.draw}
              </Button>
            </form>
          </div>
          {tirage === "erreur" && <Alert tone="error">{fr.errors.generic}</Alert>}
          {drawnCount !== null && !Number.isNaN(drawnCount) && (
            <Alert tone="success">{sc.drawn(drawnCount)}</Alert>
          )}
          <ul className="flex flex-col gap-1 text-sm text-muted-foreground">
            {sc.checklist.map((item) => (
              <li key={item}>· {item}</li>
            ))}
          </ul>
          {rows.length === 0 ? (
            <p className="text-muted-foreground">{sc.empty}</p>
          ) : (
            <ul className="flex flex-col gap-4">
              {rows.map((r) => (
                <li
                  key={r.id}
                  id={`controle-${r.id}`}
                  aria-label={r.name}
                  className="flex flex-col gap-3 rounded-input border border-border p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    {r.artisanId ? (
                      <Link
                        href={`/admin/artisans/${r.artisanId}?onglet=verification` as AnyRoute}
                        aria-label={sc.open(r.name)}
                        className="font-medium text-primary underline-offset-2 hover:underline"
                      >
                        {r.name}
                      </Link>
                    ) : (
                      <span className="font-medium">{r.name}</span>
                    )}
                    <ResultBadge result={r.result} />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {sc.drawnOn(dateTime.format(new Date(r.drawn_at)))}
                  </p>
                  {r.result === null ? <SpotCheckForm spotCheckId={r.id} /> : <Outcome row={r} />}
                </li>
              ))}
            </ul>
          )}
        </section>
      </Card>

      <Card>
        <section
          aria-labelledby="precedents"
          aria-busy={isPlaceholderData || undefined}
          className={`flex flex-col gap-3 transition-opacity ${isPlaceholderData ? "opacity-60" : ""}`}
        >
          <h2 id="precedents" className="text-lg font-medium">
            {sc.previous}
          </h2>
          {older.length === 0 ? (
            <p className="text-muted-foreground">{sc.noPrevious}</p>
          ) : (
            <ul className="flex flex-col gap-3 text-sm">
              {older.map((r) => (
                <li key={r.id} className="flex flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-muted-foreground">
                      {monthFormat.format(new Date(`${r.period}T00:00:00Z`))}
                    </span>
                    {r.artisanId ? (
                      <Link
                        href={`/admin/artisans/${r.artisanId}?onglet=verification` as AnyRoute}
                        className="font-medium text-primary underline-offset-2 hover:underline"
                      >
                        {r.name}
                      </Link>
                    ) : (
                      <span className="font-medium">{r.name}</span>
                    )}
                    <ResultBadge result={r.result} />
                  </span>
                  {r.result !== null && <Outcome row={r} />}
                </li>
              ))}
            </ul>
          )}
          <Pagination
            page={view.page}
            total={view.olderTotal}
            hrefFor={(p) =>
              `/admin/conformite/controles${p > 1 ? `?page=${p}` : ""}#precedents` as AnyRoute
            }
          />
        </section>
      </Card>
    </div>
  );
}

function ResultBadge({ result }: { result: string | null }) {
  if (result === null) return <StatusBadge tone="warning">{sc.pending}</StatusBadge>;
  return (
    <StatusBadge tone={result === "conforme" ? "success" : "danger"}>
      {sc.results[result] ?? result}
    </StatusBadge>
  );
}

function Outcome({ row }: { row: SpotCheck }) {
  return (
    <div className="flex flex-col gap-1 text-sm">
      {row.checked_at && (
        <p className="text-xs text-muted-foreground">
          {sc.checkedBy(dateTime.format(new Date(row.checked_at)), row.checker)}
          {row.insurer_called ? ` · ${sc.insurerCalled}` : ""}
        </p>
      )}
      {row.note && <p>{row.note}</p>}
    </div>
  );
}
