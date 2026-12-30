import { DEFAULT_TEAM_RIGHTS, RECRUITMENT_PUBLISHED_RATES, parisToday } from "@menao/core";
import { formatDay } from "@/lib/format";
import type { SettingsChange, SettingsSection } from "../settings-sections";
import { demoLaunchPeriod } from "./pilotage-lancement";
import { demoStaff, demoStaffName } from "./pilotage-monde";
import { demoReception } from "./suivi-monde";
import type { AdminDemoViews } from "./types";
import { DEMO_TRADES, demoArtisans, demoAt, demoId, seeded } from "./world";

/**
 * Réglages, équipe MENAO et listes de démonstration (ADR 0423) : les valeurs par défaut du produit
 * quand le code en donne (4 demandes par mois, seuil de couverture à 3, fiche complète à 100 %),
 * sinon des valeurs plausibles et stables. Rien ne vient de la base.
 */

const DAY = 24 * 60;

// ---------------------------------------------------------------------------------------------
// Réglages
// ---------------------------------------------------------------------------------------------

/** Dernière modification de chaque section : jours avant maintenant et auteur (numéro du membre). */
const CHANGES: Readonly<Partial<Record<SettingsSection, readonly [number, number | null]>>> = {
  demandes: [34, 1],
  accueil: [12, 2],
  // Auteur dont le compte a été supprimé depuis : la date seule.
  partenaires: [58, null],
  commerciaux: [9, 1],
  lancement: [3, 1],
  essai: [6, 2],
};

function settingsChanges(): Record<SettingsSection, SettingsChange> {
  const change = (section: SettingsSection): SettingsChange => {
    const row = CHANGES[section];
    if (!row) return null;
    const [days, author] = row;
    return { at: demoAt(-days * DAY - 95), by: author === null ? null : demoStaffName(author) };
  };
  // Les notes des clients n'ont jamais été modifiées (« jamais modifié »).
  return {
    plateforme: change("plateforme"),
    demandes: change("demandes"),
    accueil: change("accueil"),
    partenaires: change("partenaires"),
    commerciaux: change("commerciaux"),
    lancement: change("lancement"),
    essai: change("essai"),
  };
}

/**
 * Codes d'essai fictifs, un par état : actif, épuisé, expiré, désactivé (code, jours avant
 * l'expiration, utilisations, plafond, désactivé, auteur).
 */
const TEST_CODES: readonly (readonly [string, number, number, number, boolean, number | null])[] = [
  ["DEMO-NICE-2027", 12, 3, 10, false, 1],
  ["DEMO-SALON", 5, 20, 20, false, 2],
  ["DEMO-AUTOMNE", -20, 6, 10, false, 1],
  ["DEMO-PARTENAIRE", 25, 1, 5, true, null],
];

/** Comptes d'essai créés avec ces codes (nom, code, statut, jours avant maintenant). */
const TEST_ACCOUNTS = [
  ["Essai Plomberie (démo)", "DEMO-NICE-2027", "valide", 2],
  ["Essai Électricité (démo)", "DEMO-NICE-2027", "brouillon", 4],
  ["Essai Peinture (démo)", "DEMO-SALON", "valide", 9],
] as const;

// ---------------------------------------------------------------------------------------------
// Listes de métiers, travaux et pièces
// ---------------------------------------------------------------------------------------------

/** Métiers de la liste sans artisan fictif (code, libellé, actif), placés avant ce métier. */
const EXTRA_TRADES: readonly (readonly [string, string, boolean, string | null])[] = [
  // Métiers fusionnés (F-272) : gardés désactivés dans la liste.
  ["chauffagiste", "Chauffagiste", false, "climaticien"],
  ["charpentier", "Charpentier", false, "facadier"],
];

