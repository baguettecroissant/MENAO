/**
 * Noms de la démo de l'espace commercial (F-373, ADR 0544) : entreprises, personnes, communes et
 * comptes rendus inventés. Aucun nom d'entreprise de la démo n'existe dans le registre du 06
 * importé en base (`prospects`, dénominations et enseignes comparées le 25/12/2026, sans accents,
 * forme juridique ni ordre des mots) : à recomparer si une liste d'ici change.
 */

/** Métiers : code du référentiel, code APE du registre, noms d'entreprise possibles. */
type Trade = {
  code: string;
  label: string;
  ape: string;
  /** « Plomberie » + lieu ou nom de famille. */
  noun: string;
  /** Nom de famille + « Chauffage ». */
  after: readonly string[];
};

export const TRADES = {
  P: {
    code: "plombier",
    label: "Plombier / chauffagiste",
    ape: "4322A",
    noun: "Plomberie",
    after: ["Plomberie", "Sanitaire", "Dépannage"],
  },
  C: {
    code: "climaticien",
    label: "Climaticien",
    ape: "4322B",
    noun: "Climatisation",
    after: ["Clim", "Chauffage", "Énergies"],
  },
  E: {
    code: "electricien",
    label: "Électricien",
    ape: "4321A",
    noun: "Électricité",
    after: ["Électricité", "Élec", "Domotique"],
  },
  M: {
    code: "macon",
    label: "Maçon",
    ape: "4399C",
    noun: "Maçonnerie",
    after: ["Maçonnerie", "Bâtiment", "Construction"],
  },
  K: {
    code: "carreleur",
    label: "Carreleur",
    ape: "4333Z",
    noun: "Carrelages",
    after: ["Carrelage", "Sols", "Faïence"],
  },
  T: {
    code: "peintre",
    label: "Peintre",
    ape: "4334Z",
    noun: "Peintures",
    after: ["Peinture", "Décoration", "Finitions"],
  },
  W: {
    code: "menuisier",
    label: "Menuisier / fermetures",
    ape: "4332A",
    noun: "Menuiserie",
    after: ["Menuiserie", "Fermetures", "Agencement"],
  },
  S: {
    code: "serrurier",
    label: "Serrurier",
    ape: "4332B",
    noun: "Serrurerie",
    after: ["Serrurerie", "Métallerie", "Portails"],
  },
  R: {
    code: "couvreur",
    label: "Couvreur / charpentier",
    ape: "4391B",
    noun: "Toitures",
    after: ["Couverture", "Charpente", "Zinguerie"],
  },
  A: {
    code: "etancheur",
    label: "Étancheur",
    ape: "4399A",
    noun: "Étanchéité",
    after: ["Étanchéité", "Terrasses", "Toits-terrasses"],
  },
  G: {
    code: "plaquiste",
    label: "Plaquiste / staffeur",
    ape: "4331Z",
    noun: "Plâtrerie",
    after: ["Plâtrerie", "Cloisons", "Plafonds"],
  },
  J: {
    code: "paysagiste",
    label: "Jardinier / paysagiste",
    ape: "8130Z",
    noun: "Jardins",
    after: ["Paysage", "Espaces verts", "Arrosage"],
  },
  F: {
    code: "facadier",
    label: "Façadier",
    ape: "4334Z",
    noun: "Façades",
    after: ["Façades", "Ravalement", "Enduits"],
  },
  Z: {
    code: "terrassier",
    label: "Terrassier",
    ape: "4312A",
    noun: "Terrassements",
    after: ["Terrassement", "Travaux publics", "Assainissement"],
  },
} as const satisfies Record<string, Trade>;
export type TradeKey = keyof typeof TRADES;

/** Répartition des métiers dans les listes : plus de plombiers et d'électriciens. */
const MIX = "PEMTPKWCEPRMJGESPTFKECWZPAMER" as string;

/**
 * Communes du 06 : nom, code postal, centre (moyenne des entreprises du registre), écart en degrés
 * (réduit au bord de la mer) et poids dans les listes.
 */
