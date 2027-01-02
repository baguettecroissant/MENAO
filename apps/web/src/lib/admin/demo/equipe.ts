import {
  FORMATION_MODULES,
  RECRUITMENT_PUBLISHED_RATES,
  SIMULATOR_PASS_SCORE,
  addDays,
  daysBetween,
  formatZoneCodes,
  pilotPeriod,
  sectorOfZone,
} from "@menao/core";
import { env } from "@/env";
import { monthParam } from "../commercial-statements";
import { candidatsDemo, demoCandidate } from "./equipe-candidats";
import {
  DEMO_BONUS_DELAY_DAYS,
  demoActiveAdvisors,
  demoAdvisor,
  demoAdvisors,
  demoBonuses,
  demoMorning,
  demoOnboardingDates,
  demoSignups,
  demoStatementMonths,
  demoStatements,
} from "./equipe-monde";
import type { AdminDemoViews } from "./types";
import { demoAt, demoDay, demoId, demoToday } from "./world";

/**
 * Vues de démonstration du groupe « equipe » de l'administration (ADR 0423) : commerciaux (liste,
 * fiche, carte, pilotage) et candidats conseillers. L'équipe fictive, ses inscriptions, ses primes
 * et ses relevés sont dans `equipe-monde.ts`, les candidats dans `equipe-candidats.ts`.
 */

/** Relevés d'un mois, partagés avec « À verser » : l'IBAN n'est jamais connu, seule sa présence. */
export const demoStatementRows = (month: string, today: string) =>
  demoStatements(month, today).map((r) => ({
    id: r.id,
    commercial: r.commercial,
    period_end: r.period_end,
    total_cents: r.total_cents,
    invoice_id: r.invoice_id,
    invoice_mode: r.invoice_mode,
    invoice_number: r.invoice_number,
    total_ttc_cents: r.total_ttc_cents,
    paid_at: r.paid_at,
    payout_reference: r.payout_reference,
    has_iban: r.has_iban,
  }));

/** Code proposé à un candidat retenu, comme la vraie lecture : prénom sans accents, puis « -06 ». */
function suggestedCode(firstName: string): string {
  const base = firstName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 20);
  return base ? `${base}-06` : "";
}

// Fichier de prospects fictif : communes du 06 (nom, code postal, artisans du fichier, suivis ou
// visités depuis 30 jours, position). Les grandes villes sont à peine entamées, quelques communes
// bien couvertes, l'arrière-pays et le secteur de Grasse (conseillère tout juste arrivée) presque
// pas travaillés.
const COMMUNES: readonly [string, string, number, number, number, number][] = [
  ["Nice", "06000", 1850, 222, 43.7102, 7.262],
  ["Saint-Laurent-du-Var", "06700", 240, 74, 43.6686, 7.189],
  ["Carros", "06510", 110, 60, 43.7925, 7.188],
  ["La Gaude", "06610", 60, 36, 43.722, 7.153],
  ["La Trinité", "06340", 85, 4, 43.741, 7.314],
  ["Levens", "06670", 45, 0, 43.859, 7.226],
  ["Saint-André-de-la-Roche", "06730", 40, 4, 43.74, 7.287],
  ["Menton", "06500", 290, 99, 43.7765, 7.504],
  ["Roquebrune-Cap-Martin", "06190", 120, 62, 43.762, 7.463],
  ["Beausoleil", "06240", 115, 21, 43.742, 7.423],
  ["Villefranche-sur-Mer", "06230", 55, 28, 43.704, 7.311],
  ["Beaulieu-sur-Mer", "06310", 40, 6, 43.707, 7.331],
  ["Cap-d'Ail", "06320", 45, 4, 43.721, 7.405],
  ["Èze", "06360", 25, 2, 43.728, 7.362],
  ["Sospel", "06380", 30, 0, 43.878, 7.448],
  ["Antibes", "06600", 720, 158, 43.5808, 7.1239],
  ["Cagnes-sur-Mer", "06800", 460, 74, 43.664, 7.149],
  ["Vence", "06140", 190, 17, 43.722, 7.112],
  ["Villeneuve-Loubet", "06270", 150, 42, 43.659, 7.122],
  ["Biot", "06410", 95, 50, 43.628, 7.096],
  ["La Colle-sur-Loup", "06480", 70, 4, 43.686, 7.104],
  ["Saint-Paul-de-Vence", "06570", 30, 15, 43.696, 7.122],
  ["Cannes", "06400", 690, 104, 43.5528, 7.0174],
  ["Le Cannet", "06110", 380, 42, 43.577, 7.019],
  ["Vallauris", "06220", 260, 10, 43.577, 7.055],
  ["Mandelieu-la-Napoule", "06210", 230, 16, 43.546, 6.938],
  ["Théoule-sur-Mer", "06590", 15, 0, 43.508, 6.941],
  ["Grasse", "06130", 510, 41, 43.66, 6.923],
  ["Mougins", "06250", 200, 6, 43.6, 6.995],
  ["Valbonne", "06560", 130, 3, 43.641, 7.009],
  ["Mouans-Sartoux", "06370", 120, 6, 43.62, 6.972],
  ["Peymeinade", "06530", 90, 0, 43.642, 6.876],
  ["Pégomas", "06580", 85, 10, 43.595, 6.932],
  ["Roquefort-les-Pins", "06330", 60, 0, 43.665, 7.05],
  ["Le Rouret", "06650", 40, 0, 43.679, 7.015],
  ["Saint-Vallier-de-Thiey", "06460", 35, 0, 43.699, 6.848],
];
/** Prospects du fichier sans position connue (absents de la carte). */
const PROSPECTS_OFF_MAP = 212;