/** Travaux de chaque métier (code, métier, libellé), dans l'ordre de la liste. */
const WORKS: readonly (readonly [string, string, string])[] = [
  ["tableau-electrique", "electricien", "Tableau électrique"],
  ["mise-aux-normes-electriques", "electricien", "Mise aux normes"],
  ["eclairage", "electricien", "Éclairage"],
  ["borne-recharge", "electricien", "Borne de recharge"],
  ["recherche-fuite", "plombier", "Recherche et réparation de fuite"],
  ["sanitaires", "plombier", "Installation de sanitaires"],
  ["chauffe-eau", "plombier", "Chauffe-eau"],
  ["pompe-a-chaleur", "plombier", "Pompe à chaleur"],
  ["chaudiere", "plombier", "Chaudière"],
  ["climatisation", "climaticien", "Climatisation"],
  ["gros-oeuvre", "macon", "Gros œuvre"],
  ["dalle-beton", "macon", "Dalle béton"],
  ["extension", "macon", "Extension"],
  ["ouverture-mur-porteur", "macon", "Ouverture de mur porteur"],
  ["peinture-interieure", "peintre", "Peinture intérieure"],
  ["peinture-exterieure", "peintre", "Peinture extérieure"],
  ["cloisons", "plaquiste", "Cloisons et doublages"],
  ["faux-plafond", "plaquiste", "Faux plafonds"],
  ["staff-moulures", "plaquiste", "Staff et moulures"],
  ["carrelage-sol", "carreleur", "Carrelage de sol"],
  ["faience", "carreleur", "Faïence murale"],
  ["fenetres", "menuisier", "Fenêtres"],
  ["portes", "menuisier", "Portes"],
  ["agencement", "menuisier", "Placards et agencement"],
  ["volets-stores", "menuisier", "Volets, stores et portails"],
  ["toiture", "couvreur", "Réfection de toiture"],
  ["gouttieres", "couvreur", "Gouttières"],
  ["charpente", "couvreur", "Charpente"],
  ["etancheite-toit-terrasse", "etancheur", "Étanchéité de toit-terrasse"],
  ["etancheite-terrasse-balcon", "etancheur", "Étanchéité de terrasse ou de balcon"],
  ["etancheite-murs-enterres", "etancheur", "Étanchéité des fondations et murs enterrés"],
  ["etancheite-infiltrations", "etancheur", "Recherche et réparation d'infiltrations"],
  ["toiture-vegetalisee", "etancheur", "Toiture végétalisée"],
  ["ravalement", "facadier", "Ravalement de façade"],
  ["isolation-exterieure", "facadier", "Isolation par l'extérieur"],
  ["serrures", "serrurier", "Serrures et blindage"],
  ["terrassement", "terrassier", "Terrassement"],
  ["vrd", "terrassier", "Voirie et réseaux divers"],
  ["amenagement-jardin", "paysagiste", "Aménagement de jardin"],
  ["clotures", "paysagiste", "Clôtures"],
  ["entretien-jardin", "paysagiste", "Entretien de jardin"],
];

/** Pièces (code, libellé), dans l'ordre de la liste. */
const ROOMS: readonly (readonly [string, string])[] = [
  ["cuisine", "Cuisine"],
  ["salle-de-bain", "Salle de bain"],
  ["wc", "WC"],
  ["salon", "Salon / séjour"],
  ["chambre", "Chambre"],
  ["bureau", "Bureau"],
  ["entree", "Entrée / couloir"],
  ["escalier", "Escalier"],
  ["buanderie", "Buanderie"],
  ["cave", "Cave / sous-sol"],
  ["garage", "Garage"],
  ["combles", "Combles / grenier"],
  ["toiture", "Toiture"],
  ["facade", "Façade"],
  ["terrasse", "Terrasse / balcon"],
  ["jardin", "Jardin / extérieur"],
  ["piscine", "Piscine"],
  ["local-pro", "Local professionnel"],
];

function demoReferences() {
  const random = seeded(23);
  const artisans = demoArtisans();
  const tradeArtisans = (code: string) =>
    artisans.filter((a) => a.tradeCodes.includes(code)).length;

  // Métiers : ceux du monde fictif, plus quelques métiers de la liste sans artisan.
  const trades: { code: string; label: string; active: boolean }[] = DEMO_TRADES.map(
    ([code, label]) => ({ code, label, active: true }),
  );
  for (const [code, label, active, before] of EXTRA_TRADES) {
    const index = trades.findIndex((trade) => trade.code === before);
    trades.splice(index < 0 ? trades.length : index, 0, { code, label, active });
  }
  const metiers = trades.map((trade) => {
    const count = tradeArtisans(trade.code);
    return {
      ...trade,
      artisans: count,
      // Quelques demandes par artisan installé ; aucune pour un métier sans artisan.
      demandes: count === 0 ? 0 : Math.round(count * (3 + random() * 4)),
    };
  });
  const travaux = WORKS.map(([code, metier, label]) => {
    const trade = metiers.find((m) => m.code === metier);
    const count = trade?.artisans ?? 0;
    return {
      code,
      label,
      // Une entrée désactivée : plus proposée, sans effacer ce qui la cite.
      active: code !== "borne-recharge" && (trade?.active ?? true),
      metier,
      artisans: Math.round(count * (0.5 + random() * 0.5)),
      demandes: Math.round((trade?.demandes ?? 0) * (0.2 + random() * 0.3)),
    };
  });
  const pieces = ROOMS.map(([code, label], index) => ({
    code,
    label,
    active: code !== "local-pro",
    demandes: Math.round((ROOMS.length - index) * (2 + random() * 5)),
  }));
  return { metiers, travaux, pieces };
}