export const PLACES = [
  ["Nice", "06000", 43.7042, 7.2587, 0.007, 0.013, 9],
  ["Nice", "06300", 43.713, 7.2899, 0.009, 0.006, 5],
  ["Nice", "06200", 43.6931, 7.2192, 0.009, 0.01, 5],
  ["Antibes", "06600", 43.5901, 7.105, 0.008, 0.01, 4],
  ["Nice", "06100", 43.7238, 7.2565, 0.008, 0.008, 4],
  ["Cagnes-sur-Mer", "06800", 43.6656, 7.1495, 0.006, 0.008, 4],
  ["Grasse", "06130", 43.6486, 6.9303, 0.01, 0.014, 4],
  ["Cannes", "06400", 43.5574, 7.0156, 0.004, 0.01, 3],
  ["Le Cannet", "06110", 43.5731, 7.0042, 0.005, 0.011, 3],
  ["Vallauris", "06220", 43.5793, 7.0578, 0.007, 0.008, 3],
  ["Menton", "06500", 43.7831, 7.496, 0.006, 0.009, 2],
  ["Cannes", "06150", 43.5568, 6.9723, 0.004, 0.008, 2],
  ["Saint-Laurent-du-Var", "06700", 43.6801, 7.1822, 0.01, 0.004, 3],
  ["Mougins", "06250", 43.595, 6.9935, 0.009, 0.014, 2],
  ["Mandelieu-la-Napoule", "06210", 43.5479, 6.9345, 0.005, 0.005, 2],
  ["Vence", "06140", 43.722, 7.1133, 0.007, 0.011, 2],
  ["Villeneuve-Loubet", "06270", 43.6473, 7.1221, 0.008, 0.006, 2],
  ["Mouans-Sartoux", "06370", 43.6187, 6.9662, 0.008, 0.01, 1],
  ["Carros", "06510", 43.7801, 7.1968, 0.008, 0.008, 1],
  ["Valbonne", "06560", 43.6286, 7.0338, 0.01, 0.015, 1],
  ["Peymeinade", "06530", 43.6377, 6.8785, 0.007, 0.008, 1],
  ["Pégomas", "06580", 43.5941, 6.9289, 0.007, 0.005, 1],
  ["La Trinité", "06340", 43.7409, 7.3143, 0.006, 0.008, 1],
  ["Biot", "06410", 43.6262, 7.0902, 0.007, 0.012, 1],
  ["La Gaude", "06610", 43.72, 7.158, 0.01, 0.008, 1],
  ["Contes", "06390", 43.8053, 7.3208, 0.01, 0.01, 1],
  ["La Colle-sur-Loup", "06480", 43.682, 7.1066, 0.006, 0.008, 1],
  ["Roquebrune-Cap-Martin", "06190", 43.7638, 7.4701, 0.003, 0.007, 1],
  ["Beausoleil", "06240", 43.7446, 7.4216, 0.003, 0.005, 1],
  ["Tourrettes-sur-Loup", "06140", 43.714, 7.0528, 0.006, 0.015, 1],
  ["Tourrette-Levens", "06690", 43.7904, 7.2712, 0.01, 0.006, 1],
  ["Saint-Jeannet", "06640", 43.7461, 7.152, 0.003, 0.01, 1],
  ["Gattières", "06510", 43.7609, 7.1779, 0.004, 0.006, 1],
  ["Roquefort-les-Pins", "06330", 43.671, 7.0517, 0.008, 0.013, 1],
  ["Levens", "06670", 43.849, 7.2262, 0.009, 0.01, 1],
  ["Saint-Paul-de-Vence", "06570", 43.6931, 7.1208, 0.008, 0.006, 1],
  ["Colomars", "06670", 43.7602, 7.2183, 0.005, 0.008, 1],
  ["Le Rouret", "06650", 43.6765, 7.0119, 0.004, 0.006, 1],
] as const;

const WEIGHTED = PLACES.flatMap((p, i) => Array.from({ length: p[6] }, () => i));

