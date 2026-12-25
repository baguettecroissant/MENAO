"use client";

import {
  artisanVisibility,
  chantiersByStage,
  requestRates,
  subscriptionGrantsAccess,
  territoryLabel,
  type SubscriptionStatus,
} from "@menao/core";
import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import { GoogleReviewsForm } from "@/components/admin/google-reviews-form";
import { ArtisanLeadTargetForm } from "@/components/admin/lead-target-forms";
import {
  LeadAlertBadges,
  LeadBar,
  LeadHistory,
  LeadStatusBadge,
} from "@/components/admin/lead-targets";
import { MenaoScore } from "@/components/artisan-profile/menao-score";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDay, formatPhone } from "@/lib/format";
import { AccountActions } from "@/app/admin/(app)/personnes/[id]/account-actions";
import { RadiationForm } from "@/app/admin/(app)/artisans/[id]/radiation-form";
import { SuspensionForm } from "@/app/admin/(app)/artisans/[id]/suspension-form";
import {
  AccessEffect,
  Info,
  ReferralPerson,
  Section,
  dateTime,
  day,
  type ArtisanView,
} from "./artisans-fiche-parts";

/** Onglets Entreprise, Activité et Compte de la fiche d'un artisan (ADR 0285, 0286, 0419). */

const t = fr.admin.detail;

