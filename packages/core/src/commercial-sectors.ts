/**
 * Secteurs des agents commerciaux dans les Alpes-Maritimes et objectifs par métier (F-174,
 * ADR 0367), d'après la « Simulation de gains 2027 » donnée par l'utilisateur le 17/11/2026.
 * Fichier autonome (aucun import). Un secteur est une zone toute faite : ses débuts de codes
 * postaux remplissent la zone du commercial (ADR 0207), que l'équipe peut encore ajuster.
 * Les codes postaux des communes citées sont complétés par leurs voisines : depuis l'ADR 0425,
 * chaque code postal du département appartient à un secteur et à un seul (06140, Vence et
 * Tourrettes-sur-Loup, est au secteur 3).
 */

export type CommercialSector = {
  /** Numéro affiché (« Secteur 1 »). */
  number: number;
  name: string;
  /** Communes citées dans le document. */
  communes: string;
  /** Codes postaux du secteur (zone du commercial). */
  postalCodes: readonly string[];
};

export const COMMERCIAL_SECTORS: readonly CommercialSector[] = [
  {
    number: 1,
    name: "Nice – Vallée du Var",
    communes:
      "Nice, Saint-Laurent-du-Var, Carros, La Gaude, La Trinité, Contes, vallées du Var, du Paillon et de la Vésubie",
    postalCodes: [
      "06000",
      "06100",
      "06200",
      "06300",
      "06700",
      "06510",
      "06610",
      "06670",
      "06450",
      "06710",
      "06260",
      "06830",
      "06470",
      "06420",
      "06790",
      // Vallée du Paillon, collines de Nice, Estéron et Tinée (ADR 0425).
      "06340",
      "06390",
      "06440",
      "06730",
      "06690",
      "06950",
      "06910",
      "06660",
    ],
  },
  {
    number: 2,
    name: "Riviera – Menton",
    communes:
      "Villefranche, Beaulieu, Èze, Beausoleil, Roquebrune-Cap-Martin, Menton, vallée de la Roya",
    postalCodes: [
      "06230",
      "06310",
      "06360",
      "06320",
      "06240",
      "06190",
      "06500",
      "06380",
      "06540",
      "06430",
    ],
  },
  {
    number: 3,
    name: "Antibes – Cagnes – Vence",
    communes: "Antibes, Juan-les-Pins, Biot, Villeneuve-Loubet, Cagnes-sur-Mer, Vence, Saint-Paul",
    postalCodes: ["06600", "06160", "06410", "06270", "06800", "06140", "06570", "06480", "06640"],
  },
  {
    number: 4,
    name: "Cannes – Mandelieu",
    communes: "Cannes, Le Cannet, Mandelieu-la-Napoule, Théoule, Vallauris",
    postalCodes: ["06400", "06150", "06110", "06210", "06590", "06220"],
  },
  {
    number: 5,
    name: "Grasse – Moyen pays",
    communes: "Grasse, Pégomas, Peymeinade, Valbonne-Sophia, Opio, Mougins, Roquefort-les-Pins",
    postalCodes: [
      "06130",
      "06520",
      "06580",
      "06530",
      "06560",
      "06650",
      "06250",
      "06370",
      "06740",
      "06620",
      "06460",
      "06550",
      "06810",
      // Roquefort-les-Pins et haut pays grassois (ADR 0425).
      "06330",
      "06750",
      "06850",
    ],
  },
];

/**
 * Secteurs de vente de janvier 2027 (F-462), d'après « Secteurs des commerciaux » du 22/12/2026 :
 * un secteur prioritaire par conseiller, jamais fermé. Nice est partagée par code postal. Les
 * secteurs ci-dessus restent ceux des campagnes et de la flotte cible (tour de contrôle, ADR 0425).
 */
