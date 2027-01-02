"use client";

import { Check, Clock, Minus, X } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { ArtisanFilesHeader } from "@/components/admin/artisan-files";
import { Pagination, SearchForm, listHref } from "@/components/admin/list-controls";
import { PageLoading } from "@/components/page-loading";
import { SheetChip } from "@/components/pro/sheet";
import { Card } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { ArtisanFileStatus } from "@/lib/admin/artisan-file-statuses";
import { ARTISAN_FILE_STATUSES } from "@/lib/admin/artisan-file-statuses";
import type { AnyRoute } from "@/lib/route";
import { useAdminView } from "../use-admin-view";

/**
 * Dossiers artisans (ADR 0283), affichés par le navigateur (navigation sans serveur, ADR 0419) :
 * un onglet par statut, puis l'onglet « Inscriptions en cours ».
 */

const t = fr.admin.list;
const dateFormat = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "medium",
  timeZone: "Europe/Paris",
});
const STATUS_TONES = {
  brouillon: "neutral",
  en_verification: "warning",
  valide: "success",
  refuse: "danger",
  suspendu: "danger",
  radie: "neutral",
} as const satisfies Record<ArtisanFileStatus, string>;
const DAY_MS = 86_400_000;

const countsOf = (byStatus: Partial<Record<ArtisanFileStatus, number>>) =>
  new Map(Object.entries(byStatus) as [ArtisanFileStatus, number][]);

const docChip = (state: string | null) =>
  state === "valide"
    ? { tone: "success" as const, Icon: Check }
    : state === "refuse"
      ? { tone: "danger" as const, Icon: X }
      : state === "en_attente"
        ? { tone: "warning" as const, Icon: Clock }
        : { tone: "neutral" as const, Icon: Minus };

