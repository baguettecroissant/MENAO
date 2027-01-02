"use client";

import { COMMERCIAL_MONTHLY_TARGET, monthProgress, parisToday } from "@menao/core";
import { ClipboardList, Eye } from "lucide-react";
import Link from "next/link";
import { AdminSectionHeader } from "@/components/admin/admin-tabs";
import { CommercialAlertSettingsCard } from "@/components/admin/commercial-alert-settings";
import { CommercialCoachCard } from "@/components/admin/commercial-coach-card";
import {
  CommercialDemoAccountCard,
  CommercialDemoCard,
} from "@/components/admin/commercial-demo-card";
import {
  CommercialInviteForm,
  CommercialStatusForm,
  FieldSpaceForm,
} from "@/components/admin/commercial-forms";
import { CommercialOnboardingCard } from "@/components/admin/commercial-onboarding";
import { CommercialStatementsCard } from "@/components/admin/commercial-statements-card";
import {
  AnnouncementAdminCard,
  ChallengeAdminCard,
  HotContactsAdminCard,
} from "@/components/admin/commercial-team-cards";
import { Face } from "@/components/admin/face";
import { ProspectImport } from "@/components/admin/prospect-import";
import { SettingsLink, settingEuros } from "@/components/admin/settings";
import { useTeamAccess } from "@/components/admin/team-access";
import { PageLoading } from "@/components/page-loading";
import { Alert, Card, CardTitle, StatusBadge, TextLink, buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { COMMERCIAL_DEMO_STAFF_PATH } from "@/lib/commercial/demo-cookie";
import { formatDayTimeInline } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";
import { useAdminView } from "../use-admin-view";

/**
 * Commerciaux de terrain (F-65, ADR 0205-0207), affichés par le navigateur (navigation sans
 * serveur, ADR 0419) : même affichage que l'ancienne page ; les données viennent du cache.
 */

const t = fr.admin.commercials;
const tp = fr.admin.prospects;
const tr = fr.admin.commercialResults;
const count = (n: number) => n.toLocaleString("fr-FR");
const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });

