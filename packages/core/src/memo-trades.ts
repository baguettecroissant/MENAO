/**
 * Mémoire technique (F-401, ADR 0570) : ce qu'un métier écrit de sa façon de travailler. Ordre des
 * lots sur le chantier, matériel à cocher, étapes d'exécution et contrôles. L'artisan relit et
 * corrige tout dans Word : rien ici ne parle de lui, seulement de son métier.
 */
export type MemoTrade = {
  /** Rang du lot sur le chantier : le gros œuvre d'abord, les finitions ensuite. */
  phase: number;
  /** Matériel courant du métier, proposé à cocher ; rien n'est écrit sans son accord. */
  equipment: readonly string[];
  /** Étapes d'exécution, dans l'ordre. */
  steps: readonly string[];
  /** Contrôles faits par l'entreprise avant de livrer. */
  checks: readonly string[];
};

export const MEMO_TRADES: Readonly<Record<string, MemoTrade>> = {
  demolition: {
    phase: 0,
    equipment: [
      "Marteau perforateur et burineur",
      "Scie à matériaux avec aspiration",
      "Étais et madriers",
      "Goulotte à gravats",
      "Benne à gravats",
    ],
    steps: [
      "Repérage des réseaux, puis coupure de l'eau, de l'électricité et du gaz dans la zone.",
      "Protection des sols, des accès et des ouvrages conservés, et cloisonnement contre la poussière.",
      "Dépose des équipements et des revêtements, du haut vers le bas.",
      "Évacuation des gravats au fur et à mesure, sans stockage sur les planchers.",
      "Nettoyage et remise d'un support propre au lot suivant.",
    ],
    checks: [
      "Réseaux coupés et signalés avant de commencer",
      "Ouvrages conservés intacts",
      "Supports propres, prêts pour la suite",
    ],
  },
  terrassier: {
    phase: 1,
    equipment: [
      "Mini-pelle",
      "Chargeuse compacte",
      "Camion benne",
      "Plaque vibrante",
      "Niveau laser de chantier",
    ],
    steps: [
      "Relevé des réseaux enterrés d'après les récépissés, et marquage au sol.",
      "Implantation et repère de niveau, contrôlés avec le maître d'œuvre.",
      "Décapage puis terrassement par passes, avec tri de la terre végétale.",
      "Réglage et compactage du fond de forme, couche par couche.",
      "Évacuation des terres en excès et remise en état des abords.",
    ],
    checks: [
      "Niveaux et pentes au laser",
      "Fond de forme stable et compacté",
      "Réseaux signalés par un grillage avertisseur avant remblai",
    ],
  },
  macon: {
    phase: 2,
    equipment: [
      "Bétonnière",
      "Étais et banches",
      "Échafaudage roulant",
      "Niveau laser",
      "Marteau perforateur",
      "Scie à matériaux avec aspiration",
    ],
    steps: [
      "Implantation et traçage, contrôlés avant de monter.",
      "Étaiement et protections avant toute ouverture dans un mur porteur.",
      "Montage des maçonneries à joints décalés, chaînages et linteaux compris.",
      "Coulage du béton, vibration et cure selon la température.",
      "Décoffrage après durcissement, puis reprises et finition des supports.",
    ],
    checks: [
      "Aplomb, niveau et équerrage",
      "Ferraillage et enrobage avant coulage",
      "Cotes des réservations avec les autres lots",
    ],
  },
  couvreur: {
    phase: 3,
    equipment: [
      "Échafaudage avec garde-corps de toiture",
      "Monte-matériaux",
      "Harnais et lignes de vie",
      "Plieuse et cisaille à zinc",
      "Bâches de protection",
    ],
    steps: [
      "Mise en place de l'échafaudage et des protections collectives.",
      "Dépose de la couverture par zones, chaque zone bâchée le soir.",
      "Contrôle de la charpente et du support avant toute repose.",
      "Pose de l'écran, du litonnage et des éléments de couverture, du bas vers le haut.",
      "Traitement des rives, du faîtage, des noues et des raccords.",
    ],
    checks: [
      "Pente et recouvrement des éléments",
      "Raccords sur les cheminées et les fenêtres de toit",
      "Écoulement des gouttières et des descentes",
    ],
  },
  etancheur: {
    phase: 3,
    equipment: [
      "Chalumeau et extincteurs",
      "Rouleaux de marouflage",
      "Garde-corps provisoires",
      "Monte-matériaux",
      "Testeur d'humidité du support",
    ],
    steps: [
      "Contrôle du support : pente, planéité, propreté et humidité.",
      "Mise en place des protections contre les chutes et contre l'incendie.",
      "Pose du pare-vapeur et de l'isolant, à joints décalés.",
      "Pose du revêtement d'étanchéité, recouvrements contrôlés un par un.",
      "Traitement des relevés, des évacuations et des points singuliers.",
    ],
    checks: [
      "Hauteur des relevés",
      "Soudures et recouvrements",
      "Mise en eau ou arrosage avant la protection",
    ],
  },
  facadier: {
    phase: 4,
    equipment: [
      "Échafaudage de pied",
      "Filets et bâches de protection",
      "Machine à projeter",
      "Nettoyeur haute pression",
      "Règles et niveau laser",
    ],
    steps: [
      "Montage de l'échafaudage et protection des baies, des sols et des plantations.",
      "Sondage du support, piquage des parties qui sonnent creux et nettoyage.",
      "Reprise des fissures et des arêtes.",
      "Application des couches dans l'ordre et aux délais prévus par le fabricant.",
      "Finition par pans entiers, sans reprise visible.",
    ],
    checks: [
      "Adhérence du support",
      "Planéité et arêtes",
      "Teinte et finition validées sur un échantillon",
    ],
  },
  plaquiste: {
    phase: 5,
    equipment: [
      "Lève-plaque",
      "Niveau laser rotatif",
      "Visseuses à bande",
      "Échafaudage roulant",
      "Ponceuse girafe avec aspiration",
    ],
    steps: [
      "Traçage au sol, aux murs et au plafond, contrôlé avec les autres lots.",
      "Pose de l'ossature, avec renforts aux endroits des charges lourdes.",
      "Passage des réseaux et pose de l'isolant avant fermeture.",
      "Pose des plaques à joints décalés, plaques adaptées aux pièces humides.",
      "Bandes, enduit et ponçage, prêts à peindre.",
    ],
    checks: [
      "Entraxe de l'ossature et des vis",
      "Réseaux vérifiés avant de refermer",
      "Planéité et angles à la règle",
    ],
  },
  electricien: {
    phase: 6,
    equipment: [
      "Contrôleur d'installation électrique",
      "Rainureuse avec aspiration",
      "Perforateur",
      "Aiguille tire-fils",
      "Étiqueteuse pour tableau",
    ],
    steps: [
      "Mise hors tension et vérification d'absence de tension.",
      "Implantation des points avec le client ou le maître d'œuvre, pièce par pièce.",
      "Passage des gaines et des câbles, circuits séparés selon leur usage.",
      "Pose du tableau, des protections et du repérage de chaque circuit.",
      "Pose de l'appareillage après les finitions, puis essais.",
    ],
    checks: [
      "Continuité de la terre et résistance d'isolement",
      "Déclenchement des protections différentielles",
      "Repérage du tableau et schéma remis au client",
    ],
  },
  plombier: {
    phase: 6,
    equipment: [
      "Sertisseuse",
      "Pompe d'épreuve",
      "Poste à souder",
      "Carotteuse",
      "Caméra d'inspection de canalisation",
    ],
    steps: [
      "Coupure et vidange de la zone, avec maintien de l'eau dans le reste du logement si possible.",
      "Traçage des attentes et des évacuations d'après l'implantation des appareils.",
      "Pose des évacuations avec leur pente, puis des alimentations, fixées et calorifugées.",
      "Mise en pression des réseaux avant de refermer.",
      "Pose des appareils et de la robinetterie après les revêtements, puis mise en service.",
    ],
    checks: [
      "Épreuve d'étanchéité avant de refermer",
      "Pente et écoulement des évacuations",
      "Débit et température à chaque point d'eau",
    ],
  },
  climaticien: {
    phase: 6,
    equipment: [
      "Pompe à vide",
      "Station de récupération de fluide",
      "Manomètres et balance de charge",
      "Détecteur de fuites",
      "Carotteuse",
    ],
    steps: [
      "Validation de l'emplacement des unités, de l'évacuation des condensats et du passage des liaisons.",
      "Percements, supports antivibratoires et pose des unités.",
      "Tirage des liaisons frigorifiques isolées, des condensats et de l'alimentation dédiée.",
      "Épreuve sous pression, tirage au vide, puis mise en service.",
      "Réglage, mesure des températures et explication de l'usage au client.",
    ],
    checks: [
      "Étanchéité du circuit frigorifique",
      "Écoulement des condensats",
      "Températures et niveau sonore à la mise en service",
    ],
  },
  carreleur: {
    phase: 7,
    equipment: [
      "Coupe-carreaux électrique à eau",
      "Coupe-carreaux manuel grand format",
      "Malaxeur",
      "Niveau laser",
      "Croisillons autonivelants",
      "Aspirateur de chantier",
    ],
    steps: [
      "Contrôle du support : planéité, propreté et humidité, puis ragréage si nécessaire.",
      "Étanchéité sous carrelage dans les zones exposées à l'eau.",
      "Calepinage validé avant la pose : départ, coupes et alignement des joints.",
      "Pose au mortier-colle adapté au support et au format, avec double encollage si besoin.",
      "Joints après séchage, joints souples en périphérie, puis nettoyage.",
    ],
    checks: [
      "Planéité à la règle et alignement des joints",
      "Carreaux sondés : aucun ne sonne creux",
      "Pente vers l'évacuation des douches",
    ],
  },
  menuisier: {
    phase: 8,
    equipment: [
      "Scie plongeante sur rail",
      "Niveau laser",
      "Visseuses et perforateur",
      "Coins et presses de pose",
      "Aspirateur de chantier",
    ],
    steps: [
      "Prise de cotes sur place avant toute commande.",
      "Contrôle des supports, de l'aplomb et du niveau des réservations.",
      "Pose, calage et fixation des menuiseries.",
      "Calfeutrement et raccords contre les murs.",
      "Réglage des ouvrants, pose de la quincaillerie et des finitions.",
    ],
    checks: [
      "Aplomb, niveau et jeu régulier des ouvrants",
      "Fermeture et verrouillage",
      "Raccords continus et propres avec les murs",
    ],
  },
  serrurier: {
    phase: 8,
    equipment: [
      "Poste à souder",
      "Scie à ruban ou tronçonneuse à métaux",
      "Perforateur et scellement chimique",
      "Niveau laser",
      "Appareil de levage",
    ],
    steps: [
      "Relevé de cotes sur place et plan de fabrication soumis à validation.",
      "Fabrication en atelier, perçages compris, avant le traitement de surface.",
      "Traitement contre la corrosion et finition.",
      "Pose, réglage et fixation adaptée au support.",
      "Retouches de finition et essai des parties mobiles.",
    ],
    checks: [
      "Solidité des fixations",
      "Hauteur et vides des garde-corps",
      "Soudures et finition sans défaut",
    ],
  },
  peintre: {
    phase: 9,
    equipment: [
      "Ponceuse girafe avec aspiration",
      "Pistolet basse pression",
      "Échafaudage roulant",
      "Bâches et adhésifs de masquage",
      "Humidimètre",
    ],
    steps: [
      "Protection des sols, des menuiseries et du mobilier.",
      "Contrôle des supports : humidité, propreté et tenue des anciens fonds.",
      "Préparation : lessivage, grattage, rebouchage, enduit et ponçage.",
      "Impression adaptée au support, puis couches de finition aux délais du fabricant.",
      "Dépose des protections, retouches et nettoyage.",
    ],
    checks: [
      "Support sec avant peinture",
      "Aspect uniforme à la lumière rasante",
      "Teintes validées avant application",
    ],
  },
  paysagiste: {
    phase: 10,
    equipment: [
      "Mini-pelle",
      "Motoculteur",
      "Broyeur de végétaux",
      "Plaque vibrante",
      "Niveau laser",
    ],
    steps: [
      "Protection des arbres conservés et des accès.",
      "Terrassement léger, réglage des pentes et des écoulements.",
      "Pose des réseaux d'arrosage et d'éclairage avant les revêtements.",
      "Pose des sols, bordures et clôtures.",
      "Plantation à la bonne saison, paillage et premier arrosage.",
    ],
    checks: [
      "Écoulement de l'eau loin des façades",
      "Alignement et niveaux des sols",
      "Reprise des végétaux au premier passage",
    ],
  },
};

