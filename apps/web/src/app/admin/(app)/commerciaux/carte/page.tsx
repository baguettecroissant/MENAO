import { coverageLevel, type ZoneCoverage } from "@menao/core";
import { ArrowLeft } from "lucide-react";
import type { Metadata, Route } from "next";
import Link from "next/link";
import { AssignZoneForm } from "@/components/admin/assign-zone-form";
import { Alert, Card } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { requireAdmin } from "@/lib/admin/guard";

const t = fr.commercialTeam.map;

export const metadata: Metadata = { title: `${t.title} — ${fr.admin.title}` };

const COLORS: Record<ZoneCoverage, string> = {
  bonne: "var(--color-success)",
  moyenne: "#f5b301",
  faible: "#e5484d",
};
const W = 640;
const H = 480;

/**
 * Carte des zones du 06 (F-199, lot 88, ADR 0399) : pour chaque commune, la part des artisans du
 * fichier suivis ou visités depuis 30 jours ; les zones vides d'abord, à confier. Admins.
 */
export default async function AdminCommercialMapPage() {
  const { supabase } = await requireAdmin();
  const [{ data, error }, { data: commercials }] = await Promise.all([
    supabase.rpc("admin_prospect_coverage", { p_departement: "06" }),
    supabase.from("commercials").select("id, nom").eq("status", "actif").order("nom"),
  ]);
  const rows = (data ?? []).filter((r) => r.lat && r.lon);
  const lats = rows.map((r) => r.lat);
  const lons = rows.map((r) => r.lon);
  const [minLat, maxLat, minLon, maxLon] = [
    Math.min(...lats),
    Math.max(...lats),
    Math.min(...lons),
    Math.max(...lons),
  ];
  // Projection simple : la latitude corrige l'écart des longitudes (≈ cos 43,7°).
  const scale = Math.min(
    (W - 80) / Math.max(0.01, (maxLon - minLon) * 0.72),
    (H - 80) / Math.max(0.01, maxLat - minLat),
  );
  const x = (lon: number) => 40 + (lon - minLon) * 0.72 * scale;
  const y = (lat: number) => H - 40 - (lat - minLat) * scale;
  const maxTotal = Math.max(1, ...rows.map((r) => r.total));
  const unworked = rows
    .filter((r) => coverageLevel(r.covered, r.total) === "faible")
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);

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
      {error ? (
        <Alert tone="error">{fr.commercialProspects.errors.unavailable}</Alert>
      ) : rows.length === 0 ? (
        <Alert tone="info">{t.empty}</Alert>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]">
          <Card className="flex flex-col gap-3">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full rounded-input bg-background"
              role="img"
              aria-label={t.title}
            >
              {[...rows]
                .sort((a, b) => b.total - a.total)
                .map((r) => {
                  const level = coverageLevel(r.covered, r.total);
                  const radius = 4 + Math.sqrt(r.total / maxTotal) * 30;
                  return (
                    <g key={r.commune}>
                      <circle
                        cx={x(r.lon)}
                        cy={y(r.lat)}
                        r={radius}
                        fill={COLORS[level]}
                        fillOpacity={0.4}
                        stroke={COLORS[level]}
                        strokeWidth={1.5}
                      >
                        <title>
                          {`${r.commune} : ${t.artisans(r.total)}, ${t.share(Math.round((r.covered / Math.max(1, r.total)) * 100))}`}
                        </title>
                      </circle>
                      {r.total >= maxTotal * 0.15 && (
                        <text
                          x={x(r.lon)}
                          y={y(r.lat) - radius - 4}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="700"
                          fill="currentColor"
                        >
                          {r.commune}
                        </text>
                      )}
                    </g>
                  );
                })}
            </svg>
            <div className="flex flex-wrap gap-4 text-xs text-label">
              {(["bonne", "moyenne", "faible"] as const).map((level) => (
                <span key={level} className="flex items-center gap-1.5">
                  <span className="size-3 rounded-full" style={{ background: COLORS[level] }} />
                  {t.legend[level]}
                </span>
              ))}
              <span>{t.size}</span>
            </div>
          </Card>
          <Card className="flex flex-col gap-1">
            <h2 className="text-lg font-bold">{t.unworked}</h2>
            <p className="pb-2 text-[0.8125rem] text-muted-foreground">{t.unworkedHint}</p>
            <ul className="flex flex-col">
              {unworked.map((r) => (
                <li key={r.commune} className="flex flex-col gap-1.5 border-t border-border py-2.5">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="size-2.5 shrink-0 rounded-full bg-[#e5484d]" />
                    <b className="min-w-0 flex-1 truncate">{r.commune}</b>
                    <span className="text-label tabular-nums">{t.artisans(r.total)}</span>
                    <span className="w-24 text-right text-muted-foreground">
                      {t.share(Math.round((r.covered / Math.max(1, r.total)) * 100))}
                    </span>
                  </div>
                  {r.code_postal && (
                    <AssignZoneForm
                      code={r.code_postal}
                      commune={r.commune}
                      commercials={commercials ?? []}
                    />
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
      <p className="text-xs text-muted-foreground">{t.note}</p>
    </div>
  );
}
