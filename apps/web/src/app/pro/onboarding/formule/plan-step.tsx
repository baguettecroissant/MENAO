import {
  annualPriceCents,
  parseAiAgents,
  parseClientReminders,
  parseLaunchOffer,
  planChoiceOpen,
  planMonthlyRequests,
  strikePriceCents,
} from "@menao/core";
import { secondYearPriceCents } from "@menao/documents";
import Link from "next/link";
import {
  AiAgentsCard,
  QuestionsCard,
  RecentCallsCard,
  SecretaryLinkCard,
  VoiceMinutesCard,
} from "@/components/pro/ai-agents-card";
import { ClientRemindersCard } from "@/components/pro/client-reminders-card";
import { HelpVideo } from "@/components/pro/help-video";
import { Alert, Card, StatusBadge, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { getOnboardingContext } from "@/lib/artisan/context";
import { stepHref } from "@/lib/artisan/settings-paths";
import { readYearlyChoice } from "@/lib/artisan/plan-rhythm";
import { civilDay as civil, subscriptionStatus } from "@/lib/artisan/plan-status";
import { SubscriptionActivation } from "./activation";
import { CheckoutHead } from "./checkout-head";
import { FreeMonthsBanner } from "./free-months";
import { ManageSubscription, PlanCheckout } from "./plan-forms";
import { PaymentsSoonCard } from "@/components/site/launch-notice";
import { getFreeMonthsCalendar, paymentsOpen } from "@/lib/launch";
import type { AnyRoute } from "@/lib/route";
import { loadPlanGains } from "@/lib/site/pro-plans";

const t = fr.pro.onboarding.plans;
const day = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });
const euros = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/**
 * Étape 7 — formule et abonnement (Stripe Billing, web uniquement) : abonnement d'un an payé chaque
 * mois ou d'avance (ADR 0200, ADR 0383). Une fois souscrit, « Ma formule » montre les dates qui
 * comptent et le lien pour arrêter, dans MENAO. Artisan validé (`settings`) : page « Ma formule »
 * de « Mon entreprise » (F-332, ADR 0515).
 */
