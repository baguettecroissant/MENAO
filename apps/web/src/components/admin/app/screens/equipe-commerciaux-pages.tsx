"use client";

import {
  coverageLevel,
  funnelRates,
  parisToday,
  parseZoneCodes,
  sectorOfZone,
  type ZoneCoverage,
} from "@menao/core";
import { AlertTriangle, ArrowLeft, Hourglass, TrendingUp } from "lucide-react";
import Link from "next/link";
import { notFound, useSearchParams } from "next/navigation";
import { AssignZoneForm } from "@/components/admin/assign-zone-form";
import { CommercialContractForm } from "@/components/admin/commercial-contract-form";
import {
  CancelCommercialBonusForm,
  CommercialEmploiForm,
  CommercialLeadForm,
  CommercialPhoneForm,
  CommercialTransferForm,
  CommercialZoneForm,
  PayCommercialBonusesForm,
} from "@/components/admin/commercial-forms";
import {
  FicheColumns,
  FicheHead,
  FicheTabs,
  Fold,
  Section,
  Tag,
  type FicheTab,
} from "@/components/admin/fiche";
import type { ScreenProps } from "@/components/app/screens";
import { PageLoading } from "@/components/page-loading";
import { Alert, Card, StatusBadge } from "@/components/ui";
import { fr } from "@/i18n/fr";
import type { AdminViews } from "@/lib/admin/views";
import { formatDay, formatPhone } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { useAdminView } from "../use-admin-view";

/**
 * Pages secondaires des commerciaux, affichées par le navigateur (navigation sans serveur, ADR
 * 0419) : fiche d'un commercial, carte des zones et pilotage. Même affichage que les anciennes
 * pages ; les données viennent du cache.
 */

const backLink =
  "inline-flex items-center gap-1.5 self-start text-sm font-semibold text-muted-foreground hover:text-foreground";

// ---------------------------------------------------------------------------------------------
// Fiche d'un commercial (F-65, lot 3, ADR 0207)
// ---------------------------------------------------------------------------------------------

const t = fr.admin.commercials;
const tr = fr.admin.commercialResults;
const d = tr.detail;
// Libellés partagés : types et états des primes (espace commercial), colonnes et détails des
// primes (programme Partenaires, mêmes états), statut d'un dossier d'artisan.
const kindLabel = fr.commercialResults.bonuses.kind;
const statusLabel = fr.commercialResults.bonuses.status;
const k = fr.admin.partners.commissions;
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const PAY_FORM = "primes-a-payer";
const BONUS_TONES = {
  en_attente: "primary",
  validee: "warning",
  payee: "success",
  annulee: "neutral",
} as const;
const ARTISAN_TONES: Record<string, "success" | "primary" | "neutral" | "danger"> = {
  valide: "success",
  en_verification: "primary",
  refuse: "danger",
  suspendu: "danger",
  radie: "danger",
};

const a = fr.admin.fiche.advisor;
const ADVISOR_TABS = ["artisans", "primes", "dossier", "reglages"] as const;

type Bonus = NonNullable<AdminViews["commerciaux-fiche"]>["commercial"]["bonuses"][number];

function bonusDetail(b: Bonus): string {
  switch (b.status) {
    case "en_attente":
      return fr.commercialResults.bonuses.checkOn(formatDay(b.validate_after));
    case "validee":
      return b.validated_at ? k.validatedOn(formatDay(b.validated_at)) : "";
    case "payee":
      return b.paid_at ? k.paidOn(formatDay(b.paid_at), b.payout_reference ?? "") : "";
    case "annulee":
      return k.cancelled(b.cancel_reason ?? "");
  }
}

