import { COMMERCIAL_SECTORS, FLEET_TARGET, parisToday, type TowerZoneInput } from "@menao/core";

/**
 * Monde fictif du mode démonstration (ADR 0423) : les mêmes artisans, clients et dates d'un écran à
 * l'autre. Rien ne vient de la base ; tout est tiré d'une graine fixe, donc identique à chaque
 * affichage. Aucune donnée personnelle réelle : entreprises suffixées « (démo) », personnes
 * inventées, adresses en example.test.
 */

/** Tirage reproductible (congruence linéaire). */
export function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

/**
 * Identifiant fictif au format UUID : `kind` sur deux caractères hexadécimaux (a1 artisans,
 * c1 clients, b1 demandes, e1 chantiers, f1 tickets…), puis le numéro.
 */
export const demoId = (kind: string, n: number) =>
  `d0000000-0000-4000-8000-${kind}${String(n).padStart(10, "0")}`;

/** Numéro d'un identifiant fictif de ce genre, sinon null. */
export function demoNumber(kind: string, id: string | undefined): number | null {
  const match = id?.match(/^d0000000-0000-4000-8000-([0-9a-f]{2})(\d{10})$/);
  return match && match[1] === kind ? Number(match[2]) : null;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Commune principale d'un secteur (le secteur 2 s'appelle « Riviera – Menton »). */
const SECTOR_CITIES: Record<number, string> = {
  1: "Nice",
  2: "Menton",
  3: "Antibes",
  4: "Cannes",
  5: "Grasse",
};
export const demoSectorCity = (sector: number) => SECTOR_CITIES[sector] ?? "Nice";

/**
 * Jour montré par la démonstration (AAAA-MM-JJ) : le jour réel, mais au plus tôt le 16 du mois,
 * pour que chaque écran ait un demi-mois à montrer même en début de mois.
 */
export function demoToday(realToday: string = parisToday()): string {
  const day = Math.max(16, Number(realToday.slice(8, 10)));
  return `${realToday.slice(0, 8)}${pad(day)}`;
}