type Standard = {
  number: string;
  title: string;
  /** Ce que dit le poste (texte de recherche, sans accents) ; null : seulement si le CCTP la cite. */
  says: RegExp | null;
  /** Seulement dans ces métiers ; à défaut, partout. */
  trades?: readonly string[];
};

/**
 * Normes de mise en œuvre usuelles, d'après les listes de NF DTU publiées par la CAPEB (2026) et la
 * FFB. Seuls les numéros lus dans ces deux listes figurent ici.
 */
export const MEMO_STANDARDS: readonly Standard[] = [
  {
    number: "NF DTU 13.1",
    title: "Fondations superficielles",
    says: /\bfondations?\b|\bsemelles? filantes?\b/,
    trades: ["macon", "terrassier"],
  },
  {
    number: "NF DTU 13.3",
    title: "Dallages : conception, calcul et exécution",
    says: /\bdallages?\b/,
    trades: ["macon"],
  },
  {
    number: "NF DTU 20.1",
    title: "Ouvrages en maçonnerie de petits éléments : parois et murs",
    says: /\b(?:agglos?|parpaings?|briques?|maconneries?|blocs? (?:de |en )?beton)\b/,
    trades: ["macon"],
  },
  {
    number: "NF DTU 21",
    title: "Exécution des ouvrages en béton",
    says: /\bbeton (?:arme|banche|de)\b|\b(?:linteaux?|poutres?|poteaux?)\b/,
    trades: ["macon"],
  },
  {
    number: "NF DTU 25.1",
    title: "Enduits intérieurs en plâtre",
    says: /\benduits? (?:au |en |de )?platre\b/,
  },
  {
    number: "NF DTU 25.41",
    title: "Ouvrages en plaques de plâtre à faces cartonnées",
    says: /\bba ?1[38]\b|\bplaques? de platre\b|\bplaco\w*|\bcloisons?\b|\bfaux plafonds?\b|\bcontre cloisons?\b/,
    trades: ["plaquiste"],
  },
  {
    number: "NF DTU 25.42",
    title: "Doublages et habillages en complexes de plaque de plâtre et isolant",
    says: /\bcomplexes?\b.*\bdoublage\b|\bdoublages? (?:colles?|thermiques?)\b/,
  },
  {
    number: "NF DTU 26.1",
    title: "Travaux d'enduits de mortiers",
    says: /\benduits?\b/,
    trades: ["facadier", "macon"],
  },
  {
    number: "NF DTU 26.2",
    title: "Chapes et dalles à base de liants hydrauliques",
    says: /\bchapes?\b/,
  },
  { number: "NF DTU 31.1", title: "Charpente en bois", says: /\bcharpentes?\b/ },
  {
    number: "NF DTU 34.4",
    title: "Mise en œuvre des fermetures et stores",
    says: /\bvolets? (?:roulants?|battants?|coulissants?)\b|\bstores?\b/,
  },
  {
    number: "NF DTU 36.2",
    title: "Menuiseries intérieures et agencement, bois et autres matériaux",
    says: /\bblocs? portes?\b|\bportes? (?:interieures?|de placard)\b|\bplacards?\b|\bplinthes? (?:en )?(?:bois|mdf|medium)\b/,
    trades: ["menuisier"],
  },
  {
    number: "NF DTU 36.5",
    title: "Mise en œuvre des fenêtres et portes extérieures",
    says: /\bfenetres?\b|\bbaies? (?:vitrees?|coulissantes?)\b|\bportes? d ?entree\b/,
    trades: ["menuisier"],
  },
  {
    number: "NF DTU 39",
    title: "Travaux de vitrerie-miroiterie",
    says: /\bvitrages?\b|\bvitreries?\b|\bmiroiteries?\b/,
  },
  {
    number: "NF DTU 40.21",
    title: "Couverture en tuiles de terre cuite à emboîtement ou à glissement à relief",
    says: /\btuiles?\b.*\b(?:emboitement|mecaniques?)\b/,
  },
  {
    number: "NF DTU 40.22",
    title: "Couverture en tuiles canal de terre cuite",
    says: /\btuiles? canals?\b|\btuiles? rondes?\b/,
  },
  {
    number: "NF DTU 43.1",
    title: "Étanchéité des toitures-terrasses et inclinées avec éléments porteurs en maçonnerie",
    says: /\betancheite\b.*\b(?:terrasses?|toitures?|bicouche|monocouche)\b|\bbicouche\b/,
    trades: ["etancheur", "couvreur", "macon"],
  },
  {
    number: "NF DTU 43.5",
    title: "Réfection des ouvrages d'étanchéité des toitures-terrasses ou inclinées",
    says: /\brefection\b.*\betancheite\b/,
  },
  {
    number: "NF DTU 45.11",
    title: "Isolation thermique de combles par soufflage d'isolant en vrac",
    says: /\bisol\w+\b.*\b(?:soufflee?s?|soufflage|vrac)\b/,
  },
  {
    number: "NF DTU 51.2",
    title: "Parquets collés",
    says: /\bparquets?\b.*\bcoll(?:es?|ee?s?|age)\b/,
  },
  {
    number: "NF DTU 51.11",
    title: "Parquets flottants",
    says: /\b(?:parquets?|stratifies?)\b.*\b(?:flottante?s?|clipsee?s?|clips)\b/,
  },
  {
    number: "NF DTU 52.1",
    title: "Revêtements de sol scellés",
    says: /\b(?:carrelages?|carreaux|dalles?|paves?)\b.*\bscell\w+/,
    trades: ["carreleur", "macon"],
  },
  {
    number: "NF DTU 52.2",
    title: "Pose collée des revêtements céramiques et assimilés, pierres naturelles",
    says: /\bcarrelages?\b|\bfaiences?\b|\bgres cerame\b|\bmosaiques?\b/,
  },
  {
    number: "NF DTU 53.12",
    title: "Préparation du support et revêtements de sol souples",
    says: /\bsols? souples?\b|\blinoleum\b|\bmoquettes?\b|\b(?:lames?|dalles?|les?) (?:en )?(?:pvc|vinyles?)\b|\bpvc en les\b/,
  },
  {
    number: "NF DTU 54.1",
    title: "Revêtements de sol coulés à base de résine de synthèse",
    says: /\bresine\b.*\bsols?\b|\bsols?\b.*\bresine\b/,
  },
  {
    number: "NF DTU 58.1",
    title: "Plafonds suspendus modulaires",
    says: /\b(?:plafonds?|dalles?)\b.*\b(?:modulaires?|demontables?|minerales?|600 ?x ?600)\b/,
  },
  {
    number: "NF DTU 59.1",
    title: "Revêtements de peinture en feuil mince, semi-épais ou épais",
    says: /\bpeintures?\b(?! (?:de |du |des |pour )?sols?\b)/,
    trades: ["peintre"],
  },
  {
    number: "NF DTU 59.3",
    title: "Peinture de sols",
    says: /\bpeintures? (?:de |du |des |pour )?sols?\b/,
  },
  {
    number: "NF DTU 59.4",
    title: "Mise en œuvre des papiers peints et des revêtements muraux",
    says: /\bpapiers? peints?\b|\btoiles? de verre\b|\brevetements? muraux?\b/,
    trades: ["peintre"],
  },
  {
    number: "NF DTU 60.1",
    title: "Plomberie sanitaire pour bâtiments",
    says: /./,
    trades: ["plombier"],
  },
  {
    number: "NF DTU 60.33",
    title: "Canalisations en PVC : évacuation d'eaux usées et d'eaux vannes",
    says: /\bevacuations?\b|\beaux (?:usees|vannes)\b/,
    trades: ["plombier"],
  },
  {
    number: "NF DTU 60.5",
    title: "Canalisations en cuivre",
    says: /\bcuivre\b/,
    trades: ["plombier"],
  },
  {
    number: "NF DTU 61.1",
    title: "Installations de gaz dans les locaux d'habitation",
    says: /\bgaz\b/,
    trades: ["plombier"],
  },
  {
    number: "NF DTU 65.16",
    title: "Installations de pompes à chaleur",
    says: /\bpompes? a chaleur\b|\bpac\b|\bclimatis\w+|\b(?:mono|multi|bi|tri)?split\b/,
    trades: ["climaticien", "plombier"],
  },
  {
    number: "NF DTU 68.3",
    title: "Installations de ventilation mécanique",
    says: /\bvmc\b|\bventilation\b/,
  },
  {
    number: "NF DTU 70.1",
    title: "Installations électriques des bâtiments à usage d'habitation",
    // Un bureau ou une école n'est pas une habitation : seulement quand le CCTP la cite.
    says: null,
  },
  {
    number: "NF C 15-100",
    title: "Installations électriques à basse tension",
    says: /./,
    trades: ["electricien"],
  },
];
