"use client";

import {
  artisanVisibility,
  chantiersByStage,
  requestRates,
  subscriptionGrantsAccess,
  territoryLabel,
  type SubscriptionStatus,
  type VisibilityCondition,
} from "@menao/core";
import { Check, X } from "lucide-react";
import type { Route } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  Facts,
  FicheColumns,
  Figures,
  Fold,
  Nothing,
  Section,
  Tag,
  type FicheTone,
} from "@/components/admin/fiche";
import { GoogleReviewsForm } from "@/components/admin/google-reviews-form";
import { ArtisanLeadTargetForm } from "@/components/admin/lead-target-forms";
import { PlanOption } from "@/components/admin/plan-option";
import { LeadAlertBadges, LeadBar, LeadStatusBadge } from "@/components/admin/lead-targets";
import { MenaoScore } from "@/components/artisan-profile/menao-score";
import { Alert } from "@/components/ui";
import { useTeamAccess } from "@/components/admin/team-access";
import { fr } from "@/i18n/fr";
import { formatDay, formatPhone } from "@/lib/format";
import { AccountActions } from "@/app/admin/(app)/personnes/[id]/account-actions";
import { RadiationForm } from "@/app/admin/(app)/artisans/[id]/radiation-form";
import { SuspensionForm } from "@/app/admin/(app)/artisans/[id]/suspension-form";
import {
  AccessEffect,
  LeadMonths,
  ReferralPerson,
  dateTime,
  day,
  type ArtisanView,
} from "./artisans-fiche-parts";

/** Onglets Entreprise, Activité et Compte de la fiche d'un artisan (ADR 0285, 0419, 0643). */

const t = fr.admin.detail;

/** État d'un abonnement : en ordre, en essai, à surveiller, arrêté. */
export const SUBSCRIPTION_TONES: Record<string, FicheTone> = {
  active: "ok",
  trialing: "blue",
  past_due: "late",
  unpaid: "late",
  incomplete: "soon",
  paused: "soon",
};

const CONDITIONS: readonly VisibilityCondition[] = ["validation", "abonnement", "paiements"];