const FAMILIES =
  "Barralis Giordan Cauvin Ciais Dalmasso Fulconis Giletta Isnardi Laugier Maurandi Orengo Pastorelli Raibaudi Rostagni Salvetti Tordo Viale Audoly Baudouin Bonfiglio Cagnoli Camous Castellan Cotta Curti Dozol Escoffier Faraut Gasiglia Ghigo Imberti Lanteri Malausse Massieri Olivari Passeron Pellegrin Ramella Rebuffel Ricolfi Sappia Teisseire Ughetti Vérola Zanetti Benamar Haddouche Ferreira Carvalho Meziane Tavares Khelil Moreau Garnier Rochas Pereira Mendes Belkacem Amrani Bouzidi Oliveira Santos Nunes Marchal Perrin Vasseur Colin Fontaine Bertin Guérin Masson Renaud Blanchet Carlier Aubanel Bressan Coppola Dutto Estève Fabrègues Galliano Honorat Jourdan Kaddour Lombardi Mouton Navarro Ollivier Pinelli Quiniou Roubaud Saïdi Trouche Urbani Vallet Willer Yahia Zunino Arnaudo Berthier Cassini Dumoulin Ettori Ferrero Gastaldi Hamdi Ivaldi Jacquemin Krief Leclerq Marengo Nègre Orsini Pittalis Rinaldi Sauvan Testanière Vian Wattel Armando Bovis Chabert Donadey Eymard Franchi Gioanni Hugues Icart Juvenal Laurenti Mallet Novaro Ortega Ponsard Rémond Siccardi Toselli Vassallo Baretti Cresp Durbec Fenoglio Garziglia".split(
    " ",
  );

/** Lieux des noms d'entreprise ; « @n » : la commune de PLACES où ce lieu existe. */
const SITES =
  "du Paillon@22|des Collines|de l'Estérel@14|du Loup@26|des Arènes|de la Vésubie@34|des Micocouliers|du Mercantour@34|des Baous@31|du Vallon|des Remparts|de la Siagne@21|des Restanques|du Malvan@15|de Fabron@2|de Cimiez@0|du Ray@4|de Bellet@2|de Carras@2|de la Brague@3|de la Cagne@5|des Mimosas|des Orangers|du Suquet@7|de la Tour|du Moulin|des Terrasses|du Clos|des Oliviers|des Pins|de la Fontaine|du Lavoir|des Vignes|de l'Olivier|des Genêts|du Belvédère|des Cèdres|de la Place|du Château@1|de la Ferrage|des Lauriers|du Piol@0|des Baumettes@0|de Gairaut@4|des Hauts de Vence@15|de Magnosc@6|de Plascassier@6|de la Bocca@11|du Riou@24|des Bréguières@8".split(
    "|",
  );

const FIRST_NAMES =
  "Karim Marc Nadia Paul Luca Sofiane Thierry Fabio Olivier Bruno Mehdi Stéphane Antonio Yanis Christophe Hugo Laurent Rachid Gilles Enzo Philippe Samir Julien David Carlos Romain Franck Ahmed Nicolas Pietro Sandrine Cédric Walid Jérôme Manuel Kevin Didier Anthony Sébastien Farid Loïc Régis Célia Dimitri Patrice Ivan Mathieu".split(
    " ",
  );

/** Noms du générateur qui existent vraiment dans le registre du 06 : jamais montrés. */
const TAKEN =
  "Orengo Électricité|Jardins de la Bocca|Lanteri Plomberie|Toitures de l'Estérel|Jardins de Plascassier|Plomberie de l'Olivier|Plomberie Pereira|Jardins de l'Olivier|Jardins de Fabron".split(
    "|",
  );

export type Named = {
  nom: string;
  trade: TradeKey;
  place: number;
  first: string;
  last: string;
  /** Nom tiré d'un lieu : sa commune ne change pas. */
  tied: boolean;
};

/** Entreprise fictive de rang `k` : nom, métier, commune et patron, toujours les mêmes. */
export function company(k: number): Named {
  const trade = MIX[(k * 7 + Math.floor(k / MIX.length)) % MIX.length] as TradeKey;
  const t = TRADES[trade];
  const last = FAMILIES[(k * 53) % FAMILIES.length] as string;
  const [site, home] = (SITES[(k * 19) % SITES.length] as string).split("@");
  const form = (k * 5 + Math.floor(k / 11)) % 9;
  const nom =
    form < 2
      ? `${t.noun} ${site}`
      : form === 2
        ? `${t.noun} ${last}`
        : form === 3
          ? `${last} & Fils`
          : `${last} ${t.after[(k + form) % 3]}`;
  return {
    nom,
    trade,
    place: form < 2 && home ? Number(home) : (WEIGHTED[(k * 29) % WEIGHTED.length] as number),
    first: FIRST_NAMES[(k * 17) % FIRST_NAMES.length] as string,
    last,
    tied: form < 2 && home !== undefined,
  };
}

