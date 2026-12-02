import type { ActivityItem, NewArtisans, Overview, Todo } from "../overview";
import { demoDossiers } from "./artisans-dossiers";
import { demoArtisans, demoId } from "./world";

/**
 * Vue d'ensemble de démonstration (ADR 0423) : une plateforme en activité, entièrement fictive.
 * Les heures sont relatives à l'instant de la lecture.
 */

const zero = false;
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();

export function demoHome(): {
  overview: Overview;
  activity: ActivityItem[];
  todo: Todo;
  newArtisans: NewArtisans | null;
} {
  const artisans = demoArtisans();
  const pending = demoDossiers().filter((d) => d.status === "en_verification");
  const newArtisans: NewArtisans | null = zero
    ? null
    : {
        cohorte: 14,
        premier_chantier: 9,
        a_accompagner: 2,
        echeance: inHours(40),
        mois_demarrage: 3,
      };
  const overview: Overview = {
    artisans: {
      en_verification: zero ? 0 : 7,
      plus_ancien_dossier: ago(60 * 50),
      valides: 80,
      visibles: 76,
      suspendus: 3,
      inscrits_30j: 12,
    },
    abonnements: {
      actifs: 14,
      essais: 77,
      impayes: zero ? 0 : 1,
      resilies_30j: 2,
      payants: 14,
      mrr_cents: 290_000,
      en_cours_30j: 14,
      perdus_30j: 1,
    },
    recherches: { aujourdhui: 14, j30: 312, envoyees_30j: 121, non_envoyees_7j: 23 },
    demandes: {
      aujourdhui: 11,
      j7: 64,
      j30: 248,
      en_attente: 9,
      expirent_12h: zero ? 0 : 3,
      acceptees_30j: 150,
      refusees_30j: 41,
      expirees_30j: 22,
    },
    devis: { envoyes_30j: 97, signes_30j: 52, signes_30j_cents: 18_460_000 },
    chantiers: {
      rdv_planifie: 18,
      devis_envoye: 21,
      en_cours: 15,
      planifie: 6,
      acompte_paye: 4,
      travaux_termines: 3,
      en_litige: zero ? 0 : 1,
      cloture: 80,
    },
    paiements: { payes_30j: 63, payes_30j_cents: 9_230_000, echoues_7j: zero ? 0 : 1 },
    avis: { publies_30j: 34, note_moyenne: 91 },
    tickets: {
      ouverts: 18,
      en_retard: zero ? 0 : 3,
      litiges: zero ? 0 : 1,
      suppressions: zero ? 0 : 1,
      suppression_echeance: inHours(24 * 20),
    },
    documents: { renouvellements: zero ? 0 : 8, assurances_7j: zero ? 0 : 3 },
    notifications: { echecs: zero ? 0 : 2 },
  };
  const todo: Todo = {
    spotChecks: zero ? 0 : 2,
    // Les dossiers en vérification et les demandes qui expirent des listes de démonstration.
    dossiers: pending.slice(0, 3).map((d) => ({ id: d.a.id, name: d.a.name })),
    expiringRequests: [3.4, 9.1, 11.2].map((hours, k) => {
      const artisan = artisans[(k + 1) * 9] ?? artisans[0];
      return {
        id: demoId("b2", 49 + k),
        projectId: demoId("b1", 49 + k),
        artisanId: artisan?.id ?? demoId("a1", 1),
        artisan: artisan?.name ?? "",
        expiresAt: inHours(hours),
      };
    }),
  };
  const activity: ActivityItem[] = [
    {
      occurredAt: ago(1),
      kind: "demande_envoyee",
      details: {
        artisan: "Plomberie Noé",
        artisan_id: "a",
        metier: "Plombier",
        ville: "Nice",
      },
    },
    {
      occurredAt: ago(2),
      kind: "recherche",
      details: { metier: "Plombier", ville: "Nice" },
    },
    {
      occurredAt: ago(9),
      kind: "chantier",
      details: {
        evenement: "devis_signe",
        artisan: "Inès Carrelage",
        titre: "Salle de bain",
        ville: "Antibes",
      },
    },
    {
      occurredAt: ago(25),
      kind: "demande_acceptee",
      details: { artisan: "Hugo Électricité", ville: "Cannes" },
    },
    {
      occurredAt: ago(48),
      kind: "dossier_envoye",
      details: { entreprise: "SARL Toitures Exemple", artisan_id: "b" },
    },
    {
      occurredAt: ago(70),
      kind: "chantier",
      details: {
        evenement: "acompte_paye",
        artisan: "Plomberie Noé",
        titre: "Fuite cuisine",
        ville: "Nice",
      },
    },
    { occurredAt: ago(130), kind: "ticket", details: { type: "contact" } },
    {
      occurredAt: ago(200),
      kind: "avis",
      details: { artisan: "Inès Carrelage", artisan_id: "c", note: 94 },
    },
    {
      occurredAt: ago(300),
      kind: "chantier",
      details: {
        evenement: "litige_ouvert",
        artisan: "Hugo Électricité",
        titre: "Tableau électrique",
        ville: "Grasse",
      },
    },
    {
      occurredAt: ago(500),
      kind: "abonnement",
      details: { entreprise: "Électricité Exemple", artisan_id: "d", formule: "Essentiel" },
    },
    {
      occurredAt: ago(800),
      kind: "demande_expiree",
      details: { artisan: "Toitures Exemple", artisan_id: "e", ville: "Vence" },
    },
  ];
  // Les artisans cités dans le fil sont ceux du monde fictif : leurs liens ouvrent une vraie fiche
  // de démonstration.
  activity.forEach((item, k) => {
    const artisan = artisans[(k * 7 + 3) % artisans.length];
    if (!artisan) return;
    if ("artisan_id" in item.details) item.details.artisan_id = artisan.id;
    if ("artisan" in item.details) item.details.artisan = artisan.name;
  });
  return { overview, activity, todo, newArtisans };
}