/** Onglet Entreprise : identité, contact, métiers, zone, profil et visibilité (admin). */
export function CompanyTab({
  view,
  label,
}: {
  view: ArtisanView;
  label: (ref: { code: string; label: string }[], code: string) => string;
}) {
  const { artisan, contact: p } = view;
  const isAdmin = view.role === "admin";
  return (
    <div className="flex flex-col gap-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <Section id="entreprise" title={t.company}>
          <dl className="grid gap-2">
            <Info label={fr.pro.onboarding.company.raisonSociale} value={artisan.raisonSociale} />
            <Info label="SIRET" value={artisan.siret} />
            <Info
              label={fr.pro.onboarding.company.formeJuridique}
              value={
                artisan.formeJuridiqueCode &&
                (fr.formesJuridiques[artisan.formeJuridiqueCode] ?? artisan.formeJuridiqueCode)
              }
            />
            <Info label={fr.pro.onboarding.company.ape} value={artisan.apeCode} />
            {artisan.apeEligible === false && (
              <p className="text-sm text-warning">{fr.admin.list.apeWarning}</p>
            )}
            <Info
              label={fr.pro.onboarding.company.address}
              value={[artisan.adresseLigne, artisan.adresseCodePostal, artisan.adresseCommune]
                .filter(Boolean)
                .join(" ")}
            />
            <Info label={t.tva} value={artisan.assujettiTva ? artisan.tvaIntracom : t.tvaNo} />
            <Info
              label="INSEE"
              value={
                artisan.sireneCheckedAt &&
                `${artisan.sireneActive ? "active" : "fermée"} · ${dateTime.format(new Date(artisan.sireneCheckedAt))}`
              }
            />
          </dl>
        </Section>

        <Section title={t.contact}>
          <dl className="grid gap-2">
            <Info label={fr.signUp.firstName} value={p?.firstName ?? null} />
            <Info label={fr.signUp.lastName} value={p?.lastName ?? null} />
            <Info label={t.phone} value={p?.phone ? formatPhone(p.phone) : null} />
          </dl>
        </Section>

        <Section title={t.trades}>
          <p>{view.trades.map((code) => label(view.tradeRef, code)).join(", ") || "—"}</p>
          <p className="text-sm text-muted-foreground">
            {view.workTypes.map((code) => label(view.workTypeRef, code)).join(", ")}
          </p>
          <p className="text-sm">{t.experience(artisan.experienceYears)}</p>
          <p className="text-sm">
            {t.diploma(artisan.diplomeMetier ? fr.diplomesMetier[artisan.diplomeMetier] : null)}
          </p>
        </Section>

        <Section title={t.zone}>
          <p>
            {artisan.zoneMode === "rayon"
              ? t.zoneRayon(artisan.baseLabel, artisan.radiusKm)
              : artisan.zoneMode === "france"
                ? t.zoneFrance
                : artisan.zoneMode === "departements" || artisan.zoneMode === "regions"
                  ? view.territories
                      .map((code) => territoryLabel(artisan.zoneMode as "regions", code))
                      .join(", ") || "—"
                  : view.zones.join(", ") || "—"}
          </p>
        </Section>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Section id="profil" title={t.profile}>
          <div className="flex flex-col gap-4">
            {view.avatarUrl && (
              <Image
                src={view.avatarUrl}
                alt={fr.pro.onboarding.profile.avatarAlt}
                width={96}
                height={96}
                className="size-24 rounded-full border border-border object-cover"
              />
            )}
            {view.logoUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire, sans optimisation Vercel (spec §4.4)
              <img
                src={view.logoUrl}
                alt={fr.documentLogo.alt(artisan.nomCommercial ?? artisan.raisonSociale ?? "")}
                className="h-auto max-h-16 w-auto max-w-48 self-start rounded-input border border-border bg-surface object-contain p-2"
              />
            )}
            <p className="whitespace-pre-line">{artisan.presentation ?? "—"}</p>
            {view.photos.length > 0 && (
              <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {view.photos.map((ph, i) => (
                  <li key={ph.id}>
                    <Image
                      src={ph.url}
                      alt={fr.pro.onboarding.profile.portfolioAlt(i + 1)}
                      width={300}
                      height={225}
                      className="aspect-4/3 w-full rounded-input object-cover"
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Section>

        {/* Visibilité : dépend de l'abonnement, lu par les admins seulement (ADR 0286). */}
        {isAdmin && (
          <Section title={t.visibility}>
            {(() => {
              const v = artisanVisibility({
                status: artisan.status,
                subscriptionActive: subscriptionGrantsAccess(
                  (view.subscription?.status as SubscriptionStatus | undefined) ?? null,
                  view.subscription?.pastDueSince ?? null,
                ),
                connectChargesEnabled: artisan.connectChargesEnabled,
              });
              return (
                <>
                  <p className={v.visible ? "font-medium text-success" : "font-medium"}>
                    {v.visible ? t.visible : t.hiddenBecause(v.missing.join(", "))}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t.connect(artisan.connectChargesEnabled, artisan.connectPayoutsEnabled)}
                  </p>
                  {/* Fiche publique et choix de l'artisan pour Google (ADR 0144). */}
                  <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                    <Info
                      label={t.publicPage.link}
                      value={artisan.publicPageUrl ?? t.publicPage.none}
                    />
                    <Info
                      label={t.publicPage.googleLabel}
                      value={t.publicPage.google(artisan.indexable)}
                    />
                  </dl>
                </>
              );
            })()}
          </Section>
        )}
      </div>
    </div>
  );
}

/** Onglet Activité : objectif (admin), demandes et chantiers, abonnement, score, parrainage. */
export function ActivityTab({ view, name }: { view: ArtisanView; name: string }) {
  const { artisan, lead, activity, referral, menaoScore, starterMonth } = view;
  const subscription = view.subscription;
  const isAdmin = view.role === "admin";
  const readOnly = view.role === "support";
  return (
    <div className="grid items-start gap-6 lg:grid-cols-2">
      <div className="flex min-w-0 flex-col gap-6">
        {isAdmin && (
          <Section id="objectif" title={fr.admin.leads.detail.title}>
            {lead && (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-start gap-x-8 gap-y-4">
                  <div className="flex flex-col gap-2">
                    <p className="text-sm text-muted-foreground">
                      {fr.admin.leads.detail.thisMonth}
                    </p>
                    <LeadBar progress={lead.progress} direct={lead.direct} />
                    <div className="flex flex-wrap gap-1.5">
                      <LeadStatusBadge status={lead.progress.status} />
                      <LeadAlertBadges alerts={lead.alerts} />
                    </div>
                  </div>
                  <LeadHistory history={lead.history} />
                </div>
                <p className="text-sm text-label">
                  {lead.cause === "peu_choisi"
                    ? fr.admin.leads.causes.peu_choisi(lead.searches)
                    : lead.cause
                      ? fr.admin.leads.causes[lead.cause]
                      : fr.admin.leads.searches(lead.searches)}
                </p>
              </div>
            )}
            {view.leadDefaultTarget !== null && (
              <ArtisanLeadTargetForm
                artisanId={artisan.id}
                target={view.ownLeadTarget}
                defaultTarget={view.leadDefaultTarget}
              />
            )}
            <Link
              href={"/admin/objectifs" as Route}
              className="self-start text-sm font-medium text-primary underline-offset-2 hover:underline"
            >
              {fr.admin.leads.detail.seeAll} →
            </Link>
          </Section>
        )}

        <Section id="activite" title={fr.admin.activity.title}>
          {activity &&
            (() => {
              const a = fr.admin.activity;
              const rates = requestRates({
                accepted: activity.demandes.acceptees,
                refused: activity.demandes.refusees,
                expired: activity.demandes.expirees,
              });
              const stages = chantiersByStage(activity.chantiers);
              const ongoing =
                stages.demande + stages.devis + stages.travaux + stages.reception + stages.litige;
              return (
                <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                  <Info label={a.requests} value={String(activity.demandes.total)} />
                  <Info label={a.pending} value={String(activity.demandes.en_attente)} />
                  <Info label={a.accepted} value={String(activity.demandes.acceptees)} />
                  <Info label={a.refused} value={String(activity.demandes.refusees)} />
                  <Info label={a.expired} value={String(activity.demandes.expirees)} />
                  <Info
                    label={a.responseRate}
                    value={rates.response === null ? null : fr.review.percent(rates.response)}
                  />
                  <Info label={a.chantiers} value={String(ongoing)} />
                  <Info label={a.finished} value={String(stages.termine)} />
                  <Info label={a.reviews} value={String(activity.avis.publies)} />
                  <Info
                    label={a.average}
                    value={
                      activity.avis.note_moyenne === null
                        ? null
                        : fr.review.percent(activity.avis.note_moyenne)
                    }
                  />
                </dl>
              );
            })()}
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            <Link
              href={`/admin/personnes/${artisan.userId}` as Route}
              className="font-medium text-primary underline-offset-2 hover:underline"
            >
              {fr.admin.activity.account} →
            </Link>
            <Link
              href={`/admin/chantiers?q=${encodeURIComponent(name)}` as Route}
              className="font-medium text-primary underline-offset-2 hover:underline"
            >
              {fr.admin.activity.seeChantiers} →
            </Link>
          </div>
        </Section>
      </div>
      <div className="flex min-w-0 flex-col gap-6">
        {isAdmin && (
          <Section id="abonnement" title={t.subscription}>
            {subscription ? (
              <p>
                {[
                  subscription.planName ?? subscription.planCode ?? "—",
                  t.subscriptionStatus[subscription.status] ?? subscription.status,
                  subscription.status === "trialing" && subscription.trialEnd
                    ? t.trialUntil(day.format(new Date(subscription.trialEnd)))
                    : null,
                  subscription.cancelAtPeriodEnd && subscription.currentPeriodEnd
                    ? t.cancelAt(day.format(new Date(subscription.currentPeriodEnd)))
                    : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            ) : (
              <p className="text-muted-foreground">{t.noSubscription}</p>
            )}
            {starterMonth && (
              <p className="text-sm">
                {t.starterMonth(
                  starterMonth.applied_at ? day.format(new Date(starterMonth.applied_at)) : null,
                  day.format(new Date(starterMonth.created_at)),
                )}
              </p>
            )}
          </Section>
        )}

        <Section id="score" title={t.menaoScore.title}>
          {menaoScore && <MenaoScore score={menaoScore} />}
          <div className="flex flex-col gap-2 border-t border-border pt-4">
            <h3 className="font-medium">{t.menaoScore.googleTitle}</h3>
            <p className="text-sm text-muted-foreground">{t.menaoScore.googleIntro}</p>
            <p className="text-sm">
              {artisan.googleCheckedAt && artisan.googleRating !== null
                ? t.menaoScore.current(
                    artisan.googleRating.toLocaleString("fr-FR"),
                    artisan.googleReviewCount ?? 0,
                    formatDay(artisan.googleCheckedAt),
                  )
                : t.menaoScore.none}
            </p>
            {!readOnly && (
              <GoogleReviewsForm
                artisanId={artisan.id}
                current={
                  artisan.googleUrl && artisan.googleRating !== null && artisan.googleReviewCount
                    ? {
                        url: artisan.googleUrl,
                        rating: artisan.googleRating,
                        count: artisan.googleReviewCount,
                      }
                    : null
                }
              />
            )}
          </div>
        </Section>

        {isAdmin && (
          <Section id="parrainage" title={t.referral.title}>
            {referral && (
              <>
                <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                  <Info label={t.referral.code} value={referral.code ?? t.referral.noCode} />
                  {referral.link && <Info label={t.referral.link} value={referral.link} />}
                  <Info
                    label={t.referral.months}
                    value={t.referral.monthsValue(
                      referral.mois_poses,
                      referral.mois_en_attente,
                      referral.mois_annee,
                    )}
                  />
                  {referral.cadeau && (
                    <div className="flex flex-wrap gap-x-2">
                      <dt className="text-muted-foreground">{t.referral.gift} :</dt>
                      <dd className="font-medium">
                        {t.referral.giftValue(
                          fr.admin.referrals.gift[referral.cadeau.status],
                          referral.cadeau.item &&
                            fr.pro.hub.welcomeGift.summary(
                              fr.pro.hub.welcomeGift.items[referral.cadeau.item],
                              referral.cadeau.size,
                            ),
                        )}
                        {referral.cadeau.ticket_id && (
                          <>
                            {" · "}
                            <Link
                              href={`/admin/tickets/${referral.cadeau.ticket_id}` as Route}
                              className="font-medium text-primary underline-offset-2 hover:underline"
                            >
                              {t.referral.giftTicket}
                            </Link>
                          </>
                        )}
                      </dd>
                    </div>
                  )}
                </dl>
                <div className="flex flex-col gap-1 text-sm">
                  <h3 className="font-medium">{t.referral.referrer}</h3>
                  {referral.parrain ? (
                    <ReferralPerson person={referral.parrain} />
                  ) : (
                    <p className="text-muted-foreground">{t.referral.noReferrer}</p>
                  )}
                </div>
                <div className="flex flex-col gap-1 text-sm">
                  <h3 className="font-medium">{t.referral.referred(referral.filleuls.length)}</h3>
                  {referral.filleuls.length > 0 ? (
                    <ul className="flex flex-col gap-1">
                      {referral.filleuls.map((f) => (
                        <li key={f.id}>
                          <ReferralPerson person={f} />
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-muted-foreground">{t.referral.noReferred}</p>
                  )}
                </div>
              </>
            )}
            <Link
              href={"/admin/parrainages" as Route}
              className="text-sm font-medium text-primary underline-offset-2 hover:underline"
            >
              {t.referral.seeAll} →
            </Link>
          </Section>
        )}
      </div>
    </div>
  );
}

/** Onglet Compte (admin) : retrait des recherches, connexion, radiation (ADR 0285). */
export function AccountTab({ view }: { view: ArtisanView }) {
  const { artisan, account } = view;
  return (
    <div className="flex flex-col gap-6">
      {/* Deux actions aux noms clairs, côte à côte (ADR 0285). */}
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Section title={fr.admin.suspension.title}>
          <AccessEffect effect={fr.admin.suspension.effect} keeps={fr.admin.suspension.keeps} />
          <SuspensionForm
            artisanId={artisan.id}
            status={artisan.status}
            suspensionReason={artisan.suspensionReason}
          />
        </Section>
        <Section title={t.accountTitle}>
          <AccessEffect
            effect={fr.admin.accountActions.effect}
            keeps={fr.admin.accountActions.keeps}
          />
          {account ? (
            <AccountActions userId={artisan.userId} isArtisan suspended={account.banned} />
          ) : (
            <Alert tone="error">{fr.errors.generic}</Alert>
          )}
          <Link
            href={`/admin/personnes/${artisan.userId}` as Route}
            className="self-start text-sm font-semibold text-primary-strong underline-offset-2 hover:underline"
          >
            {t.openAccount} →
          </Link>
        </Section>
      </div>

      <Section title={fr.admin.radiation.title}>
        <RadiationForm
          artisanId={artisan.id}
          radiatedAt={artisan.radiatedAt}
          reason={artisan.radiationReason}
        />
      </Section>
    </div>
  );
}
