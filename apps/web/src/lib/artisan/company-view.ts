import "server-only";
import {
  type AccountantPeriod,
  DEFAULT_DEPOSIT_PERCENT,
  FORMES_JURIDIQUES,
  isIndividualEntrepreneur,
  isVatRegime,
  companyDocumentLines,
  daysUntil,
  documentsToRenew,
  parseEInvoiceConnection,
  parseAiAgents,
  parseTeam,
  profileHubStatuses,
  suggestedVatRegime,
  teamCan,
  townOfAddress,
  voiceGauge,
} from "@menao/core";
import { parseWelcomeGift } from "@menao/validation";
import type { CompanyData } from "@/components/pro/company-view";
import { fr } from "@/i18n/fr";
import { documentLogoUrl } from "@/lib/documents/logo";
import { formatDay } from "@/lib/format";
import { getOnboardingContext } from "./context";
import { subscriptionStatus } from "./plan-status";
import { hubStatusTexts } from "./profile-hub";
import { requireProSpace } from "./space";

const t = fr.pro.company;

/** « Plombier, carreleur » : la suite sans majuscule. */
function tradeList(labels: readonly string[]): string | null {
  return (
    labels.map((label, i) => (i === 0 ? label : label.toLocaleLowerCase("fr-FR"))).join(", ") ||
    null
  );
}

/** « Chaque mois · compta@cabinet.fr », ou ce qui manque. */
function accountantSummary(
  settings: { enabled: boolean; email: string; period: AccountantPeriod } | null,
): string {
  if (!settings) return t.money.accountantOff;
  if (!settings.enabled) return t.money.accountantPaused;
  return `${fr.pro.accountant.periods[settings.period].label} · ${settings.email}`;
}

export type CompanyView = { kind: "company"; company: CompanyData };

/**
 * « Mon entreprise » (lot 104, ADR 0447), à la place de « Mon profil » : identité de
 * l'entreprise, activité, dossier, paiements, formule et équipe. Chaque carte selon la place
 * dans l'équipe (ADR 0241). Lu au premier affichage et à chaque relecture (ADR 0413).
 */