export async function PlanStep({
  params,
  settings,
}: {
  params: Record<string, string | string[] | undefined>;
  settings: boolean;
}) {
  const { supabase, artisan, subscription, snapshot, demo } = await getOnboardingContext();
  const { data: plans } = await supabase
    .from("plans")
    .select(
      "code, nom, accroche, prix_mensuel_ht_centimes, prix_reference_ht_centimes, avantages, ouverte, recommandee, limites",
    )
    .order("ordre");

  // Avant la validation : la formule se choisit et se paie déjà (ADR 0353, ADR 0370), rien n'est
  // prélevé pendant l'essai.
  const choosing = planChoiceOpen(artisan.status) && !subscription;
  if (artisan.status !== "valide" && !choosing && !subscription) {
    return (
      <Card>
        <p>{t.notValidated}</p>
      </Card>
    );
  }

  if (subscription) {
    const plan = plans?.find((p) => p.code === subscription.plan_code);
    const [{ data: agents }, { data: menaoInvoices }, { data: contract }] = await Promise.all([
      supabase.rpc("my_ai_agents"),
      // Factures de MENAO (lot F, ADR 0507) : les siennes seulement (politique de lecture).
      supabase
        .from("menao_invoices_out")
        .select("id, kind, numero, issued_on, total_ttc_cents, state")
        .eq("artisan_id", artisan.id)
        .order("issued_on", { ascending: false })
        .limit(6),
      // Contrat signé à la souscription (F-337, ADR 0520).
      supabase
        .from("subscription_contracts")
        .select("signed_at")
        .eq("artisan_id", artisan.id)
        .eq("status", "signe")
        .maybeSingle(),
    ]);
    const agentsState = parseAiAgents(agents);
    // Recharges de minutes (ADR 0233) : offre et prochaine échéance.
    const { data: topUps } = agentsState.agents.topUps
      ? await supabase.rpc("my_voice_topups")
      : { data: null };
    const topUpData = (topUps ?? null) as {
      prochaine_echeance?: string | null;
      offres?: {
        code: string;
        minutes: number;
        prix_ht_centimes: number;
        validite_mois: number;
      }[];
    } | null;
    const firstOffer = topUpData?.offres?.[0];
    // Rappels aux clients par SMS (ADR 0239), si inclus.
    const { data: reminders } =
      agentsState.agents.reminders !== "non"
        ? await supabase.rpc("my_client_reminders")
        : { data: null };
    const remindersState = reminders ? parseClientReminders(reminders) : null;
    // État et dates d'engagement (ADR 0383), partagés avec « Mon entreprise » (ADR 0447).
    const { status, term, label } = subscriptionStatus(subscription);
    const termRows: [string, string][] =
      term.phase === "awaitingGoLive"
        ? [[t.term.engagementRow, t.term.awaitingEngagement]]
        : term.phase === "trial"
          ? [
              [t.term.firstPaymentRow, civil(term.firstPaymentDay)],
              [
                t.term.engagementRow,
                t.term.fromTo(civil(term.firstPaymentDay), civil(term.termLastDay)),
              ],
              [t.term.renounceRow, t.term.before(civil(term.firstPaymentDay))],
            ]
          : term.phase === "engaged"
            ? [
                [t.term.engagementRow, t.term.until(civil(term.termLastDay))],
                [t.term.renewalRow, t.term.renewalOn(civil(term.renewal))],
                [t.term.stopRow, t.term.stopBy(civil(term.cancelDeadline))],
              ]
            : term.phase === "stopping"
              ? [[t.term.stoppingRow, t.term.stoppingOn(civil(term.stopLastDay))]]
              : [];
    const canStop =
      term.phase !== "stopping" &&
      ["trialing", "active", "past_due"].includes(subscription.status) &&
      !subscription.cancel_at_period_end &&
      !subscription.cancel_at;
    const healthy = snapshot.subscriptionActive && status !== "past_due";
    const monthlyCents = plan?.prix_mensuel_ht_centimes ?? null;
    // Refonte « Nette » (lot 46, ADR 0315) : la formule et ses agents à gauche, les minutes de
    // voix, les derniers appels et la secrétaire à droite.
    // Pendant l'inscription (`settings` faux) : l'abonnement et la suite, rien d'autre. Agents, rappels,
    // minutes et factures attendent « Mon entreprise » (F-380).
    return (
      <div
        className={`grid items-start gap-6 ${settings ? "lg:grid-cols-[minmax(0,1fr)_23.75rem]" : ""}`}
      >
        <div className="flex min-w-0 flex-col gap-4">
          {params.arret === "ok" && <Alert tone="success">{t.term.stopped}</Alert>}
          {params.paiement === "ok" && healthy && <Alert tone="success">{t.free.savedDone}</Alert>}
          <Card className="flex flex-col gap-3">
            <section aria-labelledby="abonnement" className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-1.5">
                  <span
                    aria-hidden="true"
                    className="text-[0.8125rem] font-semibold tracking-[0.04em] text-muted-foreground uppercase"
                  >
                    {t.current}
                  </span>
                  <h2
                    id="abonnement"
                    className="font-display text-[1.875rem] leading-none font-bold tracking-tight"
                  >
                    <span className="sr-only">{t.current} : </span>
                    {plan?.nom ?? "—"}
                  </h2>
                </div>
                <StatusBadge tone={healthy ? "success" : "danger"}>
                  {t.statusShort[status] ?? t.statusShort.other}
                </StatusBadge>
              </div>
              <dl className="flex flex-col text-[0.90625rem]">
                <div className="flex justify-between gap-3 border-t border-border py-2.5">
                  <dt className="text-muted-foreground">{t.statusRow}</dt>
                  <dd className={`text-right font-semibold ${healthy ? "" : "text-danger"}`}>
                    <span role="status">{label}</span>
                  </dd>
                </div>
                {monthlyCents !== null && (
                  <div className="flex justify-between gap-3 border-t border-border py-2.5">
                    <dt className="text-muted-foreground">{t.paymentRow}</dt>
                    <dd className="text-right font-semibold">
                      {subscription.periodicite === "annuel"
                        ? t.paymentYearly(euros.format(annualPriceCents(monthlyCents) / 100))
                        : t.paymentMonthly(euros.format(monthlyCents / 100))}
                    </dd>
                  </div>
                )}
                {termRows.map(([dt, dd]) => (
                  <div
                    key={dt}
                    className="flex justify-between gap-3 border-t border-border py-2.5"
                  >
                    <dt className="text-muted-foreground">{dt}</dt>
                    <dd className="text-right font-semibold">{dd}</dd>
                  </div>
                ))}
              </dl>
              {term.phase === "legacy" &&
                subscription.periodicite === "annuel" &&
                (status === "trialing" && subscription.trial_end ? (
                  <p className="text-sm text-muted-foreground">
                    {t.yearlyTrial(day.format(new Date(subscription.trial_end)))}
                  </p>
                ) : status === "active" &&
                  subscription.current_period_end &&
                  !subscription.cancel_at_period_end ? (
                  <p className="text-sm text-muted-foreground">
                    {t.yearlyActive(day.format(new Date(subscription.current_period_end)))}
                  </p>
                ) : null)}
              {term.phase === "legacy" &&
                subscription.cancel_at_period_end &&
                subscription.current_period_end && (
                  <p className="text-sm text-muted-foreground">
                    {t.cancelAtPeriodEnd(day.format(new Date(subscription.current_period_end)))}
                  </p>
                )}
              {/* Espace de facturation Stripe fermé jusqu'au lancement (ADR 0387). */}
              {paymentsOpen && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                  <ManageSubscription />
                  <p className="min-w-52 flex-1 text-[0.8125rem] text-muted-foreground">
                    {t.manageHint}
                  </p>
                </div>
              )}
              {contract?.signed_at && (
                <Link
                  href={"/pro/contrat?signe=1" as AnyRoute}
                  prefetch={false}
                  target="_blank"
                  className={`self-start rounded-sm text-sm font-semibold text-primary-strong underline ${focusRing}`}
                >
                  {t.contract.manageLink(day.format(new Date(contract.signed_at)))}
                </Link>
              )}
              {canStop && (
                <Link
                  href={stepHref("formule", settings, "/arreter")}
                  className={`self-start rounded-sm text-sm font-semibold text-muted-foreground underline hover:text-foreground ${focusRing}`}
                >
                  {t.term.stopLink}
                </Link>
              )}
            </section>
          </Card>
          {settings && (
            <AiAgentsCard
              state={agentsState}
              planName={snapshot.subscriptionActive ? (plan?.nom ?? null) : null}
            />
          )}
          {settings && remindersState?.included && <ClientRemindersCard state={remindersState} />}
          {settings && menaoInvoices && menaoInvoices.length > 0 && (
            <Card className="flex flex-col gap-3">
              <h2 className="text-lg font-semibold">{t.menaoInvoices.title}</h2>
              <ul className="flex flex-col text-[0.90625rem]">
                {menaoInvoices.map((inv) => (
                  <li
                    key={inv.id}
                    className="flex items-center justify-between gap-3 border-t border-border py-2.5"
                  >
                    <span className="min-w-0">
                      <span className="font-semibold">{inv.numero}</span>
                      {inv.kind === "avoir" && (
                        <span className="ml-2 text-xs text-muted-foreground">
                          {t.menaoInvoices.creditNote}
                        </span>
                      )}
                      <span className="block text-[0.8125rem] text-muted-foreground">
                        {day.format(new Date(`${inv.issued_on}T12:00:00Z`))} ·{" "}
                        {t.menaoInvoices.states[inv.state] ?? t.menaoInvoices.sent}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold tabular-nums">
                      {new Intl.NumberFormat("fr-FR", {
                        style: "currency",
                        currency: "EUR",
                      }).format(((inv.kind === "avoir" ? -1 : 1) * inv.total_ttc_cents) / 100)}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-[0.8125rem] text-muted-foreground">{t.menaoInvoices.hint}</p>
            </Card>
          )}
        </div>
        {settings && (
          <div className="flex flex-col gap-4">
            <QuestionsCard state={agentsState} />
            <VoiceMinutesCard
              state={agentsState}
              topUp={
                // Recharges fermées jusqu'au lancement (ADR 0387).
                topUpData && paymentsOpen
                  ? {
                      offer: firstOffer
                        ? {
                            code: firstOffer.code,
                            minutes: firstOffer.minutes,
                            priceCents: firstOffer.prix_ht_centimes,
                            months: firstOffer.validite_mois,
                          }
                        : null,
                      nextExpiry: topUpData.prochaine_echeance ?? null,
                    }
                  : null
              }
              topUpDone={params.recharge === "ok"}
            />
            <RecentCallsCard state={agentsState} />
            {/* Secrétaire dédiée : sa propre rubrique dans le menu (ADR 0244). */}
            {agentsState.agents.secretary && <SecretaryLinkCard />}
          </div>
        )}
      </div>
    );
  }

  // Formule et carte fermées jusqu'au lancement (ADR 0387).
  if (!paymentsOpen) return <PaymentsSoonCard />;

  // Moyen de paiement enregistré : l'abonnement est créé dans les secondes qui suivent (F-336).
  if (params.paiement === "ok") return <SubscriptionActivation />;

  const openPlans = (plans ?? []).filter((p) => p.ouverte);
  // Offre de lancement (ADR 0431) : prix de référence barré tant qu'il reste des places.
  const [{ data: launchOffer }, calendar, yearly, gains] = await Promise.all([
    supabase.rpc("launch_offer"),
    getFreeMonthsCalendar(),
    // Rythme retenu sur « Voici vos tarifs » (F-503).
    demo ? demo.period === "annuel" : readYearlyChoice(),
    loadPlanGains(openPlans.map((p) => p.code)),
  ]);
  const offer = parseLaunchOffer(launchOffer);
  const kept = openPlans.some((p) => p.code === artisan.plan_choisi);
  const chosenCode = kept
    ? artisan.plan_choisi
    : (openPlans.find((p) => p.recommandee)?.code ?? null);
  // Formule déjà choisie avec les tarifs (F-507) : résumée, l'écran passe au règlement.
  const picked = choosing && kept;
  return (
    <div className="flex flex-col gap-6">
      {/* Vidéos de l'inscription (ADR 0524) : jamais dans « Mon entreprise ». */}
      <CheckoutHead
        current={1}
        video={settings ? null : "v12-formule"}
        videoFirst={!picked}
        videoWide={picked}
      >
        <p className="max-w-3xl text-label">
          {picked ? t.choice.picked : choosing ? t.choice.intro : t.intro}
        </p>
      </CheckoutHead>
      <FreeMonthsBanner opening={calendar?.opening ?? null} compact={picked} />
      {/* Formule et moyen de paiement, avec l'engagement d'un an (ADR 0383, ADR 0519). */}
      <PlanCheckout
        plans={openPlans.map((p) => ({
          code: p.code,
          nom: p.nom,
          accroche: p.accroche,
          monthlyCents: p.prix_mensuel_ht_centimes,
          secondYearCents: secondYearPriceCents(
            p.prix_mensuel_ht_centimes,
            p.prix_reference_ht_centimes,
          ),
          strikeCents: strikePriceCents(
            p.prix_mensuel_ht_centimes,
            p.prix_reference_ht_centimes,
            offer,
          ),
          featured: p.recommandee,
          requests: planMonthlyRequests(p.limites),
          contents: gains[p.code] ?? null,
        }))}
        defaultCode={chosenCode}
        defaultYearly={yearly}
        picked={picked}
        offerPlaces={offer?.places ?? null}
        calendar={calendar}
      />
      <p className="text-sm text-muted-foreground">{t.vatNote}</p>
      {picked && !settings && (
        <div className="lg:hidden">
          <HelpVideo id="v12-formule" />
        </div>
      )}
    </div>
  );
}