// ---------------------------------------------------------------------------------------------
// Vues
// ---------------------------------------------------------------------------------------------

/** Vues de démonstration des réglages, de l'équipe MENAO et des listes. */
export const reglagesDemo: AdminDemoViews = {
  reglages: () => {
    const today = parisToday();
    const { debut, fin } = demoLaunchPeriod(today);
    return {
      // Désactivé tant que la décision juridique n'est pas prise (valeur par défaut).
      ratingsVisible: false,
      leadsTarget: 4,
      // Ouverture des demandes (lot 117) : date prévue, code SMS allumé.
      requestsOpening: { day: "2027-04-01", sms: true },
      // Mêmes horaires d'accueil que la boîte de réception de la démonstration.
      reception: demoReception(),
      help: { meetUrl: "https://meet.google.com/abc-defg-hij", stalledDays: 2 },
      partners: {
        id: true,
        montant_demande_centimes: 2_000,
        montant_abonne_centimes: 10_000,
        plafond_demandes_mois: 30,
        delai_validation_jours: 30,
        updated_at: demoAt(-58 * DAY - 95),
        updated_by: null,
      },
      // Barème annoncé aux conseillers (même barème que leurs primes de démonstration).
      commercials: {
        prime_validation_centimes: RECRUITMENT_PUBLISHED_RATES.validationCents,
        prime_validation_pub_centimes: 5_000,
        prime_abonnement_centimes: RECRUITMENT_PUBLISHED_RATES.subscriptionCents.base,
        prime_abonnement_premium_centimes: RECRUITMENT_PUBLISHED_RATES.subscriptionCents.premium,
        prime_abonnement_entreprise_centimes:
          RECRUITMENT_PUBLISHED_RATES.subscriptionCents.entreprise,
        delai_validation_jours: 30,
        objectif_valides_mois: 30,
      },
      launch: {
        debut_recrutement: debut,
        fin_recrutement: fin,
        seuil_couverture: 3,
        seuil_fiche_complete: 100,
      },
      changes: settingsChanges(),
      testCodes: TEST_CODES.map(([code, days, uses, max_uses, disabled, author], index) => ({
        id: demoId("95", index + 1),
        code,
        expiresOn: formatDay(demoAt(days * DAY)),
        expired: days <= 0,
        uses,
        max_uses,
        disabled,
        createdBy: author === null ? null : demoStaffName(author),
      })),
      testAccounts: TEST_ACCOUNTS.map(([nom, code, status, days], index) => {
        const created_at = demoAt(-days * DAY - 40);
        return {
          artisan_id: demoId("98", index + 1),
          nom,
          code,
          status,
          created_at,
          createdOn: formatDay(created_at),
        };
      }),
    };
  },

  "reglages-equipe": () => {
    const staff = demoStaff();
    return {
      members: staff.map((member) => ({
        user_id: member.id,
        prenom: member.prenom,
        nom: member.nom,
        email: member.email,
        role: member.role,
        double_auth: member.doubleAuth,
        derniere_connexion:
          member.lastSeenMinutes === null ? null : demoAt(-member.lastSeenMinutes),
        invite_le: demoAt(-member.invitedDays * DAY - 30),
      })),
      rights: DEFAULT_TEAM_RIGHTS,
      error: false,
      // « Vous » : le premier admin, qui tient la démonstration.
      me: staff[0]?.id ?? demoId("94", 1),
    };
  },

  referentiels: () => ({ refs: demoReferences(), ratingsVisible: false }),
};
