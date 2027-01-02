import Link from "next/link";
import { Alert, Card, StatusBadge, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { JobSizeView } from "@/lib/admin/job-size";
import { formatJobEuros } from "@/lib/artisan/job-range";
import type { AnyRoute } from "@/lib/route";

const t = fr.admin.tower.size;
const classes = fr.pro.onboarding.requests.size.classes;

/** Bonne taille jugée satisfaisante à partir de cette part (en %). */
const GOOD_RATE = 85;
/** Refus de taille signalés en rouge à partir de ce nombre. */
const MANY_REFUSALS = 3;

/**
 * Taille des demandes (F-334, ADR 0517) : l'estimation comparée aux devis réels, les erreurs
 * graves, les refus « trop petit » et « trop gros », les demandes sans artisan à leur taille ;
 * détail par type de travaux et liste à traiter.
 */
export function JobSizeTab({ view }: { view: JobSizeView | null }) {
  if (!view) return <Alert tone="error">{t.unavailable}</Alert>;
  const kpis = [
    {
      key: "in-range",
      value: view.inRangePercent === null ? t.none : t.rate(view.inRangePercent),
      label: t.inRange,
      tone: view.inRangePercent !== null && view.inRangePercent >= GOOD_RATE ? "text-success" : "",
    },
    {
      key: "grave",
      value: String(view.grave),
      label: t.grave(view.grave),
      tone: view.grave > 0 ? "text-danger" : "",
    },
    {
      key: "refused",
      value: t.refused(view.refusedSmall, view.refusedBig),
      label: t.refusedHint(view.days),
      tone: view.refusedSmall + view.refusedBig > 0 ? "text-warning" : "",
    },
    {
      key: "no-match",
      value: String(view.noMatch.length),
      label: t.noMatch,
      tone: view.noMatch.length > 0 ? "text-danger" : "",
    },
  ];
  return (
    <div className="flex flex-col gap-6">
      <h2 className="text-2xl font-medium tracking-tight sm:text-[1.75rem]">{t.title}</h2>
      <dl
        aria-label={t.kpisLabel}
        className="grid gap-px overflow-hidden rounded-card border border-border bg-border shadow-card sm:grid-cols-2 xl:grid-cols-4"
      >
        {kpis.map((kpi) => (
          <div
            key={kpi.key}
            className="flex flex-col-reverse gap-1.5 bg-surface px-5 py-4 sm:px-6 sm:py-5"
          >
            <dt className="text-[0.8125rem] text-muted-foreground">{kpi.label}</dt>
            <dd
              className={`font-display text-[1.75rem] leading-none font-bold tracking-tight tabular-nums sm:text-[2rem] ${kpi.tone}`}
            >
              {kpi.value}
            </dd>
          </div>
        ))}
      </dl>

      <Card className="flex flex-col gap-4">
        {view.rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.empty}</p>
        ) : (
          <div className="overflow-x-auto [scrollbar-width:thin]">
            <table className="w-full min-w-[48rem] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs tracking-wide text-muted-foreground uppercase">
                  {(
                    [
                      t.columns.trade,
                      t.columns.workType,
                      t.columns.size,
                      t.columns.scale,
                      t.columns.inRange,
                      t.columns.refused,
                    ] as const
                  ).map((label) => (
                    <th key={label} scope="col" className="px-3 py-2.5 font-semibold first:pl-0">
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {view.rows.map((row) => (
                  <tr key={row.key}>
                    <td className="py-2.5 pr-3">{row.trade}</td>
                    <th scope="row" className="px-3 py-2.5 font-semibold">
                      {row.workType}
                    </th>
                    <td className="px-3 py-2.5">
                      {row.sizeClass ? (classes[row.sizeClass] ?? row.sizeClass) : t.none}
                    </td>
                    <td className="px-3 py-2.5 tabular-nums">
                      {row.scale
                        ? t.scale(
                            formatJobEuros(row.scale.lowCents),
                            formatJobEuros(row.scale.highCents),
                          )
                        : t.none}
                    </td>
                    <td
                      className={`px-3 py-2.5 font-bold tabular-nums ${
                        row.inRangePercent === null
                          ? ""
                          : row.inRangePercent >= GOOD_RATE
                            ? "text-success"
                            : "text-warning"
                      }`}
                    >
                      {row.inRangePercent === null ? t.none : t.rate(row.inRangePercent)}
                    </td>
                    <td
                      className={`px-3 py-2.5 font-bold tabular-nums ${row.refused >= MANY_REFUSALS ? "text-danger" : ""}`}
                    >
                      {row.refused}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-3.5">
        <span className="shrink-0">
          <StatusBadge tone={view.noMatch.length > 0 ? "danger" : "success"}>{t.todo}</StatusBadge>
        </span>
        {view.noMatch.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.todoNone}</p>
        ) : (
          <p className="text-sm">
            <b>{t.todoCount(view.noMatch.length)}</b> {t.todoText(view.noMatch.length)}
            {view.noMatch.map((m, i) => (
              <span key={m.projectId}>
                {i > 0 && ", "}
                <Link
                  href={`/admin/demandes/${m.projectId}` as AnyRoute}
                  prefetch={false}
                  className={`font-semibold text-primary-strong hover:underline ${focusRing} rounded-sm`}
                >
                  {t.todoItem(
                    m.commune ?? t.unknownPlace,
                    m.sizeClass
                      ? (classes[m.sizeClass] ?? m.sizeClass).toLowerCase()
                      : t.unknownSize,
                  )}
                </Link>
              </span>
            ))}
            .
          </p>
        )}
      </Card>
    </div>
  );
}