export function CommercialsScreen() {
  const { data: v, isPlaceholderData } = useAdminView("commerciaux");
  const { sees } = useTeamAccess();
  if (v === undefined) return <PageLoading inMain />;
  const { settings, summary } = v;
  const c = t.columns;
  const rc = tr.columns;

  return (
    <div className="flex flex-col gap-6" aria-busy={isPlaceholderData || undefined}>
      {/* Apporteurs (ADR 0283) : commerciaux, partenaires et parrainages en onglets. */}
      <AdminSectionHeader
        lead={t.intro}
        aside={
          // Routes qui posent le cookie de la démo : navigation complète, dans un nouvel onglet.
          <div className="flex flex-wrap gap-2">
            <a
              href="/pro/onboarding/demonstration"
              target="_blank"
              rel="noreferrer"
              className={buttonClasses({ variant: "secondary", block: false })}
            >
              <ClipboardList aria-hidden="true" className="size-4" />
              {fr.pro.signupDemo.staffOpen}
            </a>
            <a
              href={COMMERCIAL_DEMO_STAFF_PATH}
              target="_blank"
              rel="noreferrer"
              className={buttonClasses({ variant: "secondary", block: false })}
            >
              <Eye aria-hidden="true" className="size-4" />
              {fr.commercialDemo.admin.staffOpen}
            </a>
          </div>
        }
      />
      {v.amountsNotSet && <Alert tone="info">{tr.settings.notSet}</Alert>}
      <AdvisorCards rows={v.commercials} />
      {v.onboarding && <CommercialOnboardingCard rows={v.onboarding} />}
      {v.hot && <HotContactsAdminCard data={v.hot} />}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <AnnouncementAdminCard recent={v.announcements} />
        <ChallengeAdminCard current={v.challenge} />
      </div>
      {/* Relevés : dans Argent, « À verser » ; ici pour qui n'a pas cette rubrique. */}
      {v.statements && !sees("argent") && (
        <CommercialStatementsCard month={v.month} rows={v.statements} />
      )}

      <Card className="flex flex-col gap-4 overflow-x-auto">
        <CardTitle
          title={t.listLabel}
          action={
            <TextLink
              href={"/admin/commerciaux/export" as AnyRoute}
              className="text-sm"
              prefetch={false}
            >
              {tr.export}
            </TextLink>
          }
        />
        {v.commercials.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t.empty}</p>
        ) : (
          <table className="admin-table w-full min-w-[52rem] text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b border-border">
                <th scope="col" className="py-2 pr-3 font-medium">
                  {c.name}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {c.code}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {c.signups}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {c.validated}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {rc.subscribed}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {rc.followed}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {rc.toPay}
                </th>
                <th scope="col" className="py-2 pl-3 text-right font-medium">
                  <span className="sr-only">{c.status}</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {v.commercials.map((m) => (
                <tr key={m.id}>
                  <td className="py-3 pr-3">
                    <span className="flex items-center gap-2">
                      <Link
                        href={`/admin/commerciaux/${m.id}` as AnyRoute}
                        aria-label={tr.open(m.nom)}
                        className="font-medium text-primary-strong hover:underline"
                      >
                        {m.nom}
                      </Link>
                      {m.status === "suspendu" && (
                        <StatusBadge tone="neutral">{t.status.suspendu}</StatusBadge>
                      )}
                    </span>
                    <span className="text-xs text-muted-foreground">{m.email}</span>
                  </td>
                  <td className="px-3 py-3 font-mono text-xs">{m.code}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{count(m.signups)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{count(m.validated)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{count(m.subscribed)}</td>
                  <td className="px-3 py-3 text-right tabular-nums">{count(m.followed)}</td>
                  <td
                    className={`px-3 py-3 text-right tabular-nums ${m.to_pay_cents > 0 ? "font-medium" : ""}`}
                  >
                    {euros.format(m.to_pay_cents / 100)}
                  </td>
                  <td className="py-3 pl-3 text-right">
                    <CommercialStatusForm id={m.id} status={m.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card id="inviter" className="flex scroll-mt-24 flex-col gap-4">
          <CardTitle title={t.newTitle} description={t.newLead} />
          <CommercialInviteForm candidate={v.candidate ?? undefined} />
        </Card>
        {v.fieldCandidates.length > 0 && (
          <Card className="flex flex-col gap-4">
            <CardTitle title={t.direction.title} description={t.direction.lead} />
            <FieldSpaceForm members={v.fieldCandidates} />
          </Card>
        )}
        {/* Réglage rangé dans les Réglages (ADR 0284) : résumé et lien. */}
        {settings && (
          <SettingsLink
            section="commerciaux"
            title={tr.settings.title}
            summary={fr.admin.settingsPage.summaries.commercials(
              settingEuros(settings.prime_validation_centimes),
              [
                settings.prime_abonnement_centimes,
                settings.prime_abonnement_premium_centimes ?? settings.prime_abonnement_centimes,
                settings.prime_abonnement_entreprise_centimes ?? settings.prime_abonnement_centimes,
              ].map(settingEuros) as [string, string, string],
              settings.delai_validation_jours,
            )}
          />
        )}
      </div>

      <Card className="flex flex-col gap-4 lg:max-w-2xl">
        <CardTitle title={tp.title} description={tp.lead} />
        {summary && (
          <div className="flex flex-col gap-3 text-sm">
            <ul className="flex flex-col gap-1">
              <li className="font-medium">{tp.total(summary.total)}</li>
              <li>{tp.followed(summary.followed)}</li>
              <li>{tp.optOuts(summary.opt_outs)}</li>
            </ul>
            <p className="text-muted-foreground">
              {summary.last_seen_at
                ? tp.lastImport(formatDayTimeInline(summary.last_seen_at))
                : tp.never}
            </p>
            {summary.by_departement.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <h3 className="text-xs font-medium text-muted-foreground">{tp.byDepartement}</h3>
                <dl className="flex flex-wrap gap-2">
                  {summary.by_departement.map((d) => (
                    <div
                      key={d.departement}
                      className="flex items-baseline gap-1.5 rounded-chip bg-background px-2.5 py-1"
                    >
                      <dt className="font-medium">{d.departement}</dt>
                      <dd className="tabular-nums text-muted-foreground">{count(d.count)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            )}
          </div>
        )}
        <ProspectImport />
      </Card>

      {v.alertSettings && <CommercialAlertSettingsCard settings={v.alertSettings} />}
      {v.coach && <CommercialCoachCard data={v.coach} />}
      <CommercialDemoAccountCard />
      {v.demo && <CommercialDemoCard url={v.demo.url} enabled={v.demo.enabled} />}
    </div>
  );
}

type AdvisorRow = NonNullable<
  ReturnType<typeof useAdminView<"commerciaux">>["data"]
>["commercials"][number];

/** Chaque conseiller en une carte : son mois sur l'objectif, sa fiche, un point s'il peine. */
function AdvisorCards({ rows }: { rows: AdvisorRow[] }) {
  const today = parisToday();
  const active = rows.filter((m) => m.status === "actif");
  if (active.length === 0) return null;
  return (
    <div className="ad-cards">
      {active.map((m) => {
        const { ratio, needsHelp } = monthProgress(
          m.month_validated,
          COMMERCIAL_MONTHLY_TARGET,
          today,
        );
        return (
          <section key={m.id} className="ad-card ad-advisor">
            <header>
              <Face name={m.nom} size="m" />
              <div>
                <h2>{m.nom}</h2>
                <p>{m.sector ?? t.noSector}</p>
              </div>
            </header>
            <p className="ad-number">
              {count(m.month_validated)}{" "}
              <small>{t.ofTarget(COMMERCIAL_MONTHLY_TARGET, m.month_validated)}</small>
            </p>
            <span className="ad-gauge">
              <i data-low={needsHelp ? "" : undefined} style={{ width: `${ratio * 100}%` }} />
            </span>
            <div className="flex flex-wrap gap-2 pt-2">
              <Link
                href={`/admin/commerciaux/${m.id}` as AnyRoute}
                aria-label={tr.open(m.nom)}
                className={buttonClasses({ variant: "secondary", size: "sm", block: false })}
              >
                {t.card}
              </Link>
              {needsHelp && (
                <a
                  href={`mailto:${m.email}?subject=${encodeURIComponent(t.meetingSubject)}`}
                  className={buttonClasses({ size: "sm", block: false })}
                >
                  {t.meeting}
                </a>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
