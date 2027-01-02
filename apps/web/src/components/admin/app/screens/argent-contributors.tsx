"use client";

import { partnerBanners, partnerFunnelRates, partnerLinks, partnerSnippets } from "@menao/core";
import Link from "next/link";
import { notFound, useSearchParams } from "next/navigation";
import { FicheHead, FicheTabs, Tag } from "@/components/admin/fiche";
import type { ScreenProps } from "@/components/app/screens";
import { AdminSectionHeader } from "@/components/admin/admin-tabs";
import { FilterChips, Pagination, listHref } from "@/components/admin/list-controls";
import { SummaryTile, SummaryTiles } from "@/components/admin/money";
import {
  CancelCommissionForm,
  ClearReviewForm,
  PartnerForm,
  PartnerPageForm,
  PayCommissionsForm,
  RenewDashboardForm,
} from "@/components/admin/partner-forms";
import { CancelReferralForm } from "@/components/admin/referral-forms";
import { SettingsLink, settingEuros } from "@/components/admin/settings";
import { BannerKit } from "@/components/banner-kit";
import { CopySnippet } from "@/components/copy-snippet";
import { PageLoading } from "@/components/page-loading";
import { Alert, Card, CardTitle, StatusBadge, TextLink } from "@/components/ui";
import { env } from "@/env";
import { fr } from "@/i18n/fr";
import { formatDay } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { useAdminView } from "../use-admin-view";

/**
 * Apporteurs de l'administration, affichés par le navigateur (navigation sans serveur,
 * ADR 0419) : parrainages entre artisans, partenaires et fiche d'un partenaire.
 */

const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const count = (n: number) => n.toLocaleString("fr-FR");
/** Liste en cours de relecture (changement de filtre ou de page). */
const busyClass = (busy: boolean) => (busy ? "opacity-60 transition-opacity" : "");

// ---------------------------------------------------------------------------
// Parrainages
// ---------------------------------------------------------------------------

const REFERRALS_PATH = "/admin/parrainages";
const REFERRAL_TONES = { en_attente: "primary", recompense: "success", annule: "neutral" } as const;

/**
 * Parrainages entre artisans (F-60, ADR 0137, 0143 et 0154) : chiffres clés, liste avec le parrain,
 * le filleul et leurs récompenses (mois offert du parrain, cadeau de bienvenue du filleul),
 * annulation d'un abus avant la récompense. Réservé aux admins.
 */