export async function loadCompanyView(): Promise<CompanyView> {
  const space = await requireProSpace();
  const can = (permission: Parameters<typeof teamCan>[1]) =>
    teamCan(space.teamPosition, permission);
  const ctx = await getOnboardingContext(true);
  const { artisan, snapshot, subscription } = ctx;
  const showPlan = can("subscription");
  const patron = space.teamPosition === "patron";
  const storefront = can("storefront");
  const [
    logoUrl,
    { data: teamData },
    { data: giftData },
    { data: plan },
    { data: agents },
    { data: bank },
    { data: einvoice },
    { data: trades },
    { data: accountant },
  ] = await Promise.all([
    documentLogoUrl(space.supabase, artisan.logo_path),
    can("team") ? space.supabase.rpc("my_team") : Promise.resolve({ data: null }),
    // Cadeau de bienvenue du filleul (ADR 0154), en haut de la page comme avant.
    space.teamPosition === "patron"
      ? space.supabase.rpc("my_welcome_gift")
      : Promise.resolve({ data: null }),
    showPlan && subscription?.plan_code
      ? space.supabase.from("plans").select("nom").eq("code", subscription.plan_code).maybeSingle()
      : Promise.resolve({ data: null }),
    showPlan && subscription ? space.supabase.rpc("my_ai_agents") : Promise.resolve({ data: null }),
    // IBAN facultatif (lot 113, ADR 0491) : lu par le responsable seul (RLS).
    patron
      ? space.supabase
          .from("artisan_bank_details")
          .select("iban")
          .eq("artisan_id", artisan.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    // Facture électronique (lot 120, ADR 0504) : null pour l'équipe (la base le décide aussi).
    patron ? space.supabase.rpc("my_einvoice_connection") : Promise.resolve({ data: null }),
    // Résumés des lignes (F-454, ADR 0616) : noms des métiers, rythme de l'envoi au comptable.
    storefront && ctx.tradeCodes.length > 0
      ? space.supabase.from("trades").select("label").in("code", ctx.tradeCodes).order("sort_order")
      : Promise.resolve({ data: null }),
    can("accounting")
      ? space.supabase
          .from("accountant_settings")
          .select("enabled, email, period")
          .eq("artisan_id", artisan.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const now = new Date();
  const validated = artisan.status === "valide" || artisan.status === "suspendu";
  const statuses = hubStatusTexts(
    profileHubStatuses({
      snapshot,
      validated,
      documents: ctx.documents,
      photoCount: 0,
      reviewsToAnswer: 0,
      reviewCount: 0,
      level: null,
      hasRge: false,
      paused: space.paused,
      availableFrom: space.availableFrom,
      absentUntil: space.availability.kind === "conges" ? space.availability.until : null,
      today: space.today,
    }),
  );
  const documents = companyDocumentLines(ctx.documents, {
    decennaleExempt: snapshot.decennaleExempt,
    registryVerified: snapshot.siretVerified && snapshot.sireneActive,
    today: now,
  });
  // Une seule alerte à la fois : le premier document surveillé qui arrive à échéance.
  const renewType = can("dossier") ? documentsToRenew(ctx.documents, now)[0] : undefined;
  const renewDoc = renewType
    ? ctx.documents.find((d) => d.type === renewType && d.status === "valide" && d.date_fin)
    : undefined;
  // Logiciel seul (F-515) : un compte, aucune demande ; ni zone, ni charte, ni équipe à gérer.
  const software = space.software;
  const team = software ? null : parseTeam(teamData);
  const state = subscription ? subscriptionStatus(subscription, now) : null;
  const gauge = agents ? voiceGauge(parseAiAgents(agents)) : null;
  const name =
    artisan.nom_commercial ||
    artisan.raison_sociale ||
    [space.firstName, space.lastName].filter(Boolean).join(" ") ||
    "";

  return {
    kind: "company",
    company: {
      name,
      // Gérant : la personne connectée seulement si c'est le patron. Un membre de l'équipe ne voit
      // jamais son propre nom présenté comme celui du gérant (F-267).
      owner:
        space.teamPosition === "patron"
          ? [space.firstName, space.lastName].filter(Boolean).join(" ") || null
          : null,
      member: space.teamPosition !== "patron",
      legalForm: artisan.forme_juridique_code
        ? (FORMES_JURIDIQUES[artisan.forme_juridique_code] ?? null)
        : null,
      city: artisan.adresse_commune,
      siret: artisan.siret,
      logoUrl,
      verified: !software && snapshot.siretVerified && snapshot.sireneActive,
      canEditLogo: storefront,
      renewal:
        renewType && renewDoc?.date_fin
          ? {
              type: renewType,
              dateFin: renewDoc.date_fin,
              daysLeft: daysUntil(renewDoc.date_fin, now),
            }
          : null,
      activity: storefront
        ? {
            company: statuses.company,
            trades: statuses.trades,
            tradeNames: tradeList((trades ?? []).map((trade) => trade.label)),
            zone: software ? undefined : statuses.zone,
            zoneArea:
              artisan.zone_mode === "rayon" && artisan.radius_km && artisan.base_label
                ? t.activity.radius(artisan.radius_km, townOfAddress(artisan.base_label))
                : null,
          }
        : null,
      documents: !can("dossier")
        ? null
        : software
          ? documents.filter((line) => line.type === "decennale")
          : documents,
      charter: can("dossier") && !software ? statuses.charter : null,
      payments: can("subscription") ? statuses.payments : null,
      schedule: can("money")
        ? {
            deposit: artisan.default_deposit_percent ?? DEFAULT_DEPOSIT_PERCENT,
            start: artisan.default_start_percent ?? 0,
          }
        : null,
      accountant: can("accounting") ? accountantSummary(accountant) : null,
      iban: patron ? { value: bank?.iban ?? null } : null,
      plan: showPlan
        ? {
            name: software ? fr.pro.software.plan.name : (plan?.nom ?? null),
            status: software
              ? software.unpaid
                ? fr.pro.software.banner.unpaid.title
                : software.active
                  ? fr.pro.software.plan.status
                  : fr.pro.software.banner.ended.title
              : (state?.label ?? null),
            healthy: software
              ? software.active && !software.unpaid
              : snapshot.subscriptionActive && subscription?.status !== "past_due",
            voice:
              gauge && gauge.level !== "sans_voix"
                ? {
                    used: gauge.usedMinutes,
                    included: gauge.includedMinutes,
                    ratio: gauge.ratio,
                    topUp: gauge.topUpMinutes,
                  }
                : null,
          }
        : null,
      team: team ? { used: team.used, seats: team.seats } : null,
      // « TVA et mentions des factures » (lot 118, F-311, ADR 0502) : le responsable la modifie, l'équipe
      // la voit. Tant qu'elle n'est pas confirmée, le régime proposé d'après la forme juridique.
      vat: {
        regime: isVatRegime(artisan.regime_tva)
          ? artisan.regime_tva
          : suggestedVatRegime(artisan.assujetti_tva),
        debits: artisan.tva_sur_debits,
        confirmed: artisan.tva_confirmee_le !== null,
        immatriculation: artisan.immatriculation,
        capitalCents: artisan.capital_social_cents,
        // Numéro de TVA intracommunautaire (F-332, ADR 0515), calculé par la base d'après le SIREN.
        vatNumber: artisan.tva_intracom,
        individual: isIndividualEntrepreneur(artisan.forme_juridique_code),
        canEdit: patron,
      },
      einvoice: parseEInvoiceConnection(einvoice),
      welcomeGift: parseWelcomeGift(giftData),
    },
  };
}