export function CommercialScreen({ params }: ScreenProps) {
  const { data } = useAdminView("commerciaux-fiche", params.id);
  // Retour d'une action (transfert, libération, paiement, annulation) : message de réussite.
  const query = useSearchParams();
  if (data === undefined) return <PageLoading inMain />;
  if (data === null) notFound();
  const done = query.get("fait");
  const count = Number(query.get("n") ?? 0) || 0;
  const doneMessage =
    done === "transfert"
      ? d.transferred(count)
      : done === "liberation"
        ? d.released(count)
        : done === "paiement"
          ? d.paid(count)
          : done === "annulation"
            ? d.cancelled
            : null;
  const { commercial: m, others, docs } = data;
  const toPay = m.bonuses.filter((b) => b.status === "validee").length;
  const payable = toPay > 0;
  const waiting = m.bonuses.filter((b) => b.status === "en_attente").length;
  const sector = sectorOfZone(parseZoneCodes(m.zone).codes);
  // Retour d'une action : l'onglet où elle s'est faite.
  const asked = query.get("onglet");
  // Salarié (ADR 0645) : pas de contrat d'agent à suivre ; ses primes, s'il en a déjà touché.
  const employee = m.emploi === "salarie";
  const shownTabs = ADVISOR_TABS.filter(
    (key) => !employee || (key === "primes" ? m.bonuses.length > 0 : key !== "dossier"),
  );
  const tab =
    shownTabs.find((key) => key === asked) ??
    (done === "transfert" || done === "liberation"
      ? "reglages"
      : done === "paiement" || done === "annulation"
        ? "primes"
        : "artisans");
  const base = `/admin/commerciaux/${m.id}`;
  const tabs = [
    {
      key: "artisans",
      object: "casque",
      note: a.signups(m.artisans.length),
    },
    {
      key: "primes",
      object: "recu",
      note: toPay > 0 ? a.toPay(toPay) : waiting > 0 ? a.waiting(waiting) : a.noBonus,
      count: toPay,
    },
    {
      key: "dossier",
      object: "signature",
      note: data.contractSignedOn ? a.signed : data.contractDeposited ? a.toConfirm : a.missing,
      count: !data.contractSignedOn && data.contractDeposited ? 1 : undefined,
    },
    {
      key: "reglages",
      object: "carte_routiere",
      note: sector ? a.zone(sector.number) : m.zone ? a.ownZone : a.noZone,
    },
  ]
    .filter((item) => shownTabs.some((key) => key === item.key))
    .map((item) => ({
      ...item,
      href: `${base}?onglet=${item.key}`,
      label: a.tabs[item.key as (typeof ADVISOR_TABS)[number]],
    })) as FicheTab[];

  return (
    <div className="fi">
      <FicheHead
        back={{ href: "/admin/commerciaux", label: d.back }}
        object="carte"
        title={m.nom}
        tags={
          <>
            <Tag tone={m.status === "actif" ? "ok" : null}>{t.status[m.status]}</Tag>
            {employee && <Tag tone={null}>{d.employee}</Tag>}
          </>
        }
        meta={[m.code, m.email, m.phone && formatPhone(m.phone), a.followed(m.followed)]}
        actions={
          <>
            {m.phone && (
              <a href={`tel:${m.phone}`} className="ad-btn">
                {fr.admin.fiche.call}
              </a>
            )}
            {m.status === "actif" && (
              <a href={`/p/${m.code}/pro`} target="_blank" rel="noreferrer" className="ad-btn">
                {d.pageOpen}
              </a>
            )}
          </>
        }
      />
      <FicheTabs label={a.label} current={tab} tabs={tabs} />

      {doneMessage && <Alert tone="success">{doneMessage}</Alert>}

      {tab === "artisans" && (
        <Section title={d.artisans}>
          {m.artisans.length === 0 ? (
            <p className="text-muted-foreground">{d.artisansEmpty}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {m.artisans.map((signup, i) => (
                <li
                  key={`${signup.signed_up_at}-${i}`}
                  className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <span className="flex flex-col">
                    <span className="font-medium">
                      {signup.nom ?? fr.commercialSpace.signups.unnamed}
                    </span>
                    <span className="text-sm text-muted-foreground">
                      {fr.commercialSpace.signups.since(formatDay(signup.signed_up_at))}
                    </span>
                  </span>
                  <span className="flex flex-wrap gap-1.5">
                    <StatusBadge tone={ARTISAN_TONES[signup.status] ?? "neutral"}>
                      {fr.admin.status[signup.status as keyof typeof fr.admin.status] ??
                        signup.status}
                    </StatusBadge>
                    {signup.subscribed && (
                      <StatusBadge tone="success">{k.kind.abonne_payant}</StatusBadge>
                    )}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      {tab === "primes" && (
        <Section id="primes" title={d.bonuses}>
          {m.bonuses.length === 0 ? (
            <p className="text-muted-foreground">{d.bonusesEmpty}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="admin-table w-full min-w-[46rem] text-left">
                <thead className="text-sm text-muted-foreground">
                  <tr className="border-b border-border">
                    {payable && (
                      <th scope="col" className="w-8 py-2 pr-3 font-medium">
                        <span className="sr-only">{d.markPaid}</span>
                      </th>
                    )}
                    <th scope="col" className="py-2 pr-3 font-medium">
                      {k.columns.date}
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      {fr.admin.subscriptions.columns.artisan}
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      {k.columns.kind}
                    </th>
                    <th scope="col" className="px-3 py-2 text-right font-medium">
                      {k.columns.amount}
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      {k.columns.status}
                    </th>
                    <th scope="col" className="py-2 pl-3 font-medium">
                      {k.columns.detail}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {m.bonuses.map((b) => {
                    const artisan = b.artisan ?? "—";
                    return (
                      <tr key={b.id} className="align-top">
                        {payable && (
                          <td className="py-3 pr-3">
                            {b.status === "validee" && (
                              // Case reliée au formulaire de virement, sous le tableau.
                              <input
                                type="checkbox"
                                form={PAY_FORM}
                                name="bonus"
                                value={b.id}
                                defaultChecked
                                aria-label={d.select(`${kindLabel[b.kind]}, ${artisan}`)}
                                className="size-[1.125rem] rounded accent-primary"
                              />
                            )}
                          </td>
                        )}
                        <td className="py-3 pr-3 whitespace-nowrap">{formatDay(b.created_at)}</td>
                        <td className="px-3 py-3">{artisan}</td>
                        <td className="px-3 py-3">{kindLabel[b.kind]}</td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {b.amount_cents == null ? "—" : euros.format(b.amount_cents / 100)}
                        </td>
                        <td className="px-3 py-3">
                          <StatusBadge tone={BONUS_TONES[b.status]}>
                            {statusLabel[b.status]}
                          </StatusBadge>
                        </td>
                        <td className="flex flex-col gap-2 py-3 pl-3 text-muted-foreground">
                          {bonusDetail(b)}
                          {(b.status === "en_attente" || b.status === "validee") && (
                            <Fold label={a.cancelBonus} danger quiet>
                              <CancelCommercialBonusForm commercialId={m.id} bonusId={b.id} />
                            </Fold>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          {payable && (
            <div className="rounded-card border border-warning/30 bg-warning-soft p-4">
              <PayCommercialBonusesForm formId={PAY_FORM} commercialId={m.id} />
            </div>
          )}
        </Section>
      )}

      {tab === "dossier" && (
        <Section title={fr.commercialField.admin.card.title} object="signature">
          <ul className="flex flex-col divide-y divide-border">
            {docs.map(({ key, url, on }) => (
              <li key={key} className="flex items-center justify-between gap-3 py-2.5">
                <span className="font-medium">{fr.commercialField.admin.card[key]}</span>
                {url ? (
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-primary-strong hover:underline"
                  >
                    {fr.commercialField.admin.card.view}
                    {on ? ` · ${formatDay(on)}` : ""}
                  </a>
                ) : (
                  <span className="text-muted-foreground">
                    {fr.commercialField.admin.card.none}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {data.contractSignedOn ? (
            <Alert tone="success">
              {fr.commercialField.admin.card.confirmed(formatDay(data.contractSignedOn))}
            </Alert>
          ) : data.contractDeposited ? (
            <Alert tone="info">{fr.commercialField.admin.card.toConfirm}</Alert>
          ) : null}
          {(data.contractDeposited || data.contractSignedOn) && (
            <CommercialContractForm
              commercialId={m.id}
              signedOn={data.contractSignedOn}
              today={parisToday()}
            />
          )}
        </Section>
      )}

      {tab === "reglages" && (
        <FicheColumns
          main={
            <Section title={d.zone} object="carte_routiere">
              <CommercialZoneForm commercialId={m.id} zone={m.zone} />
            </Section>
          }
          aside={
            <>
              <Section title={d.emploi} object="planchette">
                <CommercialEmploiForm commercialId={m.id} emploi={m.emploi} />
              </Section>
              <Section title={d.lead} object="megaphone">
                <CommercialLeadForm commercialId={m.id} lead={m.lead} />
              </Section>
              <Section title={d.page} object="telephone">
                <CommercialPhoneForm
                  commercialId={m.id}
                  phone={m.phone ? formatPhone(m.phone) : ""}
                />
              </Section>
              <Section title={d.transfer} object="carnet">
                <p className="text-label">{d.transferLead(m.followed)}</p>
                {m.followed > 0 && <CommercialTransferForm commercialId={m.id} others={others} />}
              </Section>
            </>
          }
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Carte des zones du 06 (F-199, lot 88, ADR 0399)
// ---------------------------------------------------------------------------------------------

const tm = fr.commercialTeam.map;
const COLORS: Record<ZoneCoverage, string> = {
  bonne: "var(--color-success)",
  moyenne: "#f5b301",
  faible: "#e5484d",
};
const W = 640;
const H = 480;

export function CommercialMapScreen() {
  const { data } = useAdminView("commerciaux-carte");
  if (data === undefined) return <PageLoading inMain />;
  const { rows, commercials } = data;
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
      <Link href={"/admin/commerciaux" as AnyRoute} className={backLink}>
        <ArrowLeft aria-hidden="true" className="size-4" />
        {tm.back}
      </Link>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[2rem] leading-tight font-bold tracking-tight">{tm.title}</h1>
        <p className="text-label">{tm.lead}</p>
      </div>
      {data.error ? (
        <Alert tone="error">{fr.commercialProspects.errors.unavailable}</Alert>
      ) : rows.length === 0 ? (
        <Alert tone="info">{tm.empty}</Alert>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]">
          <Card className="flex flex-col gap-3">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full rounded-input bg-background"
              role="img"
              aria-label={tm.title}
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
                          {`${r.commune} : ${tm.artisans(r.total)}, ${tm.share(Math.round((r.covered / Math.max(1, r.total)) * 100))}`}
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
                  {tm.legend[level]}
                </span>
              ))}
              <span>{tm.size}</span>
            </div>
          </Card>
          <Card className="flex flex-col gap-1">
            <h2 className="text-lg font-bold">{tm.unworked}</h2>
            <p className="pb-2 text-[0.8125rem] text-muted-foreground">{tm.unworkedHint}</p>
            <ul className="flex flex-col">
              {unworked.map((r) => (
                <li key={r.commune} className="flex flex-col gap-1.5 border-t border-border py-2.5">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="size-2.5 shrink-0 rounded-full bg-[#e5484d]" />
                    <b className="min-w-0 flex-1 truncate">{r.commune}</b>
                    <span className="text-label tabular-nums">{tm.artisans(r.total)}</span>
                    <span className="w-24 text-right text-muted-foreground">
                      {tm.share(Math.round((r.covered / Math.max(1, r.total)) * 100))}
                    </span>
                  </div>
                  {r.code_postal && (
                    <AssignZoneForm
                      code={r.code_postal}
                      commune={r.commune}
                      commercials={commercials}
                    />
                  )}
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}
      <p className="text-xs text-muted-foreground">{tm.note}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------
// Pilotage des conseillers (F-199, lot 88, ADR 0399)
// ---------------------------------------------------------------------------------------------

const tp = fr.commercialTeam.pilot;
const PERIODS = ["mois", "trimestre", "debut"] as const;
const rate = (v: number | null) => (v === null ? "—" : `${v} %`);

export function CommercialPilotScreen() {
  const { data, isPlaceholderData } = useAdminView("commerciaux-pilotage");
  const periode = useSearchParams().get("periode");
  if (data === undefined) return <PageLoading inMain />;
  const kind = PERIODS.find((p) => p === periode) ?? "mois";
  const { rows } = data;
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
  const c = tp.columns;
  const steps = [
    [tp.steps.visites, team.visits, "bg-primary-soft"],
    [tp.steps.inscrits, team.signups, "bg-[#b9c6ff]"],
    [tp.steps.valides, team.validated, "bg-primary"],
    [tp.steps.abonnes, team.subscribed, "bg-success"],
  ] as const;

  return (
    <div className="flex flex-col gap-6">
      <Link href={"/admin/commerciaux" as AnyRoute} className={backLink}>
        <ArrowLeft aria-hidden="true" className="size-4" />
        {tp.back}
      </Link>
      <div className="flex flex-col gap-1.5">
        <h1 className="text-[2rem] leading-tight font-bold tracking-tight">{tp.title}</h1>
        <p className="text-label">{tp.lead}</p>
      </div>
      <nav className="flex flex-wrap gap-2" aria-label={tp.title}>
        {PERIODS.map((p) => (
          <Link
            key={p}
            href={`/admin/commerciaux/pilotage?periode=${p}` as AnyRoute}
            aria-current={p === kind ? "page" : undefined}
            className={`rounded-full px-3.5 py-2 text-sm font-semibold ${p === kind ? "bg-foreground text-background" : "border border-border-strong"}`}
          >
            {tp.periods[p]}
          </Link>
        ))}
      </nav>
      {data.error ? (
        <Alert tone="error">{fr.commercialProspects.errors.unavailable}</Alert>
      ) : (
        <div
          className={`flex flex-col gap-6 transition-opacity ${isPlaceholderData ? "opacity-60" : ""}`}
          aria-busy={isPlaceholderData || undefined}
        >
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            <Card className="flex flex-col gap-4">
              <h2 className="text-lg font-bold">{tp.team}</h2>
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
                {tp.rates(rate(rates.visitToValidated), rate(rates.validatedToSubscribed))}
              </p>
            </Card>
            <Card className="flex flex-col gap-3">
              <h2 className="text-lg font-bold">{tp.watch}</h2>
              {low && (
                <p className="flex gap-2.5 text-sm">
                  <AlertTriangle
                    aria-hidden="true"
                    className="mt-0.5 size-4 shrink-0 text-warning"
                  />
                  {tp.watchLow(low.nom, low.visites, low.valides)}
                </p>
              )}
              {blocked > 0 && (
                <p className="flex gap-2.5 text-sm">
                  <Hourglass aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
                  {tp.watchBlocked(blocked)}
                </p>
              )}
              {best && best.abonnes > 0 && (
                <p className="flex gap-2.5 text-sm">
                  <TrendingUp aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                  {tp.watchBest(best.nom, best.abonnes)}
                </p>
              )}
              {!low && blocked === 0 && !(best && best.abonnes > 0) && (
                <p className="text-sm text-muted-foreground">{tp.watchNone}</p>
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
          <p className="text-xs text-muted-foreground">{tp.note}</p>
        </div>
      )}
    </div>
  );
}