export const COMMERCIAL_TERRITORIES: readonly CommercialSector[] = [
  {
    number: 1,
    name: "Cannes – Grasse – Mandelieu",
    communes:
      "Cannes, Grasse, Mandelieu-la-Napoule, Mouans-Sartoux, Peymeinade, Pégomas, Saint-Cézaire-sur-Siagne, Saint-Vallier-de-Thiey",
    postalCodes: [
      "06130",
      "06150",
      "06210",
      "06370",
      "06400",
      "06460",
      "06520",
      "06530",
      "06550",
      "06580",
      "06590",
      "06750",
      "06810",
      "06850",
    ],
  },
  {
    number: 2,
    name: "Antibes – Le Cannet – Mougins",
    communes:
      "Antibes, Le Cannet, Vallauris, Mougins, Villeneuve-Loubet, Valbonne, Biot, Roquefort-les-Pins, Le Bar-sur-Loup",
    postalCodes: [
      "06110",
      "06160",
      "06220",
      "06250",
      "06270",
      "06330",
      "06410",
      "06560",
      "06600",
      "06620",
      "06650",
      "06740",
    ],
  },
  {
    number: 3,
    name: "Cagnes – Vence – Nice Ouest",
    communes:
      "Nice Ouest (06200), Cagnes-sur-Mer, Saint-Laurent-du-Var, Vence, Carros, La Gaude, La Colle-sur-Loup, vallée du Var",
    postalCodes: [
      "06140",
      "06200",
      "06260",
      "06470",
      "06480",
      "06510",
      "06570",
      "06610",
      "06640",
      "06700",
      "06710",
      "06800",
      "06830",
      "06910",
    ],
  },
  {
    number: 4,
    name: "Nice Centre – Levens – vallées",
    communes:
      "Nice Centre (06000), Tourrette-Levens, Levens, Colomars, vallées de la Tinée et de la Vésubie",
    postalCodes: ["06000", "06420", "06450", "06660", "06670", "06690", "06790", "06950"],
  },
  {
    number: 5,
    name: "Nice Est et Nord – Menton",
    communes:
      "Nice Est (06300), Nice Nord (06100), Menton, Contes, La Trinité, Roquebrune-Cap-Martin, Beausoleil, Drap, vallée de la Roya",
    postalCodes: [
      "06100",
      "06190",
      "06230",
      "06240",
      "06300",
      "06310",
      "06320",
      "06340",
      "06360",
      "06380",
      "06390",
      "06430",
      "06440",
      "06500",
      "06540",
      "06730",
    ],
  },
];

/** Secteur de vente dont la zone est exactement celle-ci (ordre indifférent), sinon null. */
export function sectorOfZone(codes: readonly string[]): CommercialSector | null {
  const zone = [...new Set(codes)].sort().join(",");
  return (
    COMMERCIAL_TERRITORIES.find((s) => [...new Set(s.postalCodes)].sort().join(",") === zone) ??
    null
  );
}

/**
 * Objectif mensuel par métier : 30 artisans validés par mois, soit le rythme de 7 par semaine
 * (ADR 0381 ; 66 au rythme de 3 par jour avant, ADR 0367), réparti comme avant entre les métiers.
 */
export const COMMERCIAL_TRADE_TARGETS: readonly { trade: string; perMonth: number }[] = [
  { trade: "Plombiers – chauffagistes", perMonth: 5 },
  { trade: "Électriciens", perMonth: 5 },
  { trade: "Maçons – gros œuvre", perMonth: 5 },
  { trade: "Peintres – plaquistes", perMonth: 4 },
  { trade: "Menuisiers – serruriers", perMonth: 3 },
  { trade: "Carreleurs – soliers", perMonth: 2 },
  { trade: "Couvreurs – charpentiers", perMonth: 2 },
  { trade: "Terrassiers – VRD", perMonth: 1 },
  { trade: "Climatisation – pompes à chaleur", perMonth: 1 },
  { trade: "Paysagistes – piscinistes", perMonth: 1 },
  { trade: "Rénovation tous corps d'état", perMonth: 1 },
];

/** Total mensuel des objectifs par métier (30). */
export const COMMERCIAL_MONTHLY_TARGET = COMMERCIAL_TRADE_TARGETS.reduce(
  (sum, t) => sum + t.perMonth,
  0,
);
