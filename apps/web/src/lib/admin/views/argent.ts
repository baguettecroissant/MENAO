import "server-only";
import { exportMonth, parisToday, partnerTotals } from "@menao/core";
import { getAdminStatements, monthParam } from "../commercial-statements";
import { parsePage } from "../follow-up";
import {
  LEAD_FILTERS,
  getLeadTargets,
  matchesLeadFilter,
  parseLeadFilter,
  parseLeadMonth,
  recentMonths,
  sortLeadArtisans,
} from "../lead-targets";
import { getMarket, parseMarketPeriod } from "../market";
import {
  PAYMENT_FILTERS,
  SUBSCRIPTION_FILTERS,
  getPaymentSummary,
  getSubscriptionSummary,
  listPayments,
  listSubscriptions,
  parsePaymentFilter,
  parseSubscriptionFilter,
  paymentCounts,
  subscriptionCounts,
  webhookCounts,
} from "../money";
import {
  commissionsToReview,
  getPartner,
  getPartnerFunnel,
  getPartnerSettings,
  listPartners,
} from "../partners";
import {
  REFERRAL_FILTERS,
  getReferralSummary,
  listReferrals,
  parseReferralFilter,
} from "../referrals";
import { statementRows } from "./equipe";
import type { AdminLoader, AdminSearch } from "./types";

/** Mois en cours, heure de Paris (AAAA-MM). */
function parisMonth(): string {
  return new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" })
    .format(new Date())
    .slice(0, 7);
}