// Coach IA des conseillers : outil, utilisations du mois, coût unitaire en millièmes de centime.
const COACH_TOOLS: readonly [string, number, number][] = [
  ["objection", 212, 600],
  ["bilan", 14, 1000],
  ["numero", 96, 3000],
];

export const equipeDemo: AdminDemoViews = {
  ...candidatsDemo,

  commerciaux: ({ search }) => {
    const today = demoToday();
    // Relevés : le mois demandé, sinon le mois précédent, dont le relevé du 25 est paru et les
    // factures en cours (le mois en cours n'a ses relevés qu'à partir du 25 : carte vide avant).
    const month =
      search.mois !== undefined && monthParam(search.mois) === search.mois
        ? search.mois
        : demoStatementMonths(today).previous;
    const advisors = demoAdvisors().sort((a, b) => a.startedDaysAgo - b.startedDaysAgo);
    const active = advisors.filter((a) => a.status === "actif");
    const signups = demoSignups(today);
    const bonuses = demoBonuses(today);
    const candidate = demoCandidate(search.candidat);
    const rates = RECRUITMENT_PUBLISHED_RATES;
    const total = COMMUNES.reduce((sum, c) => sum + c[2], 0) + PROSPECTS_OFF_MAP;
    return {
      month,
      fieldCandidates: [],
      candidate: candidate && {
        id: candidate.id,
        firstName: candidate.first_name,
        lastName: candidate.last_name,
        email: candidate.email,
        code: suggestedCode(candidate.first_name),
      },
      amountsNotSet: false,
      onboarding: active.map((a) => {
        const o = a.onboarding;
        return {
          id: a.id,
          nom: a.nom,
          employee: false,
          state: {
            ...demoOnboardingDates(a),
            rsac: o.rsac,
            meilleur_entrainement: o.bestTraining,
          },
          quizzes: o.quizzes,
          // Badge : contrat signé, RSAC, tous les quiz réussis et simulateur à 14/20 au moins.
          ready:
            o.contractSigned !== null &&
            o.rsac &&
            o.quizzes === FORMATION_MODULES.length &&
            (o.bestTraining ?? 0) >= SIMULATOR_PASS_SCORE,
        };
      }),
      // Contacts chauds : à faire d'abord (le plus récent en tête), puis ceux déjà traités.
      hot: {
        rows: [
          {
            id: demoId("88", 1),
            source: "pub",
            company: "Clim Riviera (démo)",
            city: "Menton",
            offered_at: demoAt(-5 * 60),
            claimed_by: "Bastien L.",
            sector: true,
            done_at: null,
          },
          {
            id: demoId("88", 2),
            source: "inscription",
            company: "Azur Façades (démo)",
            city: "Nice",
            offered_at: demoAt(-19 * 60),
            claimed_by: null,
            sector: true,
            done_at: null,
          },
          {
            id: demoId("88", 3),
            source: "rappel",
            company: "Karim",
            city: "Antibes",
            offered_at: demoAt(-26 * 60),
            claimed_by: "Sarah D.",
            sector: true,
            done_at: null,
          },
          {
            id: demoId("88", 4),
            source: "pub",
            company: "Élec Cannes Sud (démo)",
            city: "Cannes",
            offered_at: demoAt(-2 * 24 * 60),
            claimed_by: "Romain P.",
            sector: true,
            done_at: null,
          },
          {
            id: demoId("88", 5),
            source: "inscription",
            company: "Toitures de l'Arrière-pays (démo)",
            city: "Puget-Théniers",
            offered_at: demoAt(-3 * 24 * 60),
            claimed_by: null,
            sector: false,
            done_at: null,
          },
          {
            id: demoId("88", 6),
            source: "rappel",
            company: "Plomberie Grasse Centre (démo)",
            city: "Grasse",
            offered_at: demoAt(-4 * 24 * 60),
            claimed_by: "Aurélie M.",
            sector: true,
            done_at: demoAt(-2 * 24 * 60),
          },
          {
            id: demoId("88", 7),
            source: "inscription",
            company: "Carrelage du Malvan (démo)",
            city: "Vence",
            offered_at: demoAt(-9 * 24 * 60),
            claimed_by: "Sarah D.",
            sector: true,
            done_at: demoAt(-6 * 24 * 60),
          },
        ],
        month_total: 12,
        month_claimed_48h: 9,
      },
      announcements: [
        {
          id: demoId("86", 1),
          title: "Point d'équipe jeudi à 9 h, en visio",
          published_at: demoAt(-20 * 60),
          important: true,
        },
        {
          id: demoId("86", 2),
          title: "Nouvelle réponse prête : « J'ai déjà assez de travail »",
          published_at: demoAt(-4 * 24 * 60),
          important: false,
        },
        {
          id: demoId("86", 3),
          title: "Les relevés du 25 sont disponibles dans « Mes gains »",
          published_at: demoAt(-9 * 24 * 60),
          important: false,
        },
      ],
      // Défi collectif : les dossiers validés ce mois-ci par toute l'équipe.
      challenge: {
        id: demoId("87", 1),
        title: "20 artisans validés avant la fin du mois",
        done: signups.filter(
          (s) =>
            s.status === "valide" &&
            s.validatedOn?.startsWith(today.slice(0, 8)) &&
            active.some((a) => a.n === s.advisor),
        ).length,
        target: 20,
        ended: false,
      },
      // Relevés du mois : seule la présence de l'IBAN est connue, jamais l'IBAN.
      statements: demoStatementRows(month, today),
      alertSettings: { bloque_jours: 3, fin_essai_jours: 7, lien_jours: 2 },
      coach: {
        settings: { voice_minutes_day: 10, phone_searches_day: 10, monthly_budget_cents: 15_000 },
        tools: COACH_TOOLS.map(([tool, units, unitCost]) => ({
          tool,
          units,
          cost_millicents: units * unitCost,
        })),
        commercials: active.length,
        tips_total: 14,
        tips_useful: 11,
      },
      // Lien de démo de l'espace commercial : fictif, donc montré désactivé (rien à ouvrir).
      demo: {
        url: `${env.NEXT_PUBLIC_SITE_URL}/commercial/demo/exemple-demonstration`,
        enabled: false,
      },
      commercials: advisors.map((a) => {
        const mine = signups.filter((s) => s.advisor === a.n);
        return {
          id: a.id,
          nom: a.nom,
          email: a.email,
          code: a.code,
          status: a.status,
          signups: mine.length,
          validated: mine.filter((s) => s.status === "valide").length,
          subscribed: mine.filter((s) => s.subscribed).length,
          followed: a.followed,
          to_pay_cents: bonuses
            .filter((b) => b.advisor === a.n && b.status === "validee")
            .reduce((sum, b) => sum + (b.amount_cents ?? 0), 0),
          sector: sectorOfZone(a.zone)?.name ?? null,
          month_validated: mine.filter(
            (s) => s.status === "valide" && s.validatedOn?.slice(0, 7) === today.slice(0, 7),
          ).length,
        };
      }),
      // Barème annoncé (110 € à la validation, puis 30, 100 ou 200 € selon la formule).
      settings: {
        prime_validation_centimes: rates.validationCents,
        prime_abonnement_centimes: rates.subscriptionCents.base,
        prime_abonnement_premium_centimes: rates.subscriptionCents.premium,
        prime_abonnement_entreprise_centimes: rates.subscriptionCents.entreprise,
        delai_validation_jours: DEMO_BONUS_DELAY_DAYS,
      },
      summary: {
        total,
        followed: advisors.reduce((sum, a) => sum + a.followed, 0),
        opt_outs: 37,
        last_seen_at: demoAt(-3 * 24 * 60),
        by_departement: [{ departement: "06", count: total }],
      },
    };
  },

  "commerciaux-fiche": ({ id }) => {
    const a = demoAdvisor(id);
    if (!a) return null;
    const today = demoToday();
    const dates = demoOnboardingDates(a);
    return {
      commercial: {
        id: a.id,
        nom: a.nom,
        code: a.code,
        status: a.status,
        email: a.email,
        followed: a.followed,
        artisans: demoSignups(today)
          .filter((s) => s.advisor === a.n)
          .sort((x, y) => y.signedUpOn.localeCompare(x.signedUpOn))
          .map((s) => ({
            nom: s.nom,
            status: s.status,
            signed_up_at: demoMorning(s.signedUpOn, "09:15"),
            subscribed: s.subscribed,
          })),
        bonuses: demoBonuses(today)
          .filter((b) => b.advisor === a.n)
          .map((b) => ({
            id: b.id,
            artisan: b.artisan,
            kind: b.kind,
            amount_cents: b.amount_cents,
            status: b.status,
            validate_after: b.validate_after,
            validated_at: b.validated_at,
            paid_at: b.paid_at,
            payout_reference: b.payout_reference,
            cancel_reason: b.cancel_reason,
            created_at: b.created_at,
          })),
        zone: formatZoneCodes(a.zone),
        phone: null,
        emploi: "independant" as const,
        lead: false,
      },
      others: demoActiveAdvisors()
        .filter((o) => o.n !== a.n)
        .map((o) => ({ id: o.id, nom: o.nom })),
      // Pièces de « Bien démarrer » : dates de dépôt seulement, aucun document à ouvrir.
      docs: [
        { key: "contract", url: null, on: dates.contrat_depose_le },
        { key: "urssaf", url: null, on: dates.urssaf_deposee_le },
        { key: "rib", url: null, on: dates.rib_depose_le },
      ],
      contractDeposited: dates.contrat_depose_le !== null,
      contractSignedOn: dates.contrat_signe_le,
    };
  },

  "commerciaux-carte": () => ({
    error: false,
    rows: COMMUNES.map(([commune, code_postal, total, covered, lat, lon]) => ({
      commune,
      code_postal,
      total,
      covered,
      lat,
      lon,
    })),
    commercials: demoActiveAdvisors().map((a) => ({ id: a.id, nom: a.nom })),
  }),

  "commerciaux-pilotage": ({ search }) => {
    const today = demoToday();
    const kind = (["mois", "trimestre", "debut"] as const).find((p) => p === search.periode);
    const { from, to } = pilotPeriod(kind ?? "mois", today);
    const within = (day: string | null) => day !== null && day >= from && day < to;
    const signups = demoSignups(today);
    const bonuses = demoBonuses(today);
    return {
      error: false,
      rows: demoActiveAdvisors().map((a) => {
        const mine = signups.filter((s) => s.advisor === a.n);
        // Visites : le rythme de la semaine, sur les jours de la période depuis son arrivée.
        const start = [from, demoDay(-a.startedDaysAgo, today)].sort()[1] ?? from;
        const end = [to, addDays(today, 1)].sort()[0] ?? to;
        return {
          commercial_id: a.id,
          nom: a.nom,
          suivis: a.followed,
          visites: Math.max(0, Math.round((a.weeklyVisits * daysBetween(start, end)) / 7)),
          inscrits: mine.filter((s) => within(s.signedUpOn)).length,
          valides: mine.filter((s) => s.status === "valide" && within(s.validatedOn)).length,
          abonnes: bonuses.filter(
            (b) =>
              b.advisor === a.n &&
              b.kind === "abonnement" &&
              b.status !== "annulee" &&
              within(b.created_at.slice(0, 10)),
          ).length,
          bloques: mine.filter((s) => s.stale).length,
        };
      }),
    };
  },
};