/** Les `count` premières entreprises du générateur, sans doublon ni nom réservé. */
export function companies(count: number, reserved: readonly string[]): Named[] {
  const seen = new Set<string>([...TAKEN, ...reserved]);
  const list: Named[] = [];
  for (let k = 0; list.length < count; k++) {
    const c = company(k);
    if (seen.has(c.nom)) continue;
    seen.add(c.nom);
    list.push(c);
  }
  return list;
}

/** « Nom|métier|commune » : les entreprises choisies à la main, les plus vues de la démo. */
export function parsePicks(text: string, from = 0): Named[] {
  return text.split("\n").flatMap((line, i) => {
    const [nom, trade, place] = line.trim().split("|");
    if (!nom || !trade) return [];
    const k = from + i;
    return [
      {
        nom,
        trade: trade as TradeKey,
        place: Number(place),
        first: FIRST_NAMES[(k * 17 + 5) % FIRST_NAMES.length] as string,
        last: FAMILIES[(k * 53 + 7) % FAMILIES.length] as string,
        tied: true,
      },
    ];
  });
}

/** Les 45 artisans les plus récents de la conseillère, du plus ancien au plus récent. */
export const RECENT = `Plomberie des Oliviers|P|0
Façades Grassoises|F|6
Clim Antibes|C|3
Sols d'Azur|K|7
Couvreurs de Cimiez|R|0
Peinture Riquier|T|1
Menuiserie du Paillon|W|22
Bâtiment Saint-Roch|M|1
Électricité Magnan|E|0
Lumière & Réseaux|E|12
Élec Garibaldi|E|1
Clim Riviera|C|12
Mosaïque & Faïence|K|9
Atelier des Baous|W|15
Sanitaires Bonaparte|P|1
Plomberie Ségurane|P|1
Électricité du Château|E|1
Câblage Cimiez|E|0
Eau Chaude Riquier|P|1
Pierre & Chaux|M|6
Zinc et Tuiles|R|5
Bois Clair Menuiserie|W|3
Jardins du Malvan|J|5
Au Fil à Plomb|M|8
Niveau & Cordeau|M|3
Le Bon Enduit|F|6
Placo Riviera|G|7
Terrasses & Murets|M|15
Riviera Bains|P|7
Volets du Littoral|W|16
Aqua Levant|P|4
Carrelages de la Baie|K|5
Trois Phases|E|3
Pinceau d'Olivier|T|6
Fenêtres de Cagnes|W|5
Point Lumineux|E|0
Robinets & Compagnie|P|2
Froid du Levant|C|10
Tuiles & Chevrons|R|6
Courant Continu|E|7
Goutte à Goutte|P|0
Le Coin du Carreleur|K|3
Jardins des Arènes|J|4
Volts du Port|E|1
Chaud Devant|C|12`;

/** Inscriptions qui n'avancent plus depuis plusieurs jours. */
export const STALLED = `Électro Grasse|E|6
Toitures du Var|R|12
Maçons du Port|M|1
Peintures Cagnoises|T|5`;

/** Prospects du jour : rendez-vous et relances. Le premier est montré par le copilote. */
export const DAY = `Chauffage des Collines|C|0
Compas & Rabot|W|5
Toits de l'Estérel|R|14
Peinture du Sud|T|3
Vert Restanque|J|15
Couverture Niçoise|R|1
Maçonnerie Bellet|M|2
Carrelages des Arènes|K|0`;

/** Contacts chauds, puis inscriptions préparées pas encore terminées. */
export const HOT = `Plomberie du Port|P|1
Élec Riquier|E|1
Lignes & Volumes|W|5
Nuancier Sud|T|12
Souffle Frais|C|3
Joint Parfait|K|7`;
/** Le dernier contact chaud est à la frontière du secteur, dans le Var. */
export const HOT_CITY = "Fréjus";
export const PREPARED = `Cuivre & Laiton|P|3
Façades du Paillon|F|0
Serrurerie Masséna|S|0`;

const texts = (text: string) => text.split("\n");