/** Onglet Entreprise : ce que voient les clients, les métiers, l'identité et la visibilité. */
export function CompanyTab({
  view,
  label,
}: {
  view: ArtisanView;
  label: (ref: { code: string; label: string }[], code: string) => string;
}) {
  const { artisan, contact } = view;
  const company = fr.pro.onboarding.company;
  const visibility = artisanVisibility({
    status: artisan.status,
    subscriptionActive: subscriptionGrantsAccess(
      (view.subscription?.status as SubscriptionStatus | undefined) ?? null,
      view.subscription?.pastDueSince ?? null,
    ),
    connectChargesEnabled: artisan.connectChargesEnabled,
  });
  const zone =
    artisan.zoneMode === "rayon"
      ? t.zoneRayon(artisan.baseLabel, artisan.radiusKm)
      : artisan.zoneMode === "france"
        ? t.zoneFrance
        : artisan.zoneMode === "departements" || artisan.zoneMode === "regions"
          ? view.territories
              .map((code) => territoryLabel(artisan.zoneMode as "regions", code))
              .join(", ")
          : view.zones.join(", ");
  const checked = artisan.sireneCheckedAt && dateTime.format(new Date(artisan.sireneCheckedAt));

  return (
    <FicheColumns
      main={
        <>
          <Section
            id="profil"
            title={t.profile}
            aside={
              artisan.publicPageUrl && (
                <a
                  href={artisan.publicPageUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="ad-link"
                >
                  {t.publicProfile}
                </a>
              )
            }
          >
            {(view.avatarUrl || view.logoUrl) && (
              <div className="flex flex-wrap items-center gap-5">
                {view.avatarUrl && (
                  <Image
                    src={view.avatarUrl}
                    alt={fr.pro.onboarding.profile.avatarAlt}
                    width={96}
                    height={96}
                    className="size-20 rounded-full object-cover"
                  />
                )}
                {view.logoUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire, sans optimisation Vercel (spec §4.4)
                  <img
                    src={view.logoUrl}
                    alt={fr.documentLogo.alt(artisan.nomCommercial ?? artisan.raisonSociale ?? "")}
                    className="h-auto max-h-16 w-auto max-w-48 object-contain"
                  />
                )}
              </div>
            )}
            {artisan.presentation ? (
              <p className="max-w-3xl text-[1.0625rem] leading-relaxed whitespace-pre-line">
                {artisan.presentation}
              </p>
            ) : (
              <Nothing>{t.noPresentation}</Nothing>
            )}
            {view.photos.length > 0 && (
              <>
                <h3>{t.photos(view.photos.length)}</h3>
                <ul className="grid grid-cols-2 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]">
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
              </>
            )}
          </Section>

          <Section title={t.trades} object="casque">
            {view.trades.length > 0 && (
              <ul className="fi-tags">
                {view.trades.map((code) => (
                  <li key={code}>
                    <Tag tone="blue">{label(view.tradeRef, code)}</Tag>
                  </li>
                ))}
                {view.workTypes.map((code) => (
                  <li key={code}>
                    <Tag>{label(view.workTypeRef, code)}</Tag>
                  </li>
                ))}
              </ul>
            )}
            <Facts
              items={[
                {
                  label: t.experienceLabel,
                  value:
                    artisan.experienceYears === null
                      ? null
                      : t.experienceYears(artisan.experienceYears),
                },
                {
                  label: t.diplomaLabel,
                  value: artisan.diplomeMetier && fr.diplomesMetier[artisan.diplomeMetier],
                },
              ]}
            />
          </Section>

          <Section id="entreprise" title={t.identity} object="attestation">
            {artisan.apeEligible === false && (
              <p className="font-medium text-warning">{fr.admin.list.apeWarning}</p>
            )}
            <Facts
              items={[
                { label: company.raisonSociale, value: artisan.raisonSociale },
                { label: "SIRET", value: artisan.siret },
                {
                  label: company.formeJuridique,
                  value:
                    artisan.formeJuridiqueCode &&
                    (fr.formesJuridiques[artisan.formeJuridiqueCode] ?? artisan.formeJuridiqueCode),
                },
                { label: company.ape, value: artisan.apeCode },
                {
                  label: company.address,
                  value: [artisan.adresseLigne, artisan.adresseCodePostal, artisan.adresseCommune]
                    .filter(Boolean)
                    .join(" "),
                },
                { label: t.tva, value: artisan.assujettiTva ? artisan.tvaIntracom : t.tvaNo },
                {
                  label: "INSEE",
                  value:
                    checked &&
                    (artisan.sireneActive ? t.inseeActive(checked) : t.inseeClosed(checked)),
                },
              ]}
            />
          </Section>
        </>
      }
      aside={
        <>
          <Section
            title={t.visibility}
            aside={
              <Tag tone={visibility.visible ? "ok" : "soon"}>
                {visibility.visible ? t.visibleTag : t.hiddenTag}
              </Tag>
            }
          >
            <ul className="flex flex-col gap-2.5">
              {CONDITIONS.map((condition) => {
                const ok = !visibility.missing.includes(condition);
                return (
                  <li key={condition} className="flex items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="ad-mark"
                      data-tone={ok ? undefined : "soon"}
                    >
                      {ok ? <Check className="size-4" /> : <X className="size-4" />}
                    </span>
                    <span className={ok ? "font-medium" : "font-medium text-warning"}>
                      {t.conditions[condition]}
                      <span className="sr-only">{ok ? "" : ` : ${fr.admin.followUp.none}`}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <Facts
              items={[
                {
                  label: t.payouts,
                  value: artisan.connectPayoutsEnabled ? t.payoutsOn : t.payoutsOff,
                },
                { label: t.publicPage.googleLabel, value: t.publicPage.google(artisan.indexable) },
                {
                  label: t.publicPage.link,
                  value: artisan.publicPageUrl
                    ? artisan.publicPageUrl.replace(/^https?:\/\//, "")
                    : t.publicPage.none,
                },
              ]}
            />
          </Section>

          <Section
            title={t.contact}
            object="telephone"
            aside={
              contact?.phone && (
                <a href={`tel:${contact.phone}`} className="ad-btn">
                  {fr.admin.fiche.call}
                </a>
              )
            }
          >
            <Facts
              items={[
                { label: fr.signUp.firstName, value: contact?.firstName },
                { label: fr.signUp.lastName, value: contact?.lastName },
                { label: t.phone, value: contact?.phone ? formatPhone(contact.phone) : null },
              ]}
            />
          </Section>

          <Section title={t.zone} object="carte_routiere">
            <p className="text-[1.0625rem] font-medium">{zone || "—"}</p>
          </Section>
        </>
      }
    />
  );
}

/** Onglet Activité : les chiffres, l'objectif du mois, le score, l'abonnement et le parrainage. */
export function ActivityTab({ view, name }: { view: ArtisanView; name: string }) {
  const { artisan, lead, activity, referral, menaoScore, starterMonth } = view;
  const subscription = view.subscription;
  const { sees, acts, access } = useTeamAccess();
  const leads = fr.admin.leads;
  return (
    <div className="fi-stack">
      <Activity activity={activity} />
      <FicheColumns
        main={
          <>
            <Section
              id="objectif"
              title={leads.detail.title}
              object="cible"
              aside={
                <Link href={"/admin/objectifs" as Route} className="ad-link">
                  {leads.detail.seeAll}
                </Link>
              }
            >
              {lead ? (
                <>
                  <div className="grid items-end gap-x-10 gap-y-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
                    <div className="flex flex-col gap-3">
                      <h3>{leads.detail.thisMonth}</h3>
                      <LeadBar progress={lead.progress} direct={lead.direct} />
                      <div className="flex flex-wrap gap-1.5">
                        <LeadStatusBadge status={lead.progress.status} />
                        <LeadAlertBadges alerts={lead.alerts} />
                      </div>
                    </div>
                    <LeadMonths history={lead.history} />
                  </div>
                  <p className="text-label">
                    {lead.cause === "peu_choisi"
                      ? leads.causes.peu_choisi(lead.searches)
                      : lead.cause
                        ? leads.causes[lead.cause]
                        : leads.searches(lead.searches)}
                  </p>
                </>
              ) : (
                <Nothing>{t.notTracked}</Nothing>
              )}
              {view.leadDefaultTarget !== null && acts("artisans", "croissance") && (
                <Fold label={t.changeTarget}>
                  <ArtisanLeadTargetForm
                    artisanId={artisan.id}
                    target={view.ownLeadTarget}
                    defaultTarget={view.leadDefaultTarget}
                  />
                </Fold>
              )}
            </Section>

            <Section id="score" title={t.menaoScore.title} object="etoile">
              {menaoScore && <MenaoScore score={menaoScore} />}
              <div className="flex flex-col gap-3 border-t border-border pt-4">
                <h3>{t.menaoScore.googleTitle}</h3>
                <p className="text-label">
                  {artisan.googleCheckedAt && artisan.googleRating !== null
                    ? t.menaoScore.current(
                        artisan.googleRating.toLocaleString("fr-FR"),
                        artisan.googleReviewCount ?? 0,
                        formatDay(artisan.googleCheckedAt),
                      )
                    : t.menaoScore.none}
                </p>
                {acts("reglages") && (
                  <Fold label={t.googleEdit}>
                    <p className="mb-3 text-label">{t.menaoScore.googleIntro}</p>
                    <GoogleReviewsForm
                      artisanId={artisan.id}
                      current={
                        artisan.googleUrl &&
                        artisan.googleRating !== null &&
                        artisan.googleReviewCount
                          ? {
                              url: artisan.googleUrl,
                              rating: artisan.googleRating,
                              count: artisan.googleReviewCount,
                            }
                          : null
                      }
                    />
                  </Fold>
                )}
              </div>
            </Section>
          </>
        }
        aside={
          <>
            <Section
              id="abonnement"
              title={t.subscription}
              object="cartes"
              aside={
                subscription && (
                  <Tag tone={SUBSCRIPTION_TONES[subscription.status]}>
                    {t.subscriptionStatus[subscription.status] ?? subscription.status}
                  </Tag>
                )
              }
              note={
                starterMonth &&
                t.starterMonth(
                  starterMonth.applied_at ? day.format(new Date(starterMonth.applied_at)) : null,
                  day.format(new Date(starterMonth.created_at)),
                )
              }
            >
              {subscription ? (
                <Facts
                  items={[
                    {
                      label: t.formula,
                      value: subscription.planName ?? subscription.planCode ?? "—",
                    },
                    ...(subscription.status === "trialing" && subscription.trialEnd
                      ? [
                          {
                            label: t.trialEnds,
                            value: day.format(new Date(subscription.trialEnd)),
                          },
                        ]
                      : []),
                    ...(subscription.currentPeriodEnd &&
                    (subscription.cancelAtPeriodEnd || subscription.status === "active")
                      ? [
                          {
                            label: subscription.cancelAtPeriodEnd ? t.stopsOn : t.nextPeriod,
                            value: day.format(new Date(subscription.currentPeriodEnd)),
                          },
                        ]
                      : []),
                  ]}
                />
              ) : (
                <Nothing>{t.noSubscription}</Nothing>
              )}
              {subscription?.planOption && (
                <PlanOption
                  artisanId={artisan.id}
                  option={subscription.planOption}
                  canChange={access.role === "admin"}
                />
              )}
            </Section>

            {sees("clients") && (
              <Section title={fr.admin.activity.chantiersTitle} object="cles">
                <div className="ad-acts">
                  <Link
                    href={`/admin/chantiers?q=${encodeURIComponent(name)}` as Route}
                    className="ad-btn"
                  >
                    {fr.admin.activity.seeChantiers}
                  </Link>
                  <Link href={`/admin/personnes/${artisan.userId}` as Route} className="ad-btn">
                    {fr.admin.activity.account}
                  </Link>
                </div>
              </Section>
            )}

            <Section
              id="parrainage"
              title={t.referral.title}
              object="megaphone"
              aside={
                sees("commerciaux") && (
                  <Link href={"/admin/parrainages" as Route} className="ad-link">
                    {t.referral.seeAll}
                  </Link>
                )
              }
            >
              {referral && (
                <>
                  <Facts
                    items={[
                      { label: t.referral.code, value: referral.code ?? t.referral.noCode },
                      ...(referral.link ? [{ label: t.referral.link, value: referral.link }] : []),
                      {
                        label: t.referral.months,
                        value: t.referral.monthsValue(
                          referral.mois_poses,
                          referral.mois_en_attente,
                          referral.mois_annee,
                        ),
                      },
                      ...(referral.cadeau
                        ? [
                            {
                              label: t.referral.gift,
                              value: (
                                <>
                                  {t.referral.giftValue(
                                    fr.admin.referrals.gift[referral.cadeau.status],
                                    referral.cadeau.item &&
                                      fr.pro.hub.welcomeGift.summary(
                                        fr.pro.hub.welcomeGift.items[referral.cadeau.item],
                                        referral.cadeau.size,
                                      ),
                                  )}
                                  {referral.cadeau.ticket_id && (
                                    <Link
                                      href={`/admin/tickets/${referral.cadeau.ticket_id}` as Route}
                                      className="block font-semibold text-primary-strong underline-offset-2 hover:underline"
                                    >
                                      {t.referral.giftTicket}
                                    </Link>
                                  )}
                                </>
                              ),
                            },
                          ]
                        : []),
                    ]}
                  />
                  <div className="flex flex-col gap-1 border-t border-border pt-4">
                    <h3>{t.referral.referrer}</h3>
                    {referral.parrain ? (
                      <ReferralPerson person={referral.parrain} />
                    ) : (
                      <Nothing>{t.referral.noReferrer}</Nothing>
                    )}
                  </div>
                  <div className="flex flex-col gap-1">
                    <h3>{t.referral.referred(referral.filleuls.length)}</h3>
                    {referral.filleuls.length > 0 ? (
                      <ul className="flex flex-col gap-2">
                        {referral.filleuls.map((f) => (
                          <li key={f.id}>
                            <ReferralPerson person={f} />
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <Nothing>{t.referral.noReferred}</Nothing>
                    )}
                  </div>
                </>
              )}
            </Section>
          </>
        }
      />
    </div>
  );
}

/** Les chiffres depuis l'inscription, et ce que sont devenues les demandes reçues. */
function Activity({ activity }: { activity: ArtisanView["activity"] }) {
  const a = fr.admin.activity;
  if (!activity) return null;
  const d = activity.demandes;
  const rates = requestRates({ accepted: d.acceptees, refused: d.refusees, expired: d.expirees });
  const stages = chantiersByStage(activity.chantiers);
  const ongoing = stages.demande + stages.devis + stages.travaux + stages.reception + stages.litige;
  const outcomes = [
    { label: a.accepted, value: d.acceptees, fill: "ok" },
    { label: a.pending, value: d.en_attente, fill: "blue" },
    { label: a.refused, value: d.refusees, fill: "soon" },
    { label: a.expired, value: d.expirees, fill: "late" },
  ];
  return (
    <section id="activite" aria-label={a.title} className="fi-stack">
      <Figures
        label={a.title}
        items={[
          {
            label: a.requests,
            value: d.total,
            hint: d.en_attente > 0 && t.pendingHint(d.en_attente),
          },
          {
            label: a.accepted,
            value: d.acceptees,
            hint: rates.response !== null && t.responseHint(fr.review.percent(rates.response)),
          },
          { label: a.chantiers, value: ongoing, hint: t.finishedHint(stages.termine) },
          {
            label: a.reviews,
            value: activity.avis.publies,
            hint:
              activity.avis.note_moyenne !== null &&
              t.averageHint(fr.review.percent(activity.avis.note_moyenne)),
          },
        ]}
      />
      {d.total > 0 && (
        <div className="ad-card fi-card">
          <h2 className="text-[1.25rem] font-bold tracking-tight">{t.requestsOutcome}</h2>
          <div aria-hidden="true" className="fi-split">
            {outcomes
              .filter((o) => o.value > 0)
              .map((o) => (
                <i key={o.label} data-fill={o.fill} style={{ flexGrow: o.value }} />
              ))}
          </div>
          <dl className="fi-key">
            {outcomes.map((o) => (
              <div key={o.label}>
                <dt>
                  <i aria-hidden="true" data-fill={o.fill} />
                  {o.label}
                </dt>
                <dd>{o.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </section>
  );
}

/** Onglet Compte, chaque action selon son droit : retrait des recherches, connexion, radiation (ADR 0285). */
export function AccountTab({ view }: { view: ArtisanView }) {
  const { artisan, account } = view;
  const { acts } = useTeamAccess();
  const withdrawn = artisan.status === "suspendu";
  return (
    <div className="fi-stack">
      {/* Deux gestes aux noms clairs, côte à côte (ADR 0285) : leur état d'abord, le motif ensuite. */}
      <div className="fi-half">
        {acts("retrait") && (
          <Section
            title={fr.admin.suspension.title}
            object="planchette"
            aside={
              artisan.status === "valide" || withdrawn ? (
                <Tag tone={withdrawn ? "late" : "ok"}>
                  {withdrawn ? t.accessTags.withdrawn : t.accessTags.visible}
                </Tag>
              ) : null
            }
          >
            <AccessEffect effect={fr.admin.suspension.effect} keeps={fr.admin.suspension.keeps} />
            <SuspensionForm
              artisanId={artisan.id}
              status={artisan.status}
              suspensionReason={artisan.suspensionReason}
            />
          </Section>
        )}
        {acts("comptes") && (
          <Section
            title={t.accountTitle}
            object="cles"
            aside={
              account && (
                <Tag tone={account.banned ? "late" : "ok"}>
                  {account.banned ? t.accessTags.blocked : t.accessTags.open}
                </Tag>
              )
            }
          >
            <AccessEffect
              effect={fr.admin.accountActions.effect}
              keeps={fr.admin.accountActions.keeps}
            />
            {account ? (
              <AccountActions
                userId={artisan.userId}
                isArtisan
                suspended={account.banned}
                part="access"
              />
            ) : (
              <Alert tone="error">{fr.errors.generic}</Alert>
            )}
          </Section>
        )}
        {acts("comptes") && account && (
          <Section
            title={t.toolsTitle}
            object="carnet"
            aside={
              <Link href={`/admin/personnes/${artisan.userId}` as Route} className="ad-link">
                {t.openAccountShort}
              </Link>
            }
          >
            <AccountActions
              userId={artisan.userId}
              isArtisan
              suspended={account.banned}
              part="tools"
            />
          </Section>
        )}
        {acts("retrait") && (
          <Section title={fr.admin.radiation.title} object="corbeille">
            {artisan.radiatedAt ? (
              <RadiationForm
                artisanId={artisan.id}
                radiatedAt={artisan.radiatedAt}
                reason={artisan.radiationReason}
              />
            ) : (
              <>
                <p className="text-label">{fr.admin.radiation.intro}</p>
                <Fold label={t.radiateOpen} danger>
                  <RadiationForm artisanId={artisan.id} radiatedAt={null} reason={null} />
                </Fold>
              </>
            )}
          </Section>
        )}
      </div>
    </div>
  );
}