export function ReferralsScreen() {
  const t = fr.admin.referrals;
  const { data, isPlaceholderData } = useAdminView("parrainages");
  if (data === undefined) return <PageLoading inMain />;
  const { filter, page, total, rows, summary } = data;
  const c = t.columns;
  const artisanLink = (id: string, name: string) => (
    <Link
      href={`/admin/artisans/${id}` as AnyRoute}
      className="font-medium text-primary underline-offset-2 hover:underline"
    >
      {name}
    </Link>
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Apporteurs (ADR 0283) : commerciaux, partenaires et parrainages en onglets. */}
      <AdminSectionHeader
        lead={
          <>
            <p>{t.intro}</p>
            <p className="mt-1 text-sm text-muted-foreground">{t.how}</p>
          </>
        }
      />
      {summary && (
        <SummaryTiles label={t.title}>
          <SummaryTile
            label={t.summary.pending}
            value={count(summary.en_attente)}
            hint={t.summary.pendingHint}
          />
          <SummaryTile
            label={t.summary.rewarded}
            value={count(summary.recompense)}
            hint={t.summary.rewardedHint}
          />
          <SummaryTile
            label={t.summary.months}
            value={count(summary.mois_poses)}
            hint={t.summary.monthsHint(summary.mois_en_attente)}
          />
          <SummaryTile
            label={t.summary.gifts}
            value={count(summary.cadeaux_a_envoyer)}
            hint={t.summary.giftsHint(summary.cadeaux_a_choisir)}
          />
        </SummaryTiles>
      )}
      <FilterChips
        label={t.filtersLabel}
        items={data.chips.map(({ key, count: n }) => ({
          key,
          href: listHref(REFERRALS_PATH, { statut: key === "tous" ? null : key }),
          label: t.filters[key],
          count: n,
          active: key === filter,
        }))}
      />
      <Card
        className={`flex flex-col gap-4 ${busyClass(isPlaceholderData)}`}
        aria-busy={isPlaceholderData || undefined}
      >
        {rows.length === 0 ? (
          <p className="text-muted-foreground">{t.empty}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table w-full min-w-[52rem] text-left text-sm">
              <thead className="text-muted-foreground">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {c.date}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {c.referrer}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {c.referred}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {c.status}
                  </th>
                  <th scope="col" className="py-2 pr-4 font-normal">
                    {c.months}
                  </th>
                  <th scope="col" className="py-2 font-normal">
                    {c.action}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-t border-border align-top">
                    <td className="py-3 pr-4 whitespace-nowrap">{formatDay(row.created_at)}</td>
                    <td className="py-3 pr-4">{artisanLink(row.referrer_id, row.referrer)}</td>
                    <td className="py-3 pr-4">{artisanLink(row.referred_id, row.referred)}</td>
                    <td className="py-3 pr-4">
                      <StatusBadge tone={REFERRAL_TONES[row.status]}>
                        {t.status[row.status]}
                      </StatusBadge>
                      {row.status === "recompense" && row.rewarded_at && (
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {t.rewardedOn(formatDay(row.rewarded_at))}
                        </span>
                      )}
                      {row.status === "annule" && row.cancel_reason && (
                        <span className="mt-1 block text-xs text-muted-foreground">
                          {t.cancelled(row.cancel_reason)}
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <Rewards row={row} />
                    </td>
                    <td className="py-3">
                      {row.status === "en_attente" ? (
                        <CancelReferralForm referralId={row.id} />
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination
          page={page}
          total={total}
          hrefFor={(p) =>
            listHref(REFERRALS_PATH, { statut: filter === "tous" ? null : filter, page: p })
          }
        />
        <p className="text-xs text-muted-foreground">{t.cancelHint}</p>
      </Card>
    </div>
  );
}

type RewardRow = {
  status: "en_attente" | "recompense" | "annule";
  referrer_month: "applique" | "a_appliquer" | null;
  referred_month: "applique" | "a_appliquer" | null;
  gift: string | null;
};

/**
 * Récompenses d'un parrainage : mois du parrain (ou plafond annuel atteint), mois du filleul
 * (parrainages d'avant le 22 octobre 2026) et cadeau de bienvenue du filleul (ADR 0154).
 */
function Rewards({ row }: { row: RewardRow }) {
  const t = fr.admin.referrals;
  const gift = row.gift && row.gift in t.gift ? t.gift[row.gift as keyof typeof t.gift] : null;
  const items = [
    row.referrer_month
      ? t.monthOf(t.referrerShort, t.month[row.referrer_month])
      : row.status === "recompense"
        ? `${t.referrerShort} : ${t.capped}`
        : null,
    row.referred_month ? t.monthOf(t.referredShort, t.month[row.referred_month]) : null,
    gift ? `${t.referredShort} : ${gift}` : null,
  ].filter((item): item is string => item !== null);
  if (items.length === 0) return <span className="text-muted-foreground">{t.noMonth}</span>;
  return (
    <ul className="flex flex-col gap-0.5">
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------------------
// Partenaires
// ---------------------------------------------------------------------------

/**
 * Programme Partenaires (F-59, ADR 0136) : partenaires et chiffres clés, réglages du programme,
 * création d'un partenaire, export des commissions à payer. Réservé aux admins.
 */
export function PartnersScreen() {
  const t = fr.admin.partners;
  const { data, isPlaceholderData } = useAdminView("partenaires");
  if (data === undefined) return <PageLoading inMain />;
  const { page, total, partners, settings, toReview } = data;
  const amountsNotSet =
    settings !== null &&
    (settings.montant_demande_centimes === null || settings.montant_abonne_centimes === null);
  const c = t.columns;

  return (
    <div className="flex flex-col gap-6">
      {/* Apporteurs (ADR 0283) : commerciaux, partenaires et parrainages en onglets. */}
      <AdminSectionHeader lead={t.intro} />
      {amountsNotSet && <Alert tone="info">{t.settings.notSet}</Alert>}
      {toReview > 0 && <Alert tone="info">{t.quality.listToReview(toReview)}</Alert>}

      <Card
        className={`flex flex-col gap-4 overflow-x-auto ${busyClass(isPlaceholderData)}`}
        aria-busy={isPlaceholderData || undefined}
      >
        <CardTitle
          title={t.title}
          action={
            <TextLink
              href={"/admin/partenaires/export" as AnyRoute}
              className="text-sm"
              prefetch={false}
            >
              {t.commissions.export}
            </TextLink>
          }
        />
        {partners.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.empty}</p>
        ) : (
          <table className="admin-table w-full min-w-[46rem] text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b border-border">
                <th scope="col" className="py-2 pr-3 font-medium">
                  {c.partner}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {c.projects}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {c.qualified}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {c.artisans}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {c.paying}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {c.pending}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {c.validated}
                </th>
                <th scope="col" className="py-2 pl-3 text-right font-medium">
                  {c.paid}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {partners.map((p) => (
                <tr key={p.id}>
                  <td className="py-3 pr-3">
                    <Link
                      href={`/admin/partenaires/${p.id}` as AnyRoute}
                      className="font-medium text-primary-strong hover:underline"
                    >
                      {p.nom}
                    </Link>
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      {p.code}
                      {p.status === "suspendu" && (
                        <StatusBadge tone="neutral">{t.status.suspendu}</StatusBadge>
                      )}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">{count(p.projects)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{count(p.qualified)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{count(p.artisans)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{count(p.paying)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    {euros.format(p.pending_cents / 100)}
                  </td>
                  <td className="px-3 py-3 text-right font-medium tabular-nums">
                    {euros.format(p.validated_cents / 100)}
                  </td>
                  <td className="py-3 pl-3 text-right tabular-nums">
                    {euros.format(p.paid_cents / 100)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pagination
          page={page}
          total={total}
          hrefFor={(p) =>
            (p > 1 ? `/admin/partenaires?page=${p}` : "/admin/partenaires") as AnyRoute
          }
        />
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="flex flex-col gap-4">
          <CardTitle title={t.newTitle} description={t.newLead} />
          <PartnerForm />
        </Card>
        {/* Réglage rangé dans les Réglages (ADR 0284) : résumé et lien. */}
        {settings && (
          <SettingsLink
            section="partenaires"
            title={t.settings.title}
            summary={fr.admin.settingsPage.summaries.partners(
              settingEuros(settings.montant_demande_centimes),
              settingEuros(settings.montant_abonne_centimes),
              settings.delai_validation_jours,
            )}
          />
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Fiche d'un partenaire
// ---------------------------------------------------------------------------

const PARTNER_TABS = ["resultats", "liens", "kit", "fiche"] as const;
const COMMISSION_TONES = {
  en_attente: "primary",
  validee: "warning",
  payee: "success",
  annulee: "neutral",
} as const;

type CommissionDetail = {
  status: keyof typeof COMMISSION_TONES;
  review_reason: string | null;
  validate_after: string;
  validated_at: string | null;
  paid_at: string | null;
  payout_reference: string | null;
  cancel_reason: string | null;
};

function detail(c: CommissionDetail): string {
  const k = fr.admin.partners.commissions;
  switch (c.status) {
    case "en_attente":
      return c.review_reason ?? k.validateAfter(formatDay(c.validate_after));
    case "validee":
      return c.validated_at ? k.validatedOn(formatDay(c.validated_at)) : "";
    case "payee":
      return c.paid_at ? k.paidOn(formatDay(c.paid_at), c.payout_reference ?? "") : "";
    case "annulee":
      return k.cancelled(c.cancel_reason ?? "");
  }
}

/**
 * Fiche d'un partenaire (F-59, ADR 0136) : liens à diffuser, chiffres, commissions (virement,
 * annulation) et coordonnées. Réservé aux admins.
 */
export function PartnerScreen({ params }: ScreenProps) {
  const t = fr.admin.partners;
  const k = t.commissions;
  const q = t.quality;
  const { data, isPlaceholderData } = useAdminView("partenaires-fiche", params.id);
  const query = useSearchParams();
  if (data === undefined) return <PageLoading inMain />;
  if (data === null) notFound();
  const { partner, commissions, commissionCount, totals, payableIds, funnel, page } = data;
  const links = partnerLinks(env.NEXT_PUBLIC_SITE_URL, partner.code);
  const kit = partnerSnippets(env.NEXT_PUBLIC_SITE_URL, partner.code);
  const rates = funnel ? partnerFunnelRates(funnel) : null;

  const asked = query.get("onglet");
  const tab = PARTNER_TABS.find((key) => key === asked) ?? "resultats";
  const base = `/admin/partenaires/${partner.id}`;
  const x = fr.admin.fiche.partner;

  return (
    // Un partenaire à l'autre : formulaires remis à zéro, comme avec la page du serveur.
    <div key={partner.id} className="fi">
      <FicheHead
        back={{ href: "/admin/partenaires", label: t.back }}
        object="megaphone"
        title={partner.nom}
        tags={
          <Tag tone={partner.status === "suspendu" ? null : "ok"}>{t.status[partner.status]}</Tag>
        }
        meta={[partner.code, `SIRET ${partner.siret}`]}
      />
      <FicheTabs
        label={x.label}
        current={tab}
        tabs={[
          {
            key: "resultats",
            href: `${base}?onglet=resultats`,
            label: x.tabs.resultats,
            object: "coupe",
            note: x.requests(data.projects),
            count: payableIds.length,
          },
          {
            key: "liens",
            href: `${base}?onglet=liens`,
            label: x.tabs.liens,
            object: "tablette",
            note: partner.page_publique ? x.online : x.offline,
          },
          {
            key: "kit",
            href: `${base}?onglet=kit`,
            label: x.tabs.kit,
            object: "colis",
            note: x.kit,
          },
          {
            key: "fiche",
            href: `${base}?onglet=fiche`,
            label: x.tabs.fiche,
            object: "carnet",
            note: x.fiche,
          },
        ]}
      />

      {tab === "resultats" && (
        <>
          <SummaryTiles label={t.editTitle}>
            <SummaryTile label={t.columns.projects} value={data.projects.toLocaleString("fr-FR")} />
            <SummaryTile label={t.columns.artisans} value={data.artisans.toLocaleString("fr-FR")} />
            <SummaryTile
              label={t.columns.pending}
              value={euros.format(totals.en_attente.cents / 100)}
              hint={k.status.en_attente}
            />
            <SummaryTile
              label={t.columns.validated}
              value={euros.format(totals.validee.cents / 100)}
              tone={totals.validee.count > 0 ? "warning" : "default"}
            />
          </SummaryTiles>

          {funnel && (
            <Card className="flex flex-col gap-4">
              <CardTitle title={q.title} description={q.lead} />
              {funnel.a_verifier > 0 && <Alert tone="info">{q.toReview(funnel.a_verifier)}</Alert>}
              {funnel.demandes === 0 ? (
                <p className="text-sm text-muted-foreground">{q.empty}</p>
              ) : (
                <dl className="grid gap-3 text-sm sm:grid-cols-5">
                  {(
                    [
                      ["demandes", funnel.demandes, null],
                      ["envoyees", funnel.envoyees, rates?.envoyees],
                      ["acceptees", funnel.acceptees, rates?.acceptees],
                      ["contact", funnel.contact, rates?.contact],
                      ["signees", funnel.signees, rates?.signees],
                    ] as const
                  ).map(([key, value, rate]) => (
                    <div
                      key={key}
                      className="flex flex-col gap-1 rounded-input border border-border p-3"
                    >
                      <dt className="text-xs text-muted-foreground">{q.steps[key]}</dt>
                      <dd className="text-xl font-medium tabular-nums">
                        {value.toLocaleString("fr-FR")}
                        {rate != null && (
                          <span className="ml-2 text-sm font-normal text-muted-foreground">
                            {q.rate(rate)}
                          </span>
                        )}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </Card>
          )}

          <Card
            id="commissions"
            className={`flex scroll-mt-24 flex-col gap-4 overflow-x-auto ${busyClass(isPlaceholderData)}`}
            aria-busy={isPlaceholderData || undefined}
          >
            <CardTitle
              title={k.title}
              action={
                <TextLink
                  href={`/admin/partenaires/export?partenaire=${partner.id}` as AnyRoute}
                  className="text-sm"
                  prefetch={false}
                >
                  {k.export}
                </TextLink>
              }
            />
            {payableIds.length > 0 && (
              <div className="flex flex-col gap-2 rounded-card border border-warning/30 bg-warning-soft p-4">
                <p className="text-sm font-medium">{k.payTitle}</p>
                <p className="text-sm">
                  {k.payLead(payableIds.length, euros.format(totals.validee.cents / 100))}
                </p>
                <PayCommissionsForm partnerId={partner.id} commissionIds={payableIds} />
              </div>
            )}
            {commissionCount === 0 ? (
              <p className="text-sm text-muted-foreground">{k.empty}</p>
            ) : (
              <table className="admin-table w-full min-w-[40rem] text-left text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr className="border-b border-border">
                    <th scope="col" className="py-2 pr-3 font-medium">
                      {k.columns.date}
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
                  {commissions.map((c) => (
                    <tr key={c.id} className="align-top">
                      <td className="py-3 pr-3 whitespace-nowrap">{formatDay(c.created_at)}</td>
                      <td className="px-3 py-3">{k.kind[c.kind]}</td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {euros.format(c.amount_cents / 100)}
                      </td>
                      <td className="px-3 py-3">
                        <span className="flex flex-wrap gap-1.5">
                          <StatusBadge tone={COMMISSION_TONES[c.status]}>
                            {k.status[c.status]}
                          </StatusBadge>
                          {c.status === "en_attente" && c.review_reason && (
                            <StatusBadge tone="danger">{t.review.badge}</StatusBadge>
                          )}
                        </span>
                      </td>
                      <td className="flex flex-col gap-2 py-3 pl-3 text-muted-foreground">
                        {detail(c)}
                        {c.status === "en_attente" && c.review_reason && (
                          <ClearReviewForm partnerId={partner.id} commissionId={c.id} />
                        )}
                        {(c.status === "en_attente" || c.status === "validee") && (
                          <CancelCommissionForm partnerId={partner.id} commissionId={c.id} />
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <Pagination
              page={page}
              total={commissionCount}
              hrefFor={(p) =>
                `/admin/partenaires/${partner.id}?onglet=resultats${p > 1 ? `&page=${p}` : ""}#commissions` as AnyRoute
              }
            />
          </Card>
        </>
      )}

      {tab === "liens" && (
        <>
          <Card className="flex flex-col gap-3">
            <CardTitle title={t.links.title} description={t.links.note} />
            <dl className="grid gap-3 text-sm sm:grid-cols-2">
              {(
                [
                  [t.links.clients, links.clients],
                  [t.links.pros, links.pros],
                ] as const
              ).map(([label, url]) => (
                <div key={url} className="flex flex-col gap-1">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd>
                    <code className="block rounded-md bg-background px-3 py-2 text-[0.8125rem] break-all select-all">
                      {url}
                    </code>
                  </dd>
                </div>
              ))}
            </dl>
          </Card>
          <div className="fi-half">
            <Card className="flex flex-col gap-4">
              <CardTitle title={t.page.title} description={t.page.lead} />
              {partner.page_publique ? (
                <CopySnippet
                  id="lien-page"
                  label={t.page.link}
                  value={links.page}
                  copyLabel={t.kit.copy}
                  copiedLabel={t.kit.copied}
                />
              ) : (
                <p className="text-sm text-muted-foreground">{t.page.offline}</p>
              )}
              <PartnerPageForm
                partnerId={partner.id}
                code={partner.code}
                publique={partner.page_publique}
                message={partner.page_message}
              />
            </Card>
            <Card className="flex flex-col gap-4">
              <CardTitle title={t.space.title} description={t.space.lead} />
              {partner.dashboard_token ? (
                <CopySnippet
                  id="lien-espace"
                  label={t.space.link}
                  value={`${env.NEXT_PUBLIC_SITE_URL.replace(/\/+$/, "")}/espace-partenaire/${partner.dashboard_token}`}
                  copyLabel={t.kit.copy}
                  copiedLabel={t.kit.copied}
                />
              ) : (
                <p className="text-sm text-muted-foreground">{t.space.none}</p>
              )}
              <RenewDashboardForm
                partnerId={partner.id}
                exists={Boolean(partner.dashboard_token)}
              />
            </Card>
          </div>
        </>
      )}

      {tab === "kit" && (
        <>
          <Card className="flex flex-col gap-4">
            <CardTitle title={t.kit.title} description={t.kit.lead} />
            {(
              [
                ["kit-lien", t.kit.link, kit.link],
                ["kit-bouton", t.kit.button, kit.button],
                ["kit-widget", t.kit.widget, kit.widget],
                ["kit-iframe", t.kit.iframe, kit.iframe],
              ] as const
            ).map(([id, label, value]) => (
              <CopySnippet
                key={id}
                id={id}
                label={label}
                value={value}
                copyLabel={t.kit.copy}
                copiedLabel={t.kit.copied}
              />
            ))}
            <p className="text-xs text-muted-foreground">{t.kit.disclosure}</p>
          </Card>
          <Card className="flex flex-col gap-4">
            <CardTitle title={fr.partnerBanners.title} description={fr.partnerBanners.lead} />
            <BannerKit
              banners={partnerBanners(env.NEXT_PUBLIC_SITE_URL, partner.code)}
              copyLabel={t.kit.copy}
              copiedLabel={t.kit.copied}
            />
          </Card>
        </>
      )}

      {tab === "fiche" && (
        <Card className="flex flex-col gap-4">
          <CardTitle title={t.editTitle} />
          <PartnerForm partner={partner} />
        </Card>
      )}
    </div>
  );
}