/** Comptes rendus de visite et d'appel, par suite donnée. */
export const REPORTS = {
  rdv_pris:
    texts(`Vu sur un chantier, entre deux livraisons. Veut voir l'application en vrai, pas un prospectus. Rendez-vous à son dépôt.
Appel de dix minutes. Il travaille surtout avec le bouche-à-oreille et voudrait remplir les semaines creuses. Démo fixée avant sa tournée.
Sa compagne s'occupe des devis le soir : elle sera là au rendez-vous. Montrer le devis à la voix.
Déjà passé par une plateforme qui prenait une commission. Rassuré par l'abonnement fixe, il veut le voir écrit.
Croisé chez son grossiste. Curieux des demandes près de chez lui. On se voit au café, dix minutes.
Rappelé après 18 h, comme prévu. Il compare avec son logiciel de devis actuel. Démo sur son ordinateur.`),
  demo_faite:
    texts(`Démo faite sur son téléphone : le devis à la voix lui a plu. Attend d'en parler à son associé.
Démo d'un quart d'heure. Questions sur l'arrêt pendant l'essai et sur les zones. Je lui envoie le récapitulatif.
Il a dicté un devis d'essai pendant la démo. Doit retrouver son attestation décennale.
Très intéressé par l'agenda et les relances de devis. Veut commencer après son chantier en cours.
Démo à deux avec son fils, qui gère les papiers. Le fils est partant, le père veut réfléchir.
A aimé la fiche publique avec ses photos. Trouve l'offre à 350 € un peu chère, préfère commencer à 150 €.`),
  a_contacter: texts(`Sur un toit, pas disponible. Rappeler après 17 h.
Répondeur. Message laissé avec mon prénom et le nom de MENAO.
Au dépôt le matin avant 7 h 30, d'après son voisin d'atelier. Repasser tôt.
En congé jusqu'à lundi. Son équipe a pris ma carte.
Intéressé, mais en plein chantier. Préfère un message avant l'appel.
Atelier fermé le mercredi. Passer un autre jour.`),
  pas_interesse:
    texts(`Carnet plein jusqu'à l'été, ne cherche pas de clients. Reprendre contact à la rentrée.
Part à la retraite dans l'année. M'a donné le nom d'un confrère.
Ne travaille que pour des promoteurs, pas pour des particuliers.
Ne veut pas d'abonnement, quel que soit le prix. Resté très poli.
Vient de changer de logiciel, ne veut pas recommencer tout de suite.
Équipe trop petite pour prendre plus de chantiers en ce moment.`),
  inscrit: texts(`Inscrit sur place, photos des papiers comprises.
Inscription faite ensemble au café. Il finit sa présentation ce soir.
Il s'est inscrit seul avec mon lien, après la démo.
Dossier envoyé devant moi. Il a déjà choisi ses photos de chantiers.
Inscription sur sa tablette, avec la personne qui tient ses papiers. Tout était prêt.
A scanné mon QR code sur le chantier. J'ai complété les zones avec lui.`),
  suivi: texts(`Appel de suivi : il a répondu à ses deux premières demandes.
Premier devis envoyé avec la dictée. Il veut montrer l'application à son équipe.
Il ne voyait pas où régler sa zone. Fait ensemble au téléphone.
Content. Il demande des cartes de visite avec son QR code.
Un client l'a choisi : l'acompte est arrivé directement sur son compte.
Point avant la fin de son essai : il continue.`),
} as const;

export const OBJECTIONS = [
  "Encore une plateforme",
  "150 € par mois, c'est cher",
  "Je n'ai pas le temps",
  "Je ne veux pas m'engager",
  "Et si je ne reçois rien ?",
  "Mes clients, je les ai déjà",
] as const;

export const NOTES = [
  "Préfère être appelé tôt le matin, avant ses chantiers.",
  "Dépôt au fond de la cour, sonner deux fois.",
  "Demander la personne qui fait les devis : elle décide avec lui.",
  "Toujours au café du coin vers 7 h.",
  "Passe plus volontiers par message que par téléphone.",
  "Deux équipes, il est sur les chantiers le mardi et le jeudi.",
] as const;

export const STREETS = [
  "chemin des Restanques",
  "rue des Ateliers",
  "impasse du Four",
  "route des Carrières",
  "avenue des Artisans",
  "chemin du Vallon",
  "rue du Dépôt",
  "allée des Compagnons",
] as const;