/** Premier jour du mois et du mois suivant (AAAA-MM-JJ). */
function monthBounds(month: string): [string, string] {
  const [y, m] = month.split("-").map(Number) as [number, number];
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return [`${month}-01`, `${next}-01`];
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Recherche de l'adresse, comme les pages : texte sans espaces autour, sinon rien. */
const queryOf = (search: AdminSearch) => search.q?.trim() || null;

/** Vues du groupe « argent » de l'administration (navigation sans serveur, ADR 0419). */
export const argentLoaders = {
  /** Paiements des chantiers (F-54, ADR 0051), en lecture seule. */
  paiements: async ({ supabase }, { search }) => {
    const filter = parsePaymentFilter(search.file);
    const query = queryOf(search);
    const page = parsePage(search.page);
    const [{ rows, total }, counts, summary, webhooks] = await Promise.all([
      listPayments(supabase, { filter, query, page }),
      paymentCounts(supabase, query),
      getPaymentSummary(supabase),
      webhookCounts(supabase),
    ]);
    return {
      filter,
      query,
      page,
      total,
      summary,
      webhookFailures: webhooks.echecs ?? 0,
      chips: PAYMENT_FILTERS.map((key) => ({ key, count: counts[key] })),
      rows: rows.map((row) => ({
        payment_id: row.payment_id,
        chantier_id: row.chantier_id,
        chantier: row.chantier,
        client: row.client,
        artisan_id: row.artisan_id,
        artisan: row.artisan,
        kind: row.kind,
        devis: row.devis,
        paid_at: row.paid_at,
        created_at: row.created_at,
        amount_cents: row.amount_cents,
        status: row.status,
      })),
    };
  },

  /** Abonnements des artisans (F-58, ADR 0051), en lecture seule. */
  abonnements: async ({ supabase }, { search }) => {
    const filter = parseSubscriptionFilter(search.file);
    const query = queryOf(search);
    const page = parsePage(search.page);
    const [{ rows, total }, counts, summary, webhooks] = await Promise.all([
      listSubscriptions(supabase, { filter, query, page }),
      subscriptionCounts(supabase, query),
      getSubscriptionSummary(supabase),
      webhookCounts(supabase),
    ]);
    return {
      filter,
      query,
      page,
      total,
      summary,
      webhookFailures: webhooks.echecs ?? 0,
      chips: SUBSCRIPTION_FILTERS.map((key) => ({ key, count: counts[key] })),
      rows: rows.map((row) => ({
        artisan_id: row.artisan_id,
        artisan: row.artisan,
        siret: row.siret,
        formule: row.formule,
        prix_cents: row.prix_cents,
        situation: row.situation,
        status: row.status,
        trial_end: row.trial_end,
        current_period_end: row.current_period_end,
        ended_at: row.ended_at,
        created_at: row.created_at,
      })),
    };
  },

  /**
   * Recharges de minutes vendues ce mois-ci (ADR 0233) et ce que chaque artisan utilise de
   * l'assistante (ADR 0231, 0670), sur le mois en cours, heure de Paris.
   */
  "abonnements-recharges": async ({ supabase }) => {
    const monthStart = new Date(
      `${new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" }).format(new Date()).slice(0, 7)}-01T00:00:00+01:00`,
    ).toISOString();
    const [{ data: usage, error: usageError }, { data: topUpRows }] = await Promise.all([
      supabase.rpc("admin_assistant_usage"),
      supabase
        .from("voice_credits")
        .select("seconds, amount_ht_cents")
        .eq("reason", "recharge")
        .gte("created_at", monthStart),
    ]);
    const topUps = (topUpRows ?? []).reduce(
      (acc, row) => ({
        count: acc.count + 1,
        cents: acc.cents + (row.amount_ht_cents ?? 0),
        minutes: acc.minutes + Math.floor(row.seconds / 60),
      }),
      { count: 0, cents: 0, minutes: 0 },
    );
    return { topUps, usageError: Boolean(usageError), usage: usage ?? [] };
  },

  /**
   * Factures de MENAO lui-même en facture électronique (lot F, ADR 0507) : envoyées (factures et
   * avoirs Stripe) ou reçues (fournisseurs de Menao France), sur un mois, heure de Paris.
   */
  "abonnements-factures": async ({ supabase }, { search }) => {
    const view: "envoyees" | "recues" = search.vue === "recues" ? "recues" : "envoyees";
    const month = exportMonth(search.mois) ?? parisMonth();
    const [from, to] = monthBounds(month);
    const [{ data: account }, { data: setting }, sent, received] = await Promise.all([
      supabase
        .from("menao_einvoice_account")
        .select("company_name, company_number, last_sync_at, last_error")
        .eq("id", true)
        .maybeSingle(),
      supabase
        .from("platform_settings")
        .select("value")
        .eq("key", "factures_menao_actives")
        .maybeSingle(),
      supabase
        .from("menao_invoices_out")
        .select(
          "id, kind, numero, issued_on, total_ttc_cents, state, last_error, attempts, platform_invoice_id, artisan:artisans(id, raison_sociale, nom_commercial)",
        )
        .gte("issued_on", from)
        .lt("issued_on", to)
        .order("issued_on", { ascending: false })
        .limit(500),
      view === "recues"
        ? supabase
            .from("menao_invoices_in")
            .select(
              "id, is_credit_note, numero, supplier_name, issued_on, total_ttc_cents, status, status_to_send, refusal_reason",
            )
            .gte("issued_on", from)
            .lt("issued_on", to)
            .order("issued_on", { ascending: false })
            .limit(500)
        : Promise.resolve({ data: [] }),
    ]);
    const sentRows = (sent.data ?? []).map((row) => {
      const artisan = Array.isArray(row.artisan) ? row.artisan[0] : row.artisan;
      return {
        id: row.id,
        avoir: row.kind === "avoir",
        numero: row.numero,
        issued_on: row.issued_on,
        total_ttc_cents: row.total_ttc_cents,
        state: row.state,
        last_error: row.last_error,
        retryable:
          row.platform_invoice_id === null &&
          ["en_correction", "a_envoyer", "rejetee"].includes(row.state) &&
          (row.state !== "a_envoyer" || row.attempts > 0),
        artisan_id: artisan?.id ?? null,
        client: artisan ? (artisan.raison_sociale ?? artisan.nom_commercial ?? null) : null,
      };
    });
    const sentStates = sentRows.map((r) => r.state);
    return {
      view,
      month,
      months: recentMonths(`${parisMonth()}-01`, 12).map((d) => d.slice(0, 7)),
      open: setting?.value === true,
      account: account ?? null,
      tiles: {
        sent: sentRows.filter(
          (r) => !["a_envoyer", "en_correction", "sans_plateforme"].includes(r.state),
        ).length,
        cashed: sentStates.filter((s) => s === "encaissee").length,
        noPlatform: sentStates.filter((s) => s === "sans_plateforme").length,
        toFix: sentStates.filter((s) => s === "en_correction" || s === "rejetee").length,
      },
      sent: view === "envoyees" ? sentRows : [],
      received: received.data ?? [],
    };
  },

  /** Parrainages entre artisans (F-60, ADR 0137, 0143 et 0154). */
  parrainages: async ({ supabase }, { search }) => {
    const filter = parseReferralFilter(search.statut);
    const page = parsePage(search.page);
    const [{ rows, total }, summary] = await Promise.all([
      listReferrals(supabase, filter, page),
      getReferralSummary(supabase),
    ]);
    const counts = summary && {
      tous: summary.en_attente + summary.recompense + summary.annule,
      en_attente: summary.en_attente,
      recompense: summary.recompense,
      annule: summary.annule,
    };
    return {
      filter,
      page,
      total,
      summary,
      chips: REFERRAL_FILTERS.map((key) => ({ key, count: counts?.[key] })),
      rows,
    };
  },

  /** Ce que MENAO doit (ADR 0640) : relevés des conseillers du mois et commissions des partenaires. */
  "a-verser": async ({ supabase }, { search }) => {
    const month = monthParam(search.mois);
    const [statements, { rows }, toReview] = await Promise.all([
      getAdminStatements(supabase, month),
      listPartners(supabase, 1),
      commissionsToReview(supabase),
    ]);
    return {
      month,
      months: recentMonths(parisToday()).map((first) => first.slice(0, 7)),
      statements: statementRows(statements ?? []),
      toReview,
      partners: rows
        .filter((p) => p.pending_cents > 0 || p.validated_cents > 0)
        .map((p) => ({
          id: p.id,
          nom: p.nom,
          pending_cents: p.pending_cents,
          validated_cents: p.validated_cents,
        })),
    };
  },

  /** Programme Partenaires (F-59, ADR 0136) : liste, chiffres clés et réglages en résumé. */
  partenaires: async ({ supabase }, { search }) => {
    const page = parsePage(search.page);
    const [{ rows, total }, settings, toReview] = await Promise.all([
      listPartners(supabase, page),
      getPartnerSettings(supabase),
      commissionsToReview(supabase),
    ]);
    return {
      page,
      total,
      toReview,
      settings: settings && {
        montant_demande_centimes: settings.montant_demande_centimes,
        montant_abonne_centimes: settings.montant_abonne_centimes,
        delai_validation_jours: settings.delai_validation_jours,
      },
      partners: rows.map((p) => ({
        id: p.id,
        nom: p.nom,
        code: p.code,
        status: p.status,
        projects: p.projects,
        qualified: p.qualified,
        artisans: p.artisans,
        paying: p.paying,
        pending_cents: p.pending_cents,
        validated_cents: p.validated_cents,
        paid_cents: p.paid_cents,
      })),
    };
  },

  /**
   * Fiche d'un partenaire (F-59, ADR 0136) ; null s'il n'existe pas. Totaux et virement sur
   * toutes ses commissions, le tableau n'en montre qu'une page.
   */
  "partenaires-fiche": async ({ supabase }, { id, search }) => {
    if (!id || !UUID.test(id)) return null;
    const page = parsePage(search.page);
    const [data, funnel] = await Promise.all([
      getPartner(supabase, id, page),
      getPartnerFunnel(supabase, id),
    ]);
    if (!data) return null;
    const { partner: p, commissions, commissionCount, allCommissions, projects, artisans } = data;
    return {
      page,
      funnel,
      projects,
      artisans,
      commissionCount,
      totals: partnerTotals(allCommissions),
      payableIds: allCommissions.filter((c) => c.status === "validee").map((c) => c.id),
      partner: {
        id: p.id,
        code: p.code,
        nom: p.nom,
        siret: p.siret,
        status: p.status,
        contact_email: p.contact_email,
        contact_phone: p.contact_phone,
        plafond_demandes_mois: p.plafond_demandes_mois,
        montant_demande_centimes: p.montant_demande_centimes,
        montant_abonne_centimes: p.montant_abonne_centimes,
        notes: p.notes,
        page_publique: p.page_publique,
        page_message: p.page_message,
        dashboard_token: p.dashboard_token,
      },
      commissions: commissions.map((c) => ({
        id: c.id,
        created_at: c.created_at,
        kind: c.kind,
        amount_cents: c.amount_cents,
        status: c.status,
        review_reason: c.review_reason,
        validate_after: c.validate_after,
        validated_at: c.validated_at,
        paid_at: c.paid_at,
        payout_reference: c.payout_reference,
        cancel_reason: c.cancel_reason,
      })),
    };
  },

  /**
   * Objectifs de demandes (F-131, ADR 0282) : chiffres du mois, artisans du filtre et de la
   * recherche (les plus en difficulté d'abord). Null si le suivi est indisponible.
   */
  objectifs: async ({ supabase }, { search }) => {
    const filter = parseLeadFilter(search.statut);
    const month = parseLeadMonth(search.mois);
    const query = queryOf(search);
    const [data, { data: usage }] = await Promise.all([
      getLeadTargets(supabase, { month }),
      // Demandes du mois face à la limite de la formule (ADR 0290), mois en cours seulement.
      supabase.rpc("admin_plan_usage"),
    ]);
    if (!data) return null;

    const current = data.month === `${data.today.slice(0, 7)}-01`;
    const followed = data.artisans.filter((a) => a.progress.status !== "hors_suivi");
    const byStatus = (status: string) =>
      followed.filter((a) => a.progress.status === status).length;
    const needle = query?.toLocaleLowerCase("fr");
    const searched = needle
      ? data.artisans.filter((a) => a.name.toLocaleLowerCase("fr").includes(needle))
      : data.artisans;
    const rows = sortLeadArtisans(searched.filter((a) => matchesLeadFilter(a, filter)));
    const shown = new Set(rows.map((a) => a.id));
    return {
      filter,
      query,
      current,
      month: data.month,
      monthParam: current ? null : data.month.slice(0, 7),
      months: recentMonths(data.today),
      defaultTarget: data.defaultTarget,
      summary: {
        followed: followed.length,
        reached: byStatus("atteint"),
        onTrack: byStatus("dans_les_temps"),
        late: byStatus("en_retard"),
        missed: byStatus("manque"),
        rate: followed.length ? Math.round((100 * byStatus("atteint")) / followed.length) : null,
        zero: followed.filter((a) => a.progress.received === 0).length,
        twoMonths: data.artisans.filter((a) => a.alerts.includes("deux_mois")).length,
        received: data.artisans.reduce((sum, a) => sum + a.progress.received, 0),
        direct: data.artisans.reduce((sum, a) => sum + a.direct, 0),
        noSearch: followed.filter((a) => a.searches === 0).length,
      },
      chips: LEAD_FILTERS.filter(
        (key) => current || (key !== "en_retard" && key !== "dans_les_temps"),
      ).map((key) => ({ key, count: searched.filter((a) => matchesLeadFilter(a, key)).length })),
      rows,
      // Limites des formules, pour les artisans affichés seulement.
      planLimits: current
        ? (usage ?? [])
            .filter((u) => u.limite !== null && shown.has(u.artisan_id))
            .map((u) => ({
              artisanId: u.artisan_id,
              plan: u.formule,
              limit: u.limite,
              received: u.recues,
            }))
        : [],
    };
  },

  /** Marché (ADR 0181) : artisans placés, demande par commune et noms des métiers. */
  marche: async ({ supabase }, { search }) => {
    const days = parseMarketPeriod(search.periode);
    const market = await getMarket(supabase, days);
    return { days, ...market };
  },
} satisfies Record<string, AdminLoader>;