/** Dossiers d'un statut, 50 par page (ADR 0146), les plus anciens envois d'abord. */
export function ArtisanFilesScreen() {
  const router = useRouter();
  const brouillon = useSearchParams().get("statut") === "brouillon";
  // Les brouillons sont dans l'onglet « Inscriptions en cours » (ADR 0283).
  useEffect(() => {
    if (brouillon) router.replace("/admin/artisans/inscriptions" as AnyRoute);
  }, [brouillon, router]);
  const { data: view, isPlaceholderData } = useAdminView("artisans");
  if (view === undefined || brouillon) return <PageLoading inMain />;
  const { status, rows } = view;
  const counts = countsOf(view.byStatus);
  const elsewhere = ARTISAN_FILE_STATUSES.filter((s) => s !== status && (counts.get(s) ?? 0) > 0);

  return (
    <div
      className={`flex flex-col gap-6 transition-opacity ${isPlaceholderData ? "opacity-60" : ""}`}
      aria-busy={isPlaceholderData || undefined}
    >
      <ArtisanFilesHeader
        current={status}
        byStatus={counts}
        stalled={view.stalled}
        software={view.software.accounts}
      >
        <SearchForm
          action="/admin/artisans"
          label={fr.admin.followUp.search}
          placeholder={t.searchPlaceholder}
          query={view.query}
          keep={{ statut: status === "tous" ? null : status }}
        />
      </ArtisanFilesHeader>
      <p className="-mt-2 text-sm text-muted-foreground" role="status">
        {fr.admin.followUp.results(view.total)}
        {status === "logiciel" && ` · ${t.waiting(view.software.waiting)}`}
      </p>
      {!rows.length ? (
        <div className="flex flex-col gap-2 rounded-card border border-border bg-surface p-5 shadow-card">
          <p className="text-muted-foreground">{t.empty}</p>
          {/* Onglet vide : les catégories où des dossiers attendent. */}
          {status !== "tous" && !view.query && elsewhere.length > 0 && (
            <p className="text-sm">
              {t.elsewhere}{" "}
              {elsewhere.map((s, i) => (
                <span key={s}>
                  {i > 0 && ", "}
                  <Link
                    href={`/admin/artisans?statut=${s}` as AnyRoute}
                    className="font-semibold text-primary-strong underline-offset-2 hover:underline"
                  >
                    {t.elsewhereItem(fr.admin.statuses[s], counts.get(s) ?? 0)}
                  </Link>
                </span>
              ))}
            </p>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-card border border-border bg-surface shadow-card">
          <table className="admin-table w-full min-w-[46rem] text-left text-sm">
            <thead className="border-b border-border bg-background text-[0.8125rem] text-muted-foreground">
              <tr>
                <th scope="col" className="px-5 py-3 font-semibold">
                  {t.columns.company}
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  {t.documents}
                </th>
                <th scope="col" className="px-3 py-3 font-semibold">
                  {t.columns.submitted}
                </th>
                <th scope="col" className="px-5 py-3 font-semibold">
                  {status === "tous" ? t.columns.status : t.columns.alerts}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((a) => (
                <tr key={a.id} className="align-middle hover:bg-background">
                  <td className="px-5 py-3.5">
                    <div className="flex items-center gap-3">
                      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft font-display font-bold text-primary-strong">
                        {a.name.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="flex min-w-0 flex-col">
                        <Link
                          href={`/admin/artisans/${a.id}` as AnyRoute}
                          aria-label={t.open(a.name)}
                          className="font-bold text-foreground underline-offset-2 hover:underline"
                        >
                          {a.name}
                        </Link>
                        <span className="text-[0.8125rem] text-muted-foreground">{a.detail}</span>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-3.5">
                    <ul className="flex flex-wrap gap-1">
                      {a.docs.map(({ type, state }) => {
                        const { tone, Icon } = docChip(state);
                        return (
                          <li key={type}>
                            <SheetChip tone={tone}>
                              <Icon aria-hidden="true" className="size-3" />
                              {t.docShort[type]}
                              <span className="sr-only">
                                {" "}
                                : {t.docState[(state ?? "manquant") as keyof typeof t.docState]}
                              </span>
                            </SheetChip>
                          </li>
                        );
                      })}
                    </ul>
                  </td>
                  <td className="px-3 py-3.5 whitespace-nowrap text-label">
                    {a.submittedAt ? dateFormat.format(new Date(a.submittedAt)) : "—"}
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="flex flex-wrap gap-1">
                      {status === "tous" && (
                        <SheetChip tone={STATUS_TONES[a.status]}>
                          {fr.admin.statuses[a.status]}
                        </SheetChip>
                      )}
                      {a.software && <SheetChip tone="primary">{t.software}</SheetChip>}
                      {a.apeWarning && (
                        <SheetChip tone="warning" dot>
                          {t.apeWarning}
                        </SheetChip>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination
        page={view.page}
        total={view.total}
        hrefFor={(p) =>
          listHref("/admin/artisans", {
            statut: status === "tous" ? null : status,
            q: view.query,
            page: p,
          })
        }
      />
    </div>
  );
}

/**
 * Onglet « Inscriptions en cours » (ADR 0283, ancienne page « Inscriptions bloquées », ADR 0219) :
 * étapes manquantes, attente et relances automatiques envoyées. Les plus anciennes d'abord.
 */
export function StalledSignupsScreen() {
  const s = fr.admin.stalled;
  const { data: view } = useAdminView("artisans-inscriptions");
  if (view === undefined) return <PageLoading inMain />;
  const list = view.rows;
  const now = new Date();

  return (
    <div className="flex flex-col gap-6">
      <ArtisanFilesHeader
        current="inscriptions"
        byStatus={countsOf(view.byStatus)}
        stalled={list.length}
      />
      <p className="-mt-2 max-w-3xl text-[0.9375rem] text-label">{s.intro}</p>
      <Card className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground" role="status">
          {s.count(list.length)}
        </p>
        {list.length === 0 ? (
          <p className="text-muted-foreground">{s.empty}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full text-left text-sm">
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-4">
                    {s.columns.company}
                  </th>
                  <th scope="col" className="py-2 pr-4">
                    {s.columns.state}
                  </th>
                  <th scope="col" className="py-2 pr-4">
                    {s.columns.missing}
                  </th>
                  <th scope="col" className="py-2 pr-4">
                    {s.columns.since}
                  </th>
                  <th scope="col" className="py-2">
                    {s.columns.reminders}
                  </th>
                </tr>
              </thead>
              <tbody>
                {list.map((row) => (
                  <tr key={`${row.artisan_id}-${row.etat}`} className="border-t border-border">
                    <td className="py-3 pr-4">
                      <Link
                        href={`/admin/artisans/${row.artisan_id}` as AnyRoute}
                        className="font-medium text-primary underline-offset-2 hover:underline"
                      >
                        {row.entreprise ?? row.artisan_id.slice(0, 8)}
                      </Link>
                    </td>
                    <td className="py-3 pr-4">{s.states[row.etat] ?? row.etat}</td>
                    <td className="py-3 pr-4">
                      {row.manque.length === 0
                        ? s.readyToSend
                        : row.manque.map((step) => s.steps[step] ?? step).join(", ")}
                    </td>
                    <td className="py-3 pr-4 whitespace-nowrap">
                      {s.days(
                        Math.floor((now.getTime() - new Date(row.depuis).getTime()) / DAY_MS),
                      )}
                    </td>
                    <td className="py-3 whitespace-nowrap">
                      {s.reminders(
                        row.relances,
                        row.derniere_relance
                          ? dateFormat.format(new Date(row.derniere_relance))
                          : null,
                        // Quatre rappels pour les attestations (ADR 0376), trois sinon.
                        row.etat === "attestations" ? 4 : 3,
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