/** Jour à `days` jours du jour de la démonstration (négatif : dans le passé). */
export function demoDay(days: number, today: string = demoToday()): string {
  return new Date(Date.parse(`${today}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** Instant à `minutes` minutes de maintenant (négatif : dans le passé), en ISO. */
export const demoAt = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();

/** Les 14 métiers de MENAO (F-272), dans l'ordre de la base. */
export const DEMO_TRADES = [
  ["electricien", "Électricien"],
  ["plombier", "Plombier / chauffagiste"],
  ["climaticien", "Climaticien"],
  ["macon", "Maçon"],
  ["peintre", "Peintre"],
  ["plaquiste", "Plaquiste / staffeur"],
  ["carreleur", "Carreleur"],
  ["menuisier", "Menuisier / fermetures"],
  ["couvreur", "Couvreur / charpentier"],
  ["etancheur", "Étancheur"],
  ["facadier", "Façadier"],
  ["serrurier", "Serrurier"],
  ["terrassier", "Terrassier"],
  ["paysagiste", "Jardinier / paysagiste"],
] as const;

/** Commune principale de chaque secteur : code INSEE et position, pour la zone d'intervention. */
const SECTOR_HOMES: Record<number, { insee: string; lat: number; lng: number }> = {
  1: { insee: "06088", lat: 43.7, lng: 7.26 },
  2: { insee: "06083", lat: 43.775, lng: 7.5 },
  3: { insee: "06004", lat: 43.58, lng: 7.12 },
  4: { insee: "06029", lat: 43.552, lng: 7.017 },
  5: { insee: "06069", lat: 43.66, lng: 6.92 },
};

export const demoTradeLabel = (code: string) => DEMO_TRADES.find(([c]) => c === code)?.[1] ?? code;

const COMPANIES = [
  "Riviera Élec",
  "Azur Plomberie",
  "Bâti Sud",
  "Atelier Martin",
  "Côte Peinture",
  "SARL Durand",
  "Maison Rossi",
  "Entreprise Leroy",
  "Baie Rénovation",
  "Ets Garnier",
  "Soleil Clim",
  "Toits d'Azur",
  "Menuiserie Blanc",
  "Jardins du Cap",
  "Carrelage Mora",
  "Pro Habitat 06",
  "Lopez et Fils",
  "Artisans du Sud",
  "Nice Travaux",
  "Cannes Bâtiment",
];

const FIRST_NAMES = [
  "Camille",
  "Julien",
  "Inès",
  "Hugo",
  "Léa",
  "Karim",
  "Sophie",
  "Thomas",
  "Nadia",
  "Paul",
  "Élise",
  "Marc",
  "Clara",
  "Yanis",
  "Anne",
  "Louis",
];
const LAST_INITIALS = "BDGLMPRT";

export type DemoArtisan = {
  /** Numéro de l'artisan (1…) et identifiant fictif. */
  n: number;
  id: string;
  /** Nom de l'entreprise, suffixé « (démo) ». */
  name: string;
  /** Gérant inventé (« Camille B. »). */
  manager: string;
  email: string;
  phone: string;
  /** SIRET fictif (14 chiffres, non attribué). */
  siret: string;
  tradeCodes: string[];
  /** Numéro et nom du secteur, commune et code postal du siège. */
  sector: number;
  sectorName: string;
  city: string;
  postalCode: string;
  /** Formule d'abonnement : base, premium ou entreprise (Ultimate). */
  plan: "base" | "premium" | "entreprise";
  /** En essai (sinon abonné payant), et fin de l'essai. */
  trial: boolean;
  trialEnd: string;
  /** Jour de validation du dossier (AAAA-MM-JJ). */
  validatedOn: string;
  /** Demandes reçues ce mois-ci (hors demandes directes) et objectif mensuel. */
  received: number;
  target: number;
  paused: boolean;
  visible: boolean;
  /** Zone d'intervention : rayon autour du siège, communes choisies ou tout le département. */
  zone: TowerZoneInput;
};

/**
 * Les artisans fictifs : la flotte cible des Alpes-Maritimes (ADR 0425, `FLEET_TARGET`), métier par
 * métier et secteur par secteur, presque au complet — quelques cases ont encore un ou deux
 * artisans à recruter. Environ 550 artisans, avec leur zone d'intervention. Mêmes artisans, mêmes
 * chiffres que la tour de contrôle de démonstration.
 */
export function demoArtisans(today: string = demoToday()): DemoArtisan[] {
  const random = seeded(7);
  const month = today.slice(0, 8);
  const start = new Date(`${month}01T00:00:00Z`);
  const shift = (months: number, dayOfMonth: number) => {
    const d = new Date(start);
    d.setUTCMonth(d.getUTCMonth() + months);
    d.setUTCDate(dayOfMonth);
    return d.toISOString().slice(0, 10);
  };
  // Ce qu'un artisan à l'heure a reçu à cette date : l'exemple reste parlant du 1er au 31.
  const days = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0)).getUTCDate();
  const onTime = Math.max(1, Math.floor((4 * (Number(today.slice(8, 10)) - 1)) / days));
  const artisans: DemoArtisan[] = [];
  let n = 0;
  for (const [index, [trade]] of DEMO_TRADES.entries()) {
    for (const sector of COMMERCIAL_SECTORS) {
      // La cible de la case ; une case sur trois a encore un ou deux artisans à recruter.
      const goal = FLEET_TARGET[trade]?.[sector.number] ?? 3;
      const gap = random() < 0.35 ? 1 + Math.floor(random() * 2) : 0;
      const count = Math.max(1, goal - gap);
      // Santé de la case : la part de ses artisans en retard sur leur objectif. Près de la moitié des
      // cases vont bien, une sur quatre manque de demandes, les autres sont entre les deux.
      const health = random();
      const slow = health < 0.45 ? 0.02 : health < 0.78 ? 0.1 : 0.6;
      const home = SECTOR_HOMES[sector.number] ?? { insee: "06088", lat: 43.7, lng: 7.26 };
      for (let i = 0; i < count; i += 1) {
        n += 1;
        const mood = random();
        const received =
          mood < slow
            ? mood < slow * 0.4
              ? 0
              : Math.floor(onTime / 2)
            : mood < slow + (1 - slow) * 0.55
              ? onTime
              : mood < slow + (1 - slow) * 0.85
                ? onTime
                : onTime + 1;
        const second =
          random() < 0.15 ? DEMO_TRADES[(index + 1) % DEMO_TRADES.length]?.[0] : undefined;
        const recent = random() < 0.2;
        const trial = random() < 0.85;
        const paused = random() < 0.04;
        const visible = random() > 0.03;
        // Zone : le plus souvent un rayon autour du siège ; parfois sa commune, ou tout le 06.
        const reach = random();
        const zone: TowerZoneInput = {
          mode: reach < 0.8 ? "rayon" : reach < 0.9 ? "communes" : "departements",
          radiusKm: reach < 0.55 ? 15 : reach < 0.8 ? 30 : null,
          lat: reach < 0.8 || reach >= 0.9 ? home.lat : null,
          lng: reach < 0.8 || reach >= 0.9 ? home.lng : null,
          communes: reach >= 0.8 && reach < 0.9 ? [home.insee] : [],
          departements: reach >= 0.9 ? ["06"] : [],
          regions: [],
        };
        const first = FIRST_NAMES[n % FIRST_NAMES.length] ?? "Camille";
        const initial = LAST_INITIALS[n % LAST_INITIALS.length] ?? "B";
        artisans.push({
          n,
          id: demoId("a1", n),
          name: `${COMPANIES[n % COMPANIES.length] ?? "Artisan"} ${n} (démo)`,
          manager: `${first} ${initial}.`,
          email: `artisan${n}@example.test`,
          phone: `+3360000${String(1000 + n)}`,
          siret: `000000${String(10000000 + n * 17)}`,
          tradeCodes: second ? [trade, second] : [trade],
          sector: sector.number,
          sectorName: sector.name,
          city: demoSectorCity(sector.number),
          postalCode: sector.postalCodes[0] ?? "06000",
          plan: n % 9 === 0 ? "entreprise" : n % 4 === 0 ? "premium" : "base",
          trial,
          trialEnd: shift(1, 28),
          validatedOn: recent ? `${month}06` : shift(-2, 20),
          received,
          target: 4,
          paused,
          visible,
          zone,
        });
      }
    }
  }
  return artisans;
}

/** Un artisan fictif par son identifiant, sinon null. */
export function demoArtisan(id: string | undefined): DemoArtisan | null {
  const n = demoNumber("a1", id);
  return n === null ? null : (demoArtisans().find((a) => a.n === n) ?? null);
}

export type DemoClient = {
  n: number;
  id: string;
  /** « Camille B. » */
  name: string;
  firstName: string;
  email: string;
  phone: string;
  city: string;
  postalCode: string;
};

/** Les particuliers fictifs (60). */
export function demoClients(): DemoClient[] {
  return Array.from({ length: 60 }, (_, i) => {
    const n = i + 1;
    const sector = COMMERCIAL_SECTORS[n % COMMERCIAL_SECTORS.length];
    const firstName = FIRST_NAMES[(n * 3) % FIRST_NAMES.length] ?? "Camille";
    const initial = LAST_INITIALS[(n * 5) % LAST_INITIALS.length] ?? "B";
    return {
      n,
      id: demoId("c1", n),
      name: `${firstName} ${initial}.`,
      firstName,
      email: `client${n}@example.test`,
      phone: `+3360000${String(2000 + n)}`,
      city: demoSectorCity(sector?.number ?? 1),
      postalCode: sector?.postalCodes[0] ?? "06000",
    };
  });
}

/** Un particulier fictif par son identifiant, sinon null. */
export function demoClient(id: string | undefined): DemoClient | null {
  const n = demoNumber("c1", id);
  return n === null ? null : (demoClients().find((c) => c.n === n) ?? null);
}
