/**
 * L'ouvrage qui répond à un poste d'appel d'offres (F-378, ADR 0548), dans la bibliothèque MENAO
 * ou parmi les lignes de l'entreprise. L'ordre de recherche est dans tender-prices.ts.
 *
 * La règle est sévère : un poste laissé « à chiffrer » vaut mieux que le prix d'un autre ouvrage.
 * Il faut la même unité, le même objet, le même geste (pose, dépose, réparation), le même endroit
 * et la même matière, une taille voisine, puis l'essentiel des mots du poste.
 */
import {
  type SearchableWork,
  searchText,
  textWords,
  type WorkIndex,
  workWords,
} from "./catalogue-search";

export type TenderPost = { designation: string; unit: string | null };
export type TenderWork = SearchableWork & { unit: string };

const setOf = (words: string): ReadonlySet<string> => new Set(workWords(words));

/**
 * Abréviations des cahiers des charges, dites en entier (« EP » suivi d'un nombre : épaisseur), et
 * unités en toutes lettres, dites en court.
 */
const SHORT_FORMS: readonly (readonly [RegExp, string])[] = [
  [/\bf(?:ourn(?:it)?)?\.? ?(?:et|&|\+|\/) ?p(?:ose)?\b\.?/gi, "fourniture et pose"],
  [/(\d) ?litres?\b/gi, "$1 L"],
  [/(\d) ?m[èe]tres?\b/gi, "$1 m"],
  [/(\d) ?centim[èe]tres?\b/gi, "$1 cm"],
  [/(\d) ?millim[èe]tres?\b/gi, "$1 mm"],
  [/(\d) ?watts?\b/gi, "$1 W"],
  [/(\d) ?amp[èe]res?\b/gi, "$1 A"],
  [/\bITE\b/gi, "isolation extérieure"],
  [/\bEP\b(?!\.? ?\d)/gi, "eaux pluviales"],
  [/\bEU\b/gi, "eaux usées"],
  // « Semelle BA 50 x 30 », mais pas la plaque « BA 13 ».
  [/\bBA (?=1[0358]\b(?! ?(?:cm|x)))/gi, "BA"],
  [/\bBA\b/gi, "béton armé"],
  [/\bGC\b/gi, "garde-corps"],
  [/\bPAC\b/gi, "pompe à chaleur"],
  [/\bGNT\b/gi, "grave"],
  [/\bVR\b/gi, "volet roulant"],
  [/\bhydro\b/gi, "hydrofuge"],
  [
    /\b(hydrofug(?:es?|ées?)\b[^,;]*?) (?:en|dans les|pour(?: les)?|des) (?:pièces?|locaux) humides?\b/gi,
    "$1",
  ],
  [/\bclim\b/gi, "climatisation"],
  [/\bvelux\b/gi, "fenêtre de toit"],
  [/\b(?:cumulus|ballon (?:d['’ ]eau chaude|ECS))\b/gi, "chauffe-eau"],
  [/\bballons? (?=thermodynamiques?\b)/gi, "chauffe-eau "],
  [/\bbac (?:à|de) douche\b/gi, "receveur de douche"],
  [/\bpellets?\b/gi, "granulés"],
  [/\bSEL\b/g, "étanchéité liquide"],
  [/\bPSE\b/g, "polystyrène"],
  [/\bdoubles? parements?\b/gi, "double peau"],
  [/\bbandes? (?:et|\+) enduits?\b/gi, "bandes à joints"],
  [
    /(\b(?:PVC|cuivre|PER|multicouche|diam[èe]tre)|Ø|\bdiam\.?) ?(\d{2,3})(?=[ ,;]|$)(?! ?(?:mm|cm|x|[+/])(?:[ \d,;]|$))/gi,
    "$1 $2 mm",
  ],
  [/\bPC(?= ?(?:\d{2} ?A\b|2P))/g, "prise de courant "],
  // L'eau froide ou l'eau chaude ne change pas le tube.
  [/\bE[FC]S? ?[/+&-] ?E[FC]S?\b/g, ""],
  [/\bvtx\b/gi, "vantaux"],
  [/\bOF\b/g, ""],
  // Le support habituel n'est pas l'ouvrage : « Ragréage sur dalle en béton armé ».
  [
    / sur (?:une? |la )?(?:dalle|chape|support|hérisson(?! et))(?: (?:en )?(?:béton(?: armé)?|ciment))?(?=[ ,;]|$)/gi,
    "",
  ],
  // La largeur des joints, le dosage du béton : pas la taille de l'ouvrage.
  [/\bjoints?(?: (?:de|d['’]une (?:largeur|épaisseur) de))? \d+(?:[.,]\d+)? ?mm\b/gi, "joints"],
  [/\bdos[ée]e?s? à \d+ ?kg(?: ?\/ ?m[3³])?/gi, ""],
  // La cloison courante, et le point lumineux d'un seul interrupteur.
  [/^(.*\bcloisons?\b.*?),? (?:sur )?ossature (?:métallique|en acier|galvanisée)s?/i, "$1"],
  [/\b(points? lumineux\b[^,;]*?),? (?:en |à |sur )?simple allumage\b/gi, "$1"],
  [
    /\bréseaux? d['’]alimentation(?: d['’]eau| (?:en )?eau)?(?: froide| chaude)?(?= en )/gi,
    "alimentation",
  ],
  [/\bravalement (?:par|en) peinture\b/gi, "peinture de façade"],
  [/\b((?:doublage|contre-cloison|habillage|plafond)s?\b.*?\bossature) métallique\b/gi, "$1"],
  // Protection à l'eau sous carrelage, sous son nom de norme.
  [
    /\b(?:SPEC\b|[Ss]ystèmes? de protection à l['’]eau)(?: sous carrelage)?/g,
    "étanchéité liquide sous carrelage",
  ],
  [/\b(?:résistance|stabilité|tenue) au feu\b/gi, "coupe-feu"],
  [/ au droit (?:de la |de l['’]|des |de |du )[^\s,;]+/gi, ""],
  // Le revêtement se nomme par sa matière.
  [/\brevêtements? de sols? en (?=grès|carrel)/gi, "carrelage de sol en "],
  [/\brevêtements? mura(?:l|ux) en (?=fa[iï]ence)/gi, ""],
  [/\brevêtements? mura(?:l|ux) en (?=grès|carrel)/gi, "carrelage mural en "],
  [/\bcarreaux de (?=grès)/gi, "carrelage en "],
  [/\bcarreaux de (?=fa[iï]ence)/gi, ""],
  // « Ragréage sous sol souple » : le sol à venir n'est pas l'ouvrage.
  [
    / (?:sous|avant)(?: la)?(?: pose)?(?: d['’]un| de| du)? (?:revêtements? de )?sols? souples?\b/gi,
    " de sol",
  ],
  [/\b(?:revêtements? de )?sols? souples?\b/gi, "sol PVC"],
  [/\btuiles? mécaniques?\b/gi, "tuiles à emboîtement"],
  // Une tuile est en terre cuite, sauf si l'architecte écrit « béton ».
  [/\b((?:couvertures?|toitures?)\b[^,;]*?\btuiles?\b[^,;]*?) (?:en |de )?terre cuite\b/gi, "$1"],
  [/\bfaîtages? à sec en tuiles?\b/gi, "faîtage à sec"],
  [/\bbéton moulé\b/gi, "béton"],
  [/\bdallages? (?:en )?(?=béton désactivé)/gi, "allée en "],
  [/\brevêtements? (?:de sol )?en (?=enrobé)/gi, ""],
  [/\bdoubles? plaques?(?: BA ?13)? (?:de chaque côté|par face|par parement)/gi, "double peau"],
  [/\b(portes?\b[^,]*?) à peindre\b/gi, "$1"],
  [/\b(portes? d['’]entrée\b[^,]*?) pleines?\b/gi, "$1"],
  [/\bportes? (intérieures? )?(?=isoplanes?)/gi, "bloc-porte $1"],
  [/\bmeubles?[- ](?:sous[- ])?vasques?\b/gi, "meuble de salle de bains avec vasque"],
  [/\bsorties? de câbles? (?=\d{2} ?A\b)/gi, "circuit "],
  [/\bU ?1000 (?=R2V|RO2V)/gi, ""],
  [/\bsous conduits?(?: ICTA| IRL)?\b/gi, "sous gaine"],
  [/\b(?:entre|sous|entre et sous) chevrons\b/gi, ""],
  // Composition d'un vitrage : « 4/16/4 ».
  [/\b\d{1,2}(?:\.\d)?\/\d{1,2}\/\d{1,2}(?:\.\d)?\b/g, ""],
  [/\bimpression (?:\+|et) (?=(?:2|deux|3|trois) couches)/gi, "peinture, impression et "],
  [/\b[23]P ?\+ ?(?:N ?\+ ?)?T\b/gi, ""],
  // Les déposes (F-409, ADR 0578). La décharge n'est pas l'ouvrage : « évacuation en décharge ».
  [/\bgravois\b/gi, "gravats"],
  [
    /(évacuations?(?: (?!mise\b)[^\s,;]+)*?) (?:à|en|vers)(?: la| une)? décharges?(?: (?:publique|agréée|contrôlée)s?)*/gi,
    "$1",
  ],
  [/\bcloisons? légères?\b/gi, "cloison en plaques de plâtre"],
  [/\b(déposes? (?:de |des )?)menuiseries? extérieures?\b/gi, "$1fenêtre"],
  [/\b(déposes? (?:de |des |d['’])?)(?:appareils?|équipements?) sanitaires?\b/gi, "$1lavabo"],
  [
    /\b(déposes? (?:de |des |d['’])?portes?\b[^,;]*?) (?:et|avec) (?:leurs? )?huisseries?\b/gi,
    "$1 avec cadre",
  ],
  // Les mêmes ouvrages, sous leur autre nom.
  [/\bchapes? (?:de |en |au )?(?:mortier de )?ciment\b/gi, "chape au mortier de ciment"],
  [/élévations? (?:de murs? )?en (?=blocs?|agglos?|parpaings?|briques?|maçonnerie)/gi, "mur en "],
  // Le format d'un bloc : seule son épaisseur fait celle du mur.
  [/\b(\d{2}) ?x ?(?:19|20|25) ?x ?(?:40|50)\b/gi, "de $1 cm"],
  [/^(.+?),? (?:en )?plus[- ]value$/i, "plus-value $1"],
  [/\bcommandes? (?:en |de |d['’]un )?simple allumage\b/gi, "interrupteur simple"],
  [/\bchutes? (?:(?:EU|EV|EU ?\/ ?EV|EV ?\/ ?EU) )?(?:en )?(?=PVC\b)/gi, "évacuation en "],
  [/\bpioch(?:age|ement)s?\b/gi, "piquage"],
  [/\bcouvertures? (?:en )?(?=bacs? aciers?\b)/gi, ""],
  [/\blessivages? (?:des |d['’])anciens fonds\b/gi, "lessivage de murs"],
  [/\bcarrelages?(?: extérieurs?| de terrasses?)?(?= sur plots\b)/gi, "dalles de grès"],
  [/\b(?:soffites?|coffres?(?= .*(?:gaines?|VMC)))\b/gi, "caisson bas de plafond"],
  [/\bcaissons? (?=horizonta|vertica)/gi, "coffrage "],
  [/\bcoffres? d['’]habillage\b(?=.*\bdescentes?\b)/gi, "coffrage vertical"],
  [/\bempierrements? (?:en |de )?(?=grave)/gi, "couche de forme en "],
  [/\bgraves? non traitées?\b/gi, "grave concassée"],
  [/\b(déposes? (?:de |du |des |d['’]un )?)(?:parquet|stratifié)s? (?=flottants?\b)/gi, "$1sol "],
  [/étagères? (?=en mélaminé)/gi, "tablette murale "],
  [/\bgaines? circulaires?\b/gi, "conduit rigide"],
  [/\bgalva\b/gi, "galvanisé"],
  [/\bbaies? de brassage\b/gi, "coffret de brassage"],
  [/\bdalles? marines?\b/gi, ""],
  [/\btuyaux? (?=PVC\b)/gi, "canalisation "],
  [/\bterrassements? en (?=rigoles?|tranchées?|puits)/gi, "fouille en "],
  [/étanchéités? (?:en |par )?(?:membranes? )?EPDM\b/gi, "membrane EPDM"],
  [/(étanchéités?) (?:des? |de la |en |sur )?(?:la )?toitures?[- ]terrasses?\b/gi, "$1"],
  // « Étanchéité bicouche sur isolant PIR 120 mm » : le complexe entier, isolant compris.
  [/étanchéités? (bicouche\b[^,;]*?) sur isolants?\b/gi, "toit plat isolé $1"],
  [/\btoitures?[- ]terrasses?\b/gi, "toit plat"],
  [/\b(?:PUR|PIR)\b/g, "polyuréthane"],
  // La grosseur des grains : « GNT 0/31,5 », « enrobé 0/10 ».
  [/ 0 ?\/ ?\d{1,3}(?:[.,]\d)?(?=[ ,;)]|$)/g, ""],
  [/^((?:(?!climatis).)*)\bmono-?splits?\b/i, "$1climatiseur mural"],
  [/\bmultisplits?\b/gi, "multi-split"],
  [/\bunités? extérieures?\b/gi, "groupe extérieur"],
  [/\bdistributions? (?:en )?(?:tubes? )?(?=multicouche|cuivre|PER\b)/gi, "alimentation en tube "],
  [
    /\balimentations? électriques? (?:d['’]une? |du |de la |de l['’]|des |de |pour )?/gi,
    "circuit pour ",
  ],
  [/\breprises? (?=(?:de |des |d['’]une )?fissures?\b)/gi, "traitement "],
  [
    /\bréfection ((?:complète |totale )?)(?:de |de la |des )?couvertures?\b/gi,
    "réfection $1de toiture",
  ],
  [
    /échafaudages? (?:tubulaires?|de pieds?|fixes?|multidirectionnels?)\b/gi,
    "échafaudage de façade",
  ],
];
/** « 10 à 15 cm », ou « 10 A 15 CM » en capitales : une fourchette, pas dix ampères. */
const TO =
  /(\d ?(?:mm|cm|m|k?w|kva|l)?) (?:à(?=\s)|a(?= \d+(?:[.,]\d+)? ?(?:mm|cm|m)\b(?![²³])))/gi;
/** « Dépose et évacuation d'une fenêtre » : la fenêtre, pas l'évacuation. */
const REMOVED = /\b(dépose|démolition|enlèvement) et évacuation(?= (?:de|du|des|d['’]))/gi;
const ranged = (designation: string) =>
  designation.normalize("NFC").replace(TO, "$1 jusque").replace(REMOVED, "$1");
/** Où se fait l'ouvrage, sans rien dire de lui : « — Salle d'eau », « Localisation : chambres ». */
const WHERE = /\s—\s.*$|\blocalisation\b.*$/is;
/** Le nom du poste en toutes lettres ; « E.P. » vaut « EP ». */
export const spelledOut = (designation: string): string =>
  SHORT_FORMS.reduce(
    (text, [short, full]) => text.replace(short, full),
    ranged(designation.replace(WHERE, "")).replace(/\b([A-Z])\.([A-Z])\.?(?![A-Za-z])/g, "$1$2"),
  );

/** Formules d'un cahier des charges, qui ne disent rien de l'ouvrage. */
const PADDING = setOf(
  "fourniture fourni fournie fournir pose posee colle collee mise oeuvre compris comprise comprenant inclus type genre suivant selon plan cctp article lot ouvrage ensemble ens dito idem toute sujetion prevoir creer cree creee creation realiser realisation installer installation poser execution confection place traditionnel standard classique acrylique appareillage blanc blanche interieur interieure existant existante diametre diam dn epaisseur ep hauteur ht h largeur longueur dimension format jusque x",
);

/**
 * Précisions d'exécution d'un poste d'architecte (F-394, ADR 0563) : « …, collé au mortier-colle C2,
 * joints de 3 mm, compris découpes et sujétions ». Dites après l'ouvrage, elles départagent sans
 * jamais l'écarter.
 */
const DETAILS = setOf(
  "primaire accrochage joint jointoiement mortier decoupe coupe chute perte sujetion fixation vis cheville raccord raccordement collier bande enduit lissage poncage impression rebouchage egrenage epoussetage preparation baguette angle profil profile corniere rive suspente fourrure parement renfort calfeutrement armature treillis soude coffrage ferraillage vibration chainage raidisseur hourde liteau ecran toiture hpv egout faitage crochet naissance dauphin coude lit sable grillage avertisseur remblai decharge agreee evacuation gravat gravois dechet chargement terre poteau scellement pare vapeur releve nettoyage haute pression reprise finition teinte coloris couleur choix architecte maitre ouvrage ral quincaillerie huisserie habillage seuil serrure bonde siphon flexible barre abattant fermeture douce cuvette bride plaque commande groupe securite boite encastrement saignee cablage gaine icta douille dcl interrupteur differentiel disjoncteur divisionnaire bouche sortie classement upec norme nf dtu marque equivalent similaire tache essai service mise liaison unite conforme technique avis fabricant recommandation support protection periphere peripherique argon vitrage talochee gratte grattee usine verni vernie etagere penderie larmier",
);
/** La pièce ne change pas l'ouvrage : « Faïence sur murs de salle d'eau ». */
const ROOM =
  /\b(?:murs?|sols?|plafonds?) (?:de la |des |de |du |d )(salles? d eau|salles? de bains?|cuisines?|chambres?|sejours?|circulations?|pieces? (?:humides?|seches?)|logements?)\b/g;
/** Où les précisions commencent. */
const TAIL =
  /,|;|\(|\b(?:y ?compris|compris|yc|y\/c|inclus|et (?:[ée]vacuation|mise en d[ée]charge|de (?:la|sa|leur) colle))\b/i;
/** Classements et qualités de produits : « U3 P3 E2 C2 », « C25 », « T24 ». */
const GRADE = /^(?:[ucept]\d{1,2}[a-z]?|u\dp\d\w*|c\d+e\w*)$/;

/** En tête d'un nom, avant l'objet : « Création d'une prise », « Dépose de cloisons ». */
const LEADS = setOf(
  "refection remise application traitement depose deposer demolition demolir demontage demonter arrachage enlevement enlever decollage decollement retrait remplacement remplacer reparation reparer reprise depannage entretien nettoyage lavage supplement majoration value plantation couche passe complet complete faux simple habillage doux douce",
);
/** Mots trop larges pour nommer l'objet à eux seuls : « Bloc-porte », « Alimentation en tube ». */
const VAGUE = setOf(
  "bloc alimentation canalisation reseau systeme kit element appareil unite groupe module panneau plaque bande ligne equipement amenagement",
);

/** Parmi eux, ceux qui nomment pourtant la chose entière : un bloc-porte est une porte. */
const WHOLE = setOf("bloc kit systeme appareil equipement");

/**
 * Le geste, dit en tête du nom. Un remplacement se compare à une pose ; une dépose, une
 * réparation, un nettoyage ou un supplément ne se comparent qu'à eux-mêmes.
 */
const GESTURES: readonly (readonly [string, RegExp])[] = [
  [
    "depose",
    /^(?:\S+ )?(?:depose|deposer|demolition|demolir|demontage|arrachage|enlevement|decollage|decollement|retrait|curage)\b|\ba (?:deposer|demolir|demonter|enlever)\b/,
  ],
  [
    "reparation",
    /^(?:\S+ )?(?:reparation|reprise|depannage|entretien|recherche|debouchage|reglage)\b|\ba (?:reparer|reprendre)\b/,
  ],
  ["refection", /^(?:\S+ )?refection\b/],
  ["nettoyage", /^(?:\S+ )?(?:nettoyage|lavage|desinfection|demoussage)\b/],
  ["supplement", /^(?:plus value|supplement|majoration)\b/],
  ["pose seule", /\b(?:pose seule|fournie?s? par le client)\b/],
  ["nu", /\bnue?s?\b/],
];
/** Autres travaux qui portent leur nom : « Ouverture d'une boîte aux lettres » n'en pose pas une. */
const ACTS =
  /^(?:(?:creation|realisation) (?:(?:d|de|des|du|l|la|le|les|une?) )*)?(ouverture|fermeture|reglage|verification|controle|diagnostic|mise en service|deplacement|raccordement|motorisation|revision|ramonage|detartrage|vidange|purge|refixation|restauration|transformation|location|taille|abattage|elagage|demarches?)\b/;
const gestureOf = (text: string): string | null =>
  GESTURES.find(([, said]) => said.test(text))?.[0] ?? ACTS.exec(text)?.[1] ?? null;
const REPLACEMENT = /^(?:\S+ )?(?:remplacement|remplacer|changement)\b|\ba (?:remplacer|changer)\b/;

const MATERIALS =
  "brique cellulaire bois pvc aluminium alu acier inox cuivre zinc fonte per multicouche pierre tuile ardoise parpaing marbre beton resine ceramique composite epdm bitume fer metal metallique";
const MATTERS = setOf(`${MATERIALS} platre mortier ciment gres laine verre`);
/**
 * Endroits, matières, énergies et modèles qui s'excluent : une peinture de murs ne chiffre pas un
 * plafond, ni une couverture en tuiles une couverture en zinc.
 */
const PLACES = setOf(
  "mur plafond plancher sol plinthe porte fenetre volet facade toiture escalier terrasse balcon",
);
const USUAL = setOf("mur sol mural murale metal metallique");
/** Sans précision, la matière courante : une fenêtre, une porte d'entrée sont en PVC. */
const USUAL_MATTER: Readonly<Record<string, string>> = {
  fenetre: "pvc",
  entree: "pvc",
  evacuation: "pvc",
};
const MATTER = setOf(MATERIALS);
const ENERGIES = setOf("gaz fioul electrique granule solaire");
const KINDS = [
  MATTER,
  ENERGIES,
  setOf("mural murale gainable cassette console"),
  setOf(
    "battant battante coulissant coulissante basculant basculante sectionnel sectionnelle pliant pliante",
  ),
];
/** Variantes qui s'excluent : un parquet collé n'est pas flottant, une âme pleine pas alvéolaire. */
const VARIANTS = [
  setOf("colle collee flottant flottante cloue clouee"),
  setOf("alveolaire pleine tubulaire"),
  setOf("canal romane mecanique moule plate"),
  setOf("haute basse"),
];
/** Une matière ou une qualité dite autrement : un mélèze est du bois, une tôle de l'acier. */
const OTHER_NAMES: ReadonlyMap<string | undefined, ReadonlySet<string>> = new Map(
  Object.entries({
    bois: "mdf medium chene hetre sapin epicea pin meleze douglas cedre cedar frene contreplaque osb",
    aluminium: "alu",
    alu: "aluminium",
    acier: "metal metallique tole fer",
    metal: "metallique fer acier inox aluminium alu fonte zinc cuivre tole",
    metallique: "metal fer acier inox aluminium alu fonte zinc cuivre tole",
    parpaing: "beton agglo",
    acoustique: "phonique",
    phonique: "acoustique",
    hydrofuge: "hydrofugee",
    ossature: "fourrure montant",
    isolation: "isolant",
    isolant: "isolation",
    isole: "isolant isolante isolation laine",
    vitre: "verre vitrage",
    vitree: "verre vitrage",
    robinetterie: "mitigeur robinet melangeur",
    mitigeur: "robinetterie",
    huisserie: "cadre",
    emboitement: "moule marseille",
  }).map(([matter, names]) => [workWords(matter)[0], setOf(names)]),
);
/** Ce qui suit complète l'objet sans le nommer : « Douche à l'italienne avec siphon ». */
const COMPLEMENT = /\b(?:avec|y ?compris|compris|yc|y\/c|inclus|pour)\b/i;

/** Exigences qui changent le prix : le poste et l'ouvrage les disent tous deux, ou aucun. */
const DEMANDS = [
  /\b(?:coupe feu|pare flamme|cf ?\d|ei ?\d{2,3}|intumescente?|incendie|desenfumage)\b/,
  /\b(?:blindee?|anti effraction|a2p)\b/,
  /\bamiante/,
  /\b(?:mur|murs) porteurs?\b/,
  /\bmixtes?\b/,
  /\bsur isolants?\b/,
  /\bportails?\b/,
];
/** Un autre objet, dit en deux mots : l'ouvrage doit les dire aussi. */
const OTHER_THINGS =
  /\b(?:fenetres? de toit|portes? de (?:garage|cave|placard|service)|double flux|air (?:eau|air))\b/;
/** Qualités qui font le prix : demandées par le poste, l'ouvrage doit les dire. */
const QUALITIES = setOf(
  "etanche antiderapant antiderapante motorise motorisee acoustique phonique hydrofuge hydrofugee chauffant chauffante thermostatique inertie ossature rampant exotique venant vinyle stratifie stratifiee contrecolle contrecollee massif massive isole isolee vitre vitree galandage",
);
/** Courant ou non, un ouvrage phonique se demande toujours. */
const SILENT = /\b(?:phonique|acoustique)s?\b/;
/** Conditions particulières de l'ouvrage : à éviter quand le poste n'en parle pas. */
const PARTICULAR =
  /\b(?:supplementaires?|au plafond|rampant|diagonale|etroite?|acces|en pente|apres|enterree?|d exterieur|fer forge|ilot|sureleve|partiel(?:le)?|petite surface|garage double|de camions?|toiture jardin|wc suspendu|ecran immediat|haut de gamme|a bancher|exotique|connectee?|tendue?|repliable|de cave|sur (?:une? |l )?ancien(?:ne)?|(?:cloison|bati support|rail) existante?|renforcee?|par (?:marche|point|niveau|metre|jour|mois|element|semaine|personne))\b/g;
/** Deux façons de faire le même ouvrage, à des prix différents : l'une ne chiffre pas l'autre. */
const OTHER_WAYS: readonly (readonly [RegExp, RegExp])[] = [
  [/\b(?:trois|3) couches\b|\btraditionnels?\b/, /\b(?:monocouche|mince)\b/],
  [/\bhorizonta(?:l|le|les|ux)\b/, /\bvertica(?:l|le|les|ux)\b/],
  [/\bvertica(?:l|le|les|ux)\b/, /\bhorizonta(?:l|le|les|ux)\b/],
];
/** « Panneau stratifié, aspect bois » : ce qu'il imite n'est pas sa matière. */
const LOOKS = /\b(?:aspect|imitation|effet|facon) ([a-z]+)/;
/** Le moyen employé, dit avant l'ouvrage : « Démolition à la mini-pelle d'un dallage ». */
const MEANS = /\b(?:a la (?:mini )?(?:pelle|main)|au (?:marteau piqueur|brise roche)|a l engin)\b/g;
/** Ce qui accompagne un appareil sans être lui. */
const ACCESSORIES = setOf("support socle bac housse cache coffre fixation attente");
/** Sans engin : bien plus cher, à ne retenir que si le poste le dit. */
const BY_HAND = /\b(?:a la main|sans acces|brouette)\b/;
/** Une pièce d'une installation, nommée avant elle. */
const PIECES = setOf("groupe unite module element");
const HOME = /\bt[1-7]\b/;
/** Du neuf et de l'ancien : ni le même travail, ni le même prix. */
const NEW = /\bneu(?:f|ve)s?\b/;
const OLD = /\b(?:renovation|ancien(?:ne)?s?|existante?s?|vieux)\b/;
/** Ampleur d'un forfait : « logement jusqu'au T3 », « jardin d'environ 100 m² ». */
const SCOPE = /\b(?:\d+(?:\.\d+)?m2|t\d|environ|jusqu)\b/;
const READY = /\b(?:deja|en attente)\b/;
/** Postes que l'entreprise ne chiffre pas. */
const NOT_ASKED = /\b(?:pour memoire|hors lot|a conserver)\b/;
/** « Rebouchages et raccords », « Divers percements » : au forfait, seul l'artisan sait combien. */
const SUNDRIES =
  /^(?:(?:tou(?:s|te|tes)|divers(?:es)?|petite?s?|les|de|et|finition|trous?|rebouchages?|raccords?|retouches?|reprises?|calfeutrements?|scellements?|percements?|sujetions?)(?: |$))+$/;
/** Frais du chantier lui-même : leur montant dépend du marché, jamais d'un ouvrage. */
const SITE_COSTS = /\b(?:chantier|prorata|doe|ppsps|etudes?|reception|essais?)\b/;

type Span = { min: number; max: number };
type Sizes = {
  /** Mesures par nature : longueurs en millimètres, puissances en watts, nombre de « départs »… */
  scales: Map<string, Span[]>;
  /** « 60 x 60 », « 240 x 215 » : largeur et hauteur en millimètres. */
  formats: (readonly [Span, Span])[];
  /** Nombres du nom déjà compris comme des tailles. */
  words: Set<string>;
};

const SCALES: ReadonlyMap<string, readonly [string, number]> = new Map([
  ["mm", ["longueur", 1]],
  ["cm", ["longueur", 10]],
  ["m", ["longueur", 1000]],
  ["w", ["puissance", 1]],
  ["kw", ["puissance", 1000]],
  ["kva", ["puissance", 1000]],
  ["l", ["contenance", 1]],
  ["a", ["intensite", 1]],
  ["kg", ["masse", 1]],
]);
const scaleOf = (unit: string) => SCALES.get(unit) ?? ["", 1];
const COUNTED = ["un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix"];
/** « 6 départs », « deux faces » : le nombre d'éléments compte, sauf celui des couches. */
const COUNT = /(<)?\b(?:(\d{1,2}) jusque )?(\d{1,2}) ([a-z]{3,})\b/g;
const NOT_COUNTED = /^(?:jusque|couche|passe|fois|heure|jour|mois|an|pouce)/;
const N = String.raw`(<)?\b(\d+(?:\.\d+)?)`;
const FORMAT = new RegExp(`${N}(mm|cm|m)? x (?:h |ht |l )?${N}(mm|cm|m)?\\b`, "g");
const RANGE = new RegExp(
  `${N}(mm|cm|m|kw|kva|w|l|a|kg)? jusque ${N}(mm|cm|m|kw|kva|w|l|a|kg)\\b`,
  "g",
);
const MEASURE = new RegExp(`${N}(mm|cm|m|kw|kva|w|l|a|kg)\\b`, "g");
const DIAMETER = new RegExp(
  `\\b(?:diametre|diam|dn)(?: de)? ${N}(mm|cm|m)?(?!\\S)|${N}(mm|cm|m) de diametre\\b`,
  "g",
);
/** « Jusqu'à 40 cm » : la plus petite taille couverte, en part de la plus grande. */
const DOWN_TO = 0.35;

/** Tailles écrites dans un nom, ramenées à la même unité. */
function sizesOf(designation: string): Sizes {
  const scales = new Map<string, Span[]>();
  const formats: [Span, Span][] = [];
  const words = new Set<string>();
  const add = (scale: string, size: Span) =>
    scales.set(scale, [...(scales.get(scale) ?? []), size]);
  const span = (upTo: string | undefined, size: number): Span => ({
    min: upTo ? size * DOWN_TO : size,
    max: size,
  });
  const both = (_: string, a: string, b: string) => String(+a + +b);
  // « Cloison 98/48 avec 45 mm de laine » : son épaisseur est de 98 mm.
  const [, partition] = /\b(\d{2,3}) ?\/ ?(?:36|48|62|70|90|100)\b/.exec(designation) ?? [];
  let text = searchText(
    designation
      .replace(/[øØ⌀]/g, " diametre ")
      .replace(/×/g, " x ")
      .replace(/(\d(?: ?[cm]?m)?)x(?=\d)/gi, "$1 x ")
      // « Laine 140 + 75 mm » : deux couches, 215 mm en tout.
      .replace(/\b(\d{2,3}) ?\+ ?(\d{2,3})(?= ?mm)/g, both),
  )
    // « 1 500 W » : le millier s'écrit avec une espace.
    .replace(/\b(\d{1,2}) (\d{3})(w|l|kg|mm)\b/g, "$1$2$3")
    // « Jusqu'à 40 cm » couvre aussi les tailles plus petites.
    .replace(/\bjusqu a (?=[\d]|(?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix)\b)/g, "<");
  text = text.replace(
    FORMAT,
    (_, lessA, a: string, unitA: string, lessB, b: string, unitB: string) => {
      const unit = unitB ?? unitA;
      for (const word of [a, a + (unitA ?? ""), b, b + (unitB ?? "")]) words.add(word);
      // Sans unité, « 60 x 60 » est en centimètres et « 100 x 50 » peut être en millimètres.
      for (const factor of unit ? [scaleOf(unit)[1]] : [1, 10]) {
        formats.push([span(lessA, +a * factor), span(lessA ?? lessB, +b * factor)]);
      }
      return " ";
    },
  );
  text = text.replace(
    RANGE,
    (_, _less, from: string, unitFrom: string | undefined, _also, to: string, unit: string) => {
      const [scale, factor] = scaleOf(unit);
      for (const word of [from, from + (unitFrom ?? ""), to, to + unit]) words.add(word);
      add(scale, { min: +from * scaleOf(unitFrom ?? unit)[1], max: +to * factor });
      return " ";
    },
  );
  text = text.replace(DIAMETER, (_, ...said: (string | undefined)[]) => {
    const [less, value = "", unit = "mm"] = said[1] ? said : said.slice(3);
    for (const word of [value, value + unit]) words.add(word);
    add("diametre", span(less, +value * scaleOf(unit)[1]));
    return " ";
  });
  for (const [, less, value = "", unit = ""] of text.matchAll(MEASURE)) {
    const [scale, factor] = scaleOf(unit);
    words.add(value + unit);
    add(scale, span(less, +value * factor));
  }
  if (partition) scales.set("longueur", [{ min: +partition, max: +partition }]);
  const counted = text
    .replace(/\bune\b/g, "un")
    .replace(/[a-z]+/g, (word) => (COUNTED.includes(word) ? `${COUNTED.indexOf(word) + 1}` : word));
  for (const [, less, from, value = "", thing = ""] of counted.matchAll(COUNT)) {
    if (NOT_COUNTED.test(thing)) continue;
    // « EI 60 à 2 vantaux » n'est pas une fourchette.
    const range = from && +from < +value ? { min: +from, max: +value } : span(less, +value);
    add(thing.replace(/(?:s|x|il)$/, ""), range);
  }
  return { scales, formats, words };
}

/** Écart de taille admis entre le poste et l'ouvrage. */
const NEAR = 1.35;
/** Écart compté quand l'ouvrage ne dit pas la taille demandée. */
const UNSAID = 1.15;
/** Au-delà, ce n'est plus la même dimension : la hauteur d'un mur et l'épaisseur d'un isolant. */
const OTHER_DIMENSION = 4;
const gap = (a: Span, b: Span) =>
  a.max < b.min ? b.min / a.max : b.max < a.min ? a.min / b.max : 1;

/** Écart de taille entre le poste et l'ouvrage (1 : la même, ou rien à comparer), null si trop grand. */
function sizeGap(post: Sizes, work: Sizes): number | null {
  let widest = 1;
  const keep = (closest: number, other: boolean) => {
    if (!other && closest !== Infinity && closest > NEAR) return false;
    widest = Math.max(widest, other || closest === Infinity ? UNSAID : closest);
    return true;
  };
  const lengths = work.scales.get("longueur") ?? [];
  const across = work.scales.get("diametre") ?? work.formats.flat();
  for (const [scale, asked] of post.scales) {
    const round = scale === "diametre" && across.length > 0;
    const long = scale === "longueur" || (scale === "diametre" && !round);
    const given = round ? across : long ? [...lengths, ...across] : work.scales.get(scale);
    // « Paroi de 90 cm en verre de 8 mm » : chaque mesure du poste a la sienne dans l'ouvrage.
    const pairs = asked
      .flatMap((a) => (given ?? []).map((w) => ({ a, w, apart: gap(a, w) })))
      .sort((one, other) => one.apart - other.apart);
    const matched = new Set<Span>();
    for (const { a, w, apart } of pairs) {
      if (matched.has(a) || matched.has(w)) continue;
      matched.add(a).add(w);
      if (!keep(apart, long && apart >= OTHER_DIMENSION)) return null;
    }
    if (asked.some((a) => !matched.has(a))) keep(Infinity, false);
  }
  if (!post.formats.length) return widest;
  if (work.formats.length) {
    const fits = post.formats.flatMap(([a, b]) =>
      work.formats.map(([c, d]) =>
        Math.min(Math.max(gap(a, c), gap(b, d)), Math.max(gap(a, d), gap(b, c))),
      ),
    );
    return keep(Math.min(...fits), false) ? widest : null;
  }
  // « 90 x 210 » face à « Ouverture de 1 m » : la largeur, dite en premier.
  const closest = Math.min(
    ...post.formats.flatMap(([a, b]) =>
      [...lengths, ...across].map((length) =>
        Math.min(gap(a, length), gap(a, b) > NEAR ? Infinity : gap(b, length)),
      ),
    ),
  );
  return keep(closest, closest >= OTHER_DIMENSION) ? widest : null;
}

/** Degré coupe-feu en minutes : « EI 30 », « CF 1/2 h », « coupe-feu 1 h ». */
function fireMinutes(text: string): number | null {
  const [, degree] = /\bei ?(\d{2,3})(?!\d)/.exec(text) ?? [];
  if (degree) return +degree;
  const [, hours, half] = /\b(?:coupe feu|cf|pare flamme)(?: de)? ?(\d)( 2)? ?h/.exec(text) ?? [];
  return hours ? (half ? 30 : +hours * 60) : null;
}

const measured = (word: string) => /^(\d+(?:\.\d+)?)([a-z]*\d?)$/.exec(word);
/** Lettres communes à deux formes d'un même mot, au moins. */
const SHORTEST = 5;
/** « Isolé » et « isolée », « drain » et « drainage », mais ni « terrasse » et « terrassement ». */
const ENDING = /^(?:e|es|ee|le|ne|age|nage)$/;
/** Le même mot, ou la même mesure quand l'un des deux ne dit pas son unité (« 16 », « 16mm »). */
function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  // Comparés des centaines de milliers de fois : la première lettre suffit presque toujours.
  if (a[0] !== b[0]) return false;
  const [x, y] = [measured(a), measured(b)];
  if (x && y) return x[1] === y[1] && (x[2] === "" || y[2] === "");
  if (x || y) return false;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  return (
    short.length >= SHORTEST && long.startsWith(short) && ENDING.test(long.slice(short.length))
  );
}
const has = (words: readonly string[], word: string) => words.some((w) => sameWord(w, word));
/** Le mot, ou un autre nom de la même matière. */
const says = (words: readonly string[], word: string) =>
  has(words, word) || words.some((w) => OTHER_NAMES.get(word)?.has(w));

/** Ce dont l'ouvrage se passe : « sans isolant », « terres laissées sur place », « déjà préparé ». */
const lacks = (text: string) => [
  ...[...text.matchAll(/\bsans ([a-z]+)/g)].flatMap(([, w = ""]) => workWords(w)),
  ...(/\blaissee?s? (?:sur|en|dans)\b/.test(text) ? ["evacuation"] : []),
  ...(/\bdeja preparee?s?\b/.test(text) ? ["preparation", "impression"] : []),
];

/** Ce que le nom désigne : son premier mot utile (`lead`), ou le suivant s'il est trop large. */
type Thing = { lead: string; object: string };
function objectOf(words: readonly string[]): Thing {
  const named = words.filter(
    (w) => !/\d/.test(w) && !LEADS.has(w) && !PADDING.has(w) && !COUNTED.includes(w),
  );
  const plain = named.filter((w) => !MATTERS.has(w));
  const candidates = plain.length ? plain : named;
  const [lead = ""] = candidates;
  return { lead, object: candidates.find((w) => !VAGUE.has(w) && w !== "electrique") ?? lead };
}

const unitOf = (unit: string) => (unit === "m" ? "ml" : unit);
/** Part des mots du poste, rapportée à leur poids, que l'ouvrage doit reprendre. */
const MIN_COVERAGE = 0.6;
/** La même, dans un métier voisin : le risque de confondre deux ouvrages y est plus grand. */
const NEIGHBOUR_COVERAGE = 0.75;
/** La même, pour une ligne de l'entreprise qui ne dit rien de plus : « Ragréage », « Chape 5 cm ». */
const PLAIN_COVERAGE = 0.4;
/** En dessous, un nom d'un seul mot (« Parafoudre ») désigne assez l'ouvrage. */
const FEW = 4;
/** Un mot-clé partagé par trop d'ouvrages (« cuisine ») ne désigne pas l'objet. */
const RARE = 0.012;

/**
 * Prépare un catalogue, puis rend l'ouvrage qui répond à un poste, ou rien. `named` : seulement un
 * ouvrage dont le nom dit l'objet du poste, sans passer par les mots-clés. `own` : les lignes de
 * l'entreprise elle-même.
 */
export function workFinder<W extends TenderWork>(
  index: WorkIndex<W>,
  { named = false, own: mine = false }: { named?: boolean; own?: boolean } = {},
): (post: TenderPost) => W | null {
  const total = index.works.length;
  const study = (work: W, entry: (typeof index.entries)[number]) => {
    const designation = ranged(work.designation);
    const name = searchText(designation);
    const keywords = (work.keywords ?? []).map((raw) => ({ raw, text: searchText(raw) }));
    const description = searchText(work.description ?? "");
    const words = textWords(name.replace(MEANS, ""));
    return {
      work,
      entry,
      name,
      all: [name, ...keywords.map((k) => k.text), description].join(" "),
      description: textWords(description),
      // « Garde-corps » est un seul mot : il ne suffit pas à désigner l'ouvrage.
      phrases: keywords
        .filter(({ raw }) => /\S\s+\S/.test(raw))
        .map(({ text }) => textWords(text))
        .filter((words) => words.length > 1),
      unit: unitOf(work.unit),
      main: workWords(designation.split(/,\s/)[0] ?? ""),
      first: words[0] ?? "",
      ...objectOf(words),
      // « WC suspendu avec lave-mains » : un équipement en plus.
      extras: workWords(/\bavec\b(.*)/i.exec(designation)?.[1] ?? "").filter((w) => !/\d/.test(w)),
      gesture: gestureOf(name),
      size: sizesOf(designation),
      looks: keywords.flatMap(({ text }) => workWords(LOOKS.exec(text)?.[1] ?? "")),
    };
  };
  type Known = ReturnType<typeof study>;
  // Un ouvrage n'est étudié qu'au premier poste qui dit son objet : un appel d'offres n'en
  // concerne qu'une petite partie.
  const studied = new Map<number, Known>();
  const known = (at: number): Known | null => {
    const work = index.works[at];
    const entry = index.entries[at];
    if (!work || !entry) return null;
    const found = studied.get(at) ?? study(work, entry);
    studied.set(at, found);
    return found;
  };
  // Rangs des ouvrages, par début de mot du nom et des mots-clés.
  const byStart = new Map<string, Set<number>>();
  const startOf = (word: string) => word.slice(0, SHORTEST);
  index.entries.forEach(({ title, keywords }, at) => {
    for (const word of [...title, ...keywords]) {
      const saying = byStart.get(startOf(word)) ?? new Set();
      byStart.set(startOf(word), saying.add(at));
    }
  });
  // « Faïence murale », « Carrelage de sol » : l'entreprise n'écrit pas ce qui va de soi.
  const partly = mine ? new Set([...MATTER, ...USUAL]) : MATTER;
  // Une mesure ou un mot inconnu du catalogue (une marque, un local) départage, sans décider.
  // Quelques lignes d'entreprise ne disent pas quels mots sont rares : ils pèsent tous autant.
  const weigh = (word: string) => {
    if (mine) return /^\d/.test(word) ? 0.5 : 1;
    const count = index.frequency.get(word);
    const weight = Math.log(1 + total / (count ?? 1));
    if (/^\d/.test(word)) return Math.min(weight, 1.5);
    return count === undefined ? Math.min(weight, 2.5) : weight;
  };

  return (post) => {
    if (!post.unit) return null;
    const unit = unitOf(post.unit);
    const designation = spelledOut(post.designation);
    const text = searchText(designation);
    if (NOT_ASKED.test(text) || (unit === "forfait" && SUNDRIES.test(text))) return null;
    const [before = ""] = designation.split(COMPLEMENT);
    // « Bloc de secours, compris essais » n'est pas une ligne d'essais.
    if ((unit === "forfait" || unit === "u") && SITE_COSTS.test(searchText(before))) return null;
    const asked = [...new Set(workWords(designation))].filter((word) => !PADDING.has(word));
    const gesture = gestureOf(text);
    const replaces = REPLACEMENT.test(text);
    const subject = workWords(designation.split(TAIL)[0] ?? "");
    const rooms = workWords([...text.matchAll(ROOM)].map(([, room]) => room).join(" "));
    const details = new Set(
      asked.filter(
        (word) =>
          GRADE.test(word) || has(rooms, word) || (DETAILS.has(word) && !has(subject, word)),
      ),
    );
    const { lead, object: head } = objectOf(asked.filter((word) => !details.has(word)));
    const alone = asked.filter((word) => !LEADS.has(word)).length < 2;
    // « Dépose de moquette » dit assez : dans un lot de démolition, tous les métiers se déposent.
    if (!head || (named && alone && gesture !== "depose")) return null;
    const main = workWords(before);
    const essential = has(main, head) ? main : asked;
    // « Dépose », « à remplacer » : le geste se compare à part.
    const plain = asked.filter((word) => !LEADS.has(word) || !(gesture ?? replaces));
    const kept = plain.length ? plain : asked;
    // Une matière partagée ne fait pas le même ouvrage : elle compte pour moitié.
    const wanted = kept.map(
      (word) =>
        [word, weigh(word) * (has(essential, word) && !partly.has(word) ? 1 : 0.5)] as const,
    );
    const whole = wanted.reduce((sum, [, weight]) => sum + weight, 0);
    const size = sizesOf(designation);
    const fire = fireMinutes(text);
    // « Contre-cloison », « garde-corps » : le mot composé se retrouve entier dans l'ouvrage.
    const [, first, second] =
      new RegExp(`\\b(${head}[a-z]*) ?- ?([a-zà-ü]{3,5})`).exec(designation.toLowerCase()) ?? [];
    const compound =
      first && second && !VAGUE.has(head) ? new RegExp(`\\b${first} ${searchText(second)}`) : null;

    const scoreOf = ({ work, entry, name, all, ...own }: Known): number | null => {
      if (own.gesture !== gesture) return null;
      // « Support de groupe extérieur » : seulement si le poste demande un support.
      if (ACCESSORIES.has(own.first) && !has(asked, own.first)) return null;
      const apart = sizeGap(size, own.size);
      if (apart === null) return null;
      if (DEMANDS.some((d) => (d.test(text) ? !d.test(all) : d.test(name)))) return null;
      const [other] = OTHER_THINGS.exec(text) ?? [];
      if (other && !all.includes(other.replace(/^(fenetre|porte)s/, "$1"))) return null;
      // « Groupe VMC » : le groupe seul, pas l'installation.
      if (PIECES.has(lead) && !has([...entry.title, ...entry.keywords], lead)) return null;
      // « Alimentation d'une pompe à chaleur » n'est pas la pompe à chaleur.
      if (mine && VAGUE.has(lead) && !WHOLE.has(lead) && !has(entry.title, lead)) return null;
      // « Tableau d'un T3 » : la taille du logement compte.
      if (HOME.test(text) && !HOME.test(name)) return null;
      if (BY_HAND.test(name) && !BY_HAND.test(text)) return null;
      const degree = fire && fireMinutes(name);
      if (degree && degree !== fire) return null;
      const places = asked.filter((word) => PLACES.has(word));
      const covered = entry.title.filter((word) => PLACES.has(word));
      if (places.length && covered.length && !covered.some((w) => has(places, w))) return null;
      // Sans précision, un ouvrage de mur ou de sol passe avant celui d'un plafond ou d'un balcon.
      let unasked = own.main.some(
        (word) => PLACES.has(word) && !USUAL.has(word) && !has(asked, word),
      )
        ? 1
        : 0;
      if (OTHER_WAYS.some(([one, way]) => one.test(text) && way.test(name))) return null;
      // Une matière ou un modèle demandé doit être dit par l'ouvrage.
      const said = [...entry.title, ...entry.keywords.filter((word) => !has(own.looks, word))];
      for (const kinds of KINDS) {
        const wished = essential.filter((word) => kinds.has(word));
        const given = own.main.filter((word) => kinds.has(word));
        if (wished.length && !wished.some((w) => says(given.length ? given : said, w))) return null;
        const usual = (word: string) =>
          USUAL.has(word) || asked.some((w) => USUAL_MATTER[w] === word);
        if (given.some((word) => !usual(word) && !wished.some((w) => says([word], w)))) {
          // « Alimentation chauffe-eau » d'un lot d'électricité n'est pas celle du gaz.
          if (named && kinds === ENERGIES) return null;
          unasked++;
        }
      }
      for (const variants of VARIANTS) {
        const wished = essential.filter((word) => variants.has(word));
        const given = entry.title.filter((word) => variants.has(word));
        // Sans précision, un revêtement est collé.
        const model = given.length ? given : [...said, "colle", "collee"];
        if (wished.length && !wished.some((w) => has(model, w))) return null;
      }
      if (essential.some((word) => QUALITIES.has(word) && !says(said, word))) return null;
      if (entry.title.some((word) => QUALITIES.has(word) && !says(asked, word))) unasked++;
      if (NEW.test(text) && !NEW.test(name)) unasked += OLD.test(name) ? 3 : 1;
      if (OLD.test(text) && NEW.test(name)) unasked += 3;
      if (own.extras.some((word) => !says(asked, word))) unasked += 0.6;
      if (compound && !compound.test(all)) return null;
      // « Sans isolant » nomme l'isolant pour dire qu'il manque.
      if (lacks(name).some((word) => has(asked, word) && !has(lacks(text), word))) return null;
      if (lacks(text).some((word) => has(entry.title, word) && !has(lacks(name), word)))
        return null;
      const special = (name.replace("metre supplementaire", "").match(PARTICULAR) ?? []).some(
        (condition) => !text.includes(condition),
      );
      if (special && (named || alone)) return null;
      const forgotten = (text.match(PARTICULAR) ?? []).some(
        (condition) => !name.includes(condition),
      );
      // « Équipement de six radiateurs » ne chiffre pas un radiateur.
      const counted = [...own.size.scales].find(([thing]) => sameWord(thing, own.object));
      if (
        counted?.[1].every(({ min }) => min > 1.5) &&
        !size.scales.has(counted[0]) &&
        new RegExp(`\\b${counted[0]}\\b`).test(text)
      ) {
        return null;
      }
      let found = 0;
      let expected = whole;
      for (const [word, weight] of wanted) {
        if (says(entry.title, word)) found += weight;
        else if (details.has(word)) expected -= weight;
        else if (says(entry.keywords, word)) found += weight * 0.9;
        else if (size.words.has(word) && apart < UNSAID) found += weight * 0.8;
        else if (has(entry.family, word)) found += weight * 0.5;
        else if (has(own.description, word)) found += weight * 0.4;
      }
      const coverage = expected > 0 ? found / expected : 0;
      let common = 0;
      let extra = 0;
      for (const word of new Set(entry.title)) {
        if (has(asked, word)) common += weigh(word);
        else if (!PADDING.has(word) && !text.includes(word)) {
          extra += weigh(word) * (own.main.includes(word) ? 1 : 0.5);
        }
      }
      const sizes = asked.filter((word) => size.words.has(word));
      const exact = sizes.length > 0 && sizes.every((word) => has(entry.title, word));
      const least = mine && !extra ? PLAIN_COVERAGE : named ? NEIGHBOUR_COVERAGE : MIN_COVERAGE;
      if (coverage < least) return null;
      return (
        coverage +
        0.35 * (common / (common + extra || 1)) +
        (work.essential && (!SILENT.test(name) || SILENT.test(text)) ? 0.06 : 0) +
        (exact ? 0.07 : 0) -
        1.2 * Math.log(apart) -
        0.05 * unasked -
        (special || forgotten ? 0.13 : 0) -
        (REPLACEMENT.test(name) === replaces ? 0 : 0.35) -
        (says(entry.title, head) ? 0 : 0.2) -
        (says(asked, own.object) ? 0 : 0.1)
      );
    };
    const closest = (candidates: readonly Known[]): Known | null => {
      let best: Known | null = null;
      let highest = 0;
      for (const candidate of candidates) {
        const score = scoreOf(candidate);
        if (score !== null && score > highest) {
          best = candidate;
          highest = score;
        }
      }
      return best;
    };

    const names = [head, ...(OTHER_NAMES.get(head) ?? [])];
    const saying = new Set(names.flatMap((name) => [...(byStart.get(startOf(name)) ?? [])]));
    const near = [...saying].sort((a, b) => a - b).flatMap((at) => known(at) ?? []);
    const rare =
      (index.frequency.get(head) ?? 0) <= Math.max(3, total * RARE) &&
      !near.some((w) => has(w.entry.title, head));
    const related = (w: Known) => says(essential, w.object) || w.lead === lead;
    // « Bac sous un groupe extérieur », « Isolation sous bardage » nomment l'objet sans l'être ;
    // « Pontage d'une fissure » répond au poste s'il dit aussi le pontage.
    const itself = `(?:(?:une?|le|la|les|l) )?(?:${lead} )?${head}`;
    const beside = new RegExp(
      `\\b(?:sous|sur|dans|pour|depuis|vers|contre|devant|derriere) ${itself}`,
    );
    const about = new RegExp(`\\b(?:du|des|de l|de la|d une?) (?:${lead} )?${head}`);
    // « Sol de douche sur receveur déjà en place » : le receveur n'est pas compris.
    const present = new RegExp(
      `\\b${head}(?: \\S+){0,3} (?:deja (?:en place|posee?s?)|en attente)\\b`,
    );
    const itsOwn = (w: Known) => {
      if (READY.test(w.name) && present.test(w.name) && !present.test(text)) return false;
      if (sameWord(w.object, head)) return true;
      const cited = about.test(w.name) && (named || !says(asked, w.object));
      return !beside.test(w.name) && !cited;
    };
    // Les ouvrages qui se nomment comme le poste, et ceux qu'un mot-clé propre désigne.
    const alike: Known[] = [];
    const hinted: Known[] = [];
    for (const w of near) {
      if (related(w) && says(w.main, head)) {
        if (itsOwn(w)) alike.push(w);
      } else if (
        !named &&
        // « Porte-fenêtre, compris volet roulant » n'est pas un volet.
        (has(subject, w.object) || !has(asked, w.object)) &&
        ((has(w.entry.keywords, head) && (rare || related(w))) ||
          w.phrases.some((words) => has(words, head) && words.every((word) => has(asked, word)))) &&
        itsOwn(w)
      ) {
        hinted.push(w);
      }
    }
    // Un forfait dépend de l'ampleur du chantier : elle doit être dite des deux côtés.
    const asPriced = (best: Known | null) =>
      best && !(unit === "forfait" && SCOPE.test(best.name) && !SCOPE.test(text))
        ? best.work
        : null;
    const sameUnit = (w: Known) => w.unit === unit;
    // Un forfait est une installation complète : il répond aussi à un appareil compté à l'unité,
    // et l'inverse, mais pas à plusieurs (« Commandes de volets »).
    const single = (one: string) => one === "u" || one === "forfait";
    const several = new RegExp(`\\b${head}[sx]\\b`).test(text);
    // Un seul mot, que beaucoup d'ouvrages portent (« Garde-corps ») : l'ouvrage courant, s'il n'y
    // a pas à choisir la matière (« Couverture » : en tuiles ou en zinc).
    const same = alike.filter((w) => w.gesture === gesture);
    if (alone && same.length > FEW) {
      const usual = same.filter((w) => w.work.essential && sameUnit(w));
      // Remplacer un appareil n'est pas l'installer.
      const placed = usual.filter((w) => replaces || !REPLACEMENT.test(w.name));
      const matters = placed.map((w) =>
        w.main.filter((word) => MATTER.has(word) && !USUAL.has(word)).join(),
      );
      if (new Set(matters).size > 1) return null;
      return asPriced(closest(placed.length ? placed : usual));
    }
    const either = (w: Known) => !several && single(unit) && single(w.unit);
    return asPriced(
      closest(alike.filter(sameUnit)) ??
        closest(alike.filter(either)) ??
        closest([...alike, ...hinted].filter(sameUnit)) ??
        closest(unit === "u" ? [...alike, ...hinted].filter(either) : []),
    );
  };
}

/** Le poste dépose ou démolit un ouvrage : dans un DPGF, un seul lot dépose ceux de tous les métiers. */
export const isRemoval = (designation: string): boolean =>
  gestureOf(searchText(spelledOut(designation))) === "depose";

/** Ce que désigne le nom d'un ouvrage ou d'une ligne de devis. */
export const thingOf = (designation: string): Thing => objectOf(workWords(spelledOut(designation)));
/**
 * Deux noms du même ouvrage disent le même objet : « Volet roulant » n'est ni l'alimentation d'un
 * volet, ni sa peinture.
 */
export function sameThing(a: Thing, b: Thing): boolean {
  if (!a.object || !b.object) return false;
  const sameLead = sameWord(a.lead, b.lead);
  // « Alimentation multicouche 16 » ne nomme pas le tube.
  if (sameLead && (VAGUE.has(a.object) || VAGUE.has(b.object))) return true;
  const itself = (lead: string) => WHOLE.has(lead) || sameWord(lead, a.object);
  return sameWord(a.object, b.object) && (sameLead || (itself(a.lead) && itself(b.lead)));
}
