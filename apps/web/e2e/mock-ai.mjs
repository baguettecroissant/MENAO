// Faux serveurs pour les tests e2e : API Anthropic (Messages, ADR 0518), transcription audio
// (format de l'API Mistral, seule exception à « tout par Claude ») et Géoplateforme (géocodage appelé
// par l'Edge Function analyze-need). Aucune requête vers un vrai modèle en CI. Données entièrement
// fictives.
//
// Analyse : « fuite » → plombier à Nice, sûr ; « salle de bains » → plombier à Antibes, avec le
// carreleur en métier complémentaire (ADR 0167) ; « hésitant » → peu sûr au premier modèle, sûr au
// modèle de secours (vérifie le repli) ; « panne » → réponse invalide (vérifie le formulaire vide).
// Dictée de devis (balise <dictee>, F-19) : deux lignes fixes, dont une sans prix dicté.
// Suggestions pendant la saisie (balise <saisie>, ADR 0177, 0179) : « refaire ma salle de bain » →
// une suite, deux idées, le métier et la pièce compris, une question sur la surface ; rien pour les
// autres textes.
// Photo → description (ADR 0180) : une phrase fixe.
// Lecture d'un document (photo ou PDF, ADR 0176) : le document attendu, lisible, valable encore
// dix ans (Kbis et URSSAF émis il y a dix jours).
// DPGF en PDF (balise <dpgf>, ADR 0288) : un lot de carrelage, trois postes dont un sans quantité.
import { createServer } from "node:http";

const PORT = Number(process.env.MOCK_AI_PORT ?? 18398);

function analysis(description, model) {
  const fallback = /sonnet/.test(model);
  if (/panne/i.test(description)) return "{ pas du json";
  if (/fuite/i.test(description)) {
    return JSON.stringify({
      metier: "plombier",
      lieu_type: "appartement",
      pieces: ["cuisine"],
      travaux: ["recherche-fuite"],
      surface_tranche: "moins_10",
      ville: "Nice",
      code_postal: "06000",
      adresse: null,
      date_souhaitee: null,
      urgence: true,
      resume: "Réparer une fuite sous l'évier de la cuisine.",
      budget_tranche: null,
      metiers_complementaires: [],
      brief_artisan:
        "Fuite sous l'évier de la cuisine d'un appartement à Nice, à traiter en urgence. À préciser lors de la visite : origine de la fuite et état des raccords.",
      confiance: 0.93,
    });
  }
  if (/salle de bains/i.test(description)) {
    return JSON.stringify({
      metier: "plombier",
      lieu_type: "appartement",
      pieces: ["salle-de-bain"],
      travaux: ["sanitaires"],
      surface_tranche: "moins_10",
      ville: "Antibes",
      code_postal: "06600",
      adresse: null,
      date_souhaitee: null,
      urgence: false,
      resume: "Refaire entièrement la salle de bains.",
      budget_tranche: null,
      metiers_complementaires: [{ metier: "carreleur", travaux: ["faience"] }],
      brief_artisan:
        "Rénovation complète d'une petite salle de bains d'appartement à Antibes. À préciser lors de la visite : équipements à remplacer et état des évacuations.",
      confiance: 0.9,
    });
  }
  return JSON.stringify({
    metier: fallback ? "peintre" : null,
    lieu_type: null,
    pieces: ["salon"],
    travaux: [],
    surface_tranche: null,
    ville: null,
    code_postal: null,
    adresse: null,
    date_souhaitee: null,
    urgence: false,
    resume: "Travaux de peinture.",
    budget_tranche: null,
    brief_artisan: null,
    metiers_complementaires: [],
    confiance: fallback ? 0.8 : 0.3,
  });
}

function quoteLines() {
  return JSON.stringify({
    langue: "fr",
    traduction: null,
    retirer: [],
    lignes: [
      {
        type: "materiel",
        designation: "Siphon PVC 40 mm",
        description: null,
        quantite: 1,
        unite: "u",
        prix_unitaire_ht: 12.5,
        tva: 10,
      },
      {
        type: "main_oeuvre",
        designation: "Recherche de fuite",
        description: "Contrôle des raccords",
        quantite: 1.5,
        unite: "h",
        prix_unitaire_ht: null,
        tva: null,
      },
    ],
  });
}

function photoDescription() {
  return JSON.stringify({
    description: "Une fissure traverse le mur de mon salon, je voudrais la faire réparer.",
    lisible: true,
  });
}

function needSuggestion(text) {
  if (!/refaire ma salle de bain/i.test(text)) {
    return JSON.stringify({
      reprise: null,
      idees: [],
      compris: { metier: null, piece: null, ville: null, surface: null, delai: null },
      question: null,
    });
  }
  return JSON.stringify({
    reprise: "ma salle de bain en remplaçant la baignoire par une douche",
    idees: [
      { libelle: "Surface", texte: ", d'environ … m²" },
      { libelle: "Ville", texte: "à …" },
    ],
    compris: {
      metier: "plombier",
      piece: "salle de bain",
      ville: null,
      surface: null,
      delai: null,
    },
    question: {
      intitule: "Quelle surface environ ?",
      reponses: [
        { libelle: "Moins de 5 m²", texte: ", d'environ moins de 5 m²" },
        { libelle: "5 à 10 m²", texte: ", d'environ 5 à 10 m²" },
        { libelle: "Plus de 10 m²", texte: ", de plus de 10 m²" },
      ],
    },
  });
}

function documentReading(content) {
  const expected = /Document attendu : (\w+)/.exec(JSON.stringify(content))?.[1] ?? "autre";
  const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
  return JSON.stringify({
    type_document: expected,
    lisible: true,
    date_emission: day(-10),
    date_fin: day(3650),
    assureur: "Assurances Fictives",
    numero: "LU-0001",
    couverture: "France métropolitaine",
    siren: null,
    // Date fictive, lue sur la pièce d'identité seulement (ADR 0375).
    date_naissance: expected === "identite" ? "1980-01-01" : null,
  });
}

// Plans d'architecte (balise <plan>, ADR 0291) : une surface écrite, une calculée avec les cotes,
// une lecture incertaine ; une hauteur pour tous les niveaux.
function planReading() {
  const piece = (over) => ({
    fichier: 1,
    page: 2,
    niveau: "RDC",
    nom: "Séjour-cuisine",
    surface_m2: 45.14,
    longueur_m: null,
    largeur_m: null,
    perimetre_m: 27,
    hauteur_m: null,
    humide: false,
    habitable: true,
    certitude: "sure",
    ...over,
  });
  return JSON.stringify({
    lisible: true,
    est_un_plan: true,
    echelle: "1/50",
    hauteurs: [{ niveau: "", hauteur_m: 2.5 }],
    pieces: [
      piece({}),
      piece({
        nom: "Dégagement",
        surface_m2: null,
        perimetre_m: null,
        longueur_m: 6.85,
        largeur_m: 1.2,
      }),
      piece({
        nom: "WC",
        niveau: "R+1",
        page: 3,
        surface_m2: 1.65,
        perimetre_m: 5.2,
        humide: true,
        certitude: "incertaine",
      }),
    ],
    comptes: [
      { element: "portes", nombre: 9 },
      { element: "fenetres", nombre: 11 },
      { element: "wc", nombre: 2 },
      { element: "lavabos", nombre: 3 },
      { element: "douches", nombre: 1 },
      { element: "baignoires", nombre: 1 },
      { element: "eviers", nombre: 1 },
      { element: "escaliers", nombre: 1 },
    ],
    pages: [
      { fichier: 1, page: 2, type: "niveau" },
      { fichier: 1, page: 3, type: "niveau" },
    ],
    altitudes: [],
    ouvrages: [],
  });
}

// Plan ajouté après coup (F-392, ADR 0561), reconnu aux pièces déjà relevées jointes à la demande :
// le séjour a changé, une pièce du même étage est nouvelle ; les autres ne sont pas sur ce plan.
function addedPlanReading() {
  const piece = (nom, surface_m2) => ({
    fichier: 1,
    page: 1,
    niveau: "RDC",
    nom,
    surface_m2,
    longueur_m: null,
    largeur_m: null,
    perimetre_m: 14,
    hauteur_m: 2.5,
    humide: false,
    habitable: true,
    certitude: "sure",
  });
  return JSON.stringify({
    ...JSON.parse(planReading()),
    pieces: [piece("Séjour-cuisine", 47.5), piece("Dégagement", 8.22), piece("Bureau", 9.6)],
    comptes: [],
    pages: [{ fichier: 1, page: 1, type: "niveau" }],
  });
}

// Plan de terrain (F-158, ADR 0322), rendu quand l'appel d'offres compte le lot du terrassier :
// aucune pièce, des ouvrages mesurés ; un volume à calculer avec des valeurs lues, une quantité
// qui n'est pas écrite.
function terrainReading() {
  const ouvrage = (nom, mesure, over) => ({
    fichier: 1,
    page: 1,
    nom,
    mesure,
    quantite: null,
    compte: false,
    surface_m2: null,
    epaisseur_m: null,
    altitude_haute_m: null,
    altitude_basse_m: null,
    longueur_m: null,
    largeur_m: null,
    pente: null,
    pente_unite: "",
    metier: "",
    certitude: "sure",
    ...over,
  });
  return JSON.stringify({
    lisible: true,
    est_un_plan: true,
    echelle: "1/200",
    hauteurs: [],
    pieces: [],
    comptes: [],
    pages: [
      { fichier: 1, page: 1, type: "masse" },
      { fichier: 1, page: 2, type: "coupe_terrain" },
    ],
    altitudes: [
      { nom: "Terrain naturel", altitude_m: 102.4 },
      { nom: "Plateforme", altitude_m: 101.2 },
    ],
    ouvrages: [
      ouvrage("Terrain", "surface", { quantite: 812 }),
      ouvrage("Plateforme à terrasser", "surface", { quantite: 186, metier: "terrassier" }),
      ouvrage("Décapage de la terre végétale", "volume", {
        page: 2,
        surface_m2: 186,
        epaisseur_m: 0.3,
        metier: "terrassier",
      }),
      ouvrage("Pelouse", "surface", { quantite: 310, metier: "paysagiste" }),
      ouvrage("Haie à planter", "lineaire", { metier: "paysagiste" }),
    ],
  });
}

// Tracé d'une photo de plan de 800 × 600 (mesure à l'échelle, ADR 0326) : deux cotes qui donnent
// 10 mm par pixel ; le dégagement tracé fait 6,85 × 1,20 m, comme ses cotes ; la salle d'eau n'est
// pas dans le relevé simulé.
function contourReading() {
  return JSON.stringify({
    cotes: [
      { x1: 100, y1: 100, x2: 500, y2: 100, valeur_cm: 400 },
      { x1: 100, y1: 100, x2: 100, y2: 400, valeur_cm: 300 },
    ],
    pieces: [
      { nom: "Dégagement", contour: "100,100 785,100 785,220 100,220" },
      { nom: "Salle d'eau", contour: "100,250 400,250 400,400 250,400 250,550 100,550" },
    ],
  });
}

// Ouvrages écrits sur un plan (F-159 lot 6, ADR 0330) : une lecture par image. Seule la photo de
// 640 px de large (fixtures.planNotes) porte des notes, pour ne pas changer les autres parcours.
function jpegWidth(base64) {
  const bytes = Buffer.from(String(base64).slice(0, 8192), "base64");
  for (let i = 2; i + 9 < bytes.length;) {
    if (bytes[i] !== 0xff) return null;
    const marker = bytes[i + 1];
    if (marker >= 0xc0 && marker <= 0xc3) return bytes.readUInt16BE(i + 7);
    i += 2 + bytes.readUInt16BE(i + 2);
  }
  return null;
}

// Symboles d'un plan (F-159 lot 7, ADR 0336) : seule la photo de 640 px (fixtures.planNotes) en
// porte, 2 points lumineux et 4 prises, pour ne pas changer les autres parcours.
function symbolsReading(content) {
  const image = Array.isArray(content) ? content.find((block) => block?.type === "image") : null;
  const drawn = jpegWidth(image?.source?.data) === 640;
  const symbole = (type, x, y, piece) => ({ type, x, y, piece });
  return JSON.stringify({
    legende: drawn ? ["grand cercle barré = point lumineux", "demi-cercle = prise"] : [],
    symboles: drawn
      ? [
          symbole("point_lumineux", 120, 100, "Séjour-cuisine"),
          symbole("point_lumineux", 400, 100, "Séjour-cuisine"),
          symbole("prise", 20, 50, "Séjour-cuisine"),
          symbole("prise", 20, 300, "Séjour-cuisine"),
          symbole("prise", 600, 50, "WC"),
          symbole("prise", 600, 300, "WC"),
        ]
      : [],
  });
}

function notesReading(content) {
  const image = Array.isArray(content) ? content.find((block) => block?.type === "image") : null;
  const written = jpegWidth(image?.source?.data) === 640;
  const ouvrage = (metier, action, designation, piece) => ({
    metier,
    action,
    designation,
    piece,
    quantite: null,
    unite: "",
  });
  return JSON.stringify({
    type_plan: written ? "cloisons et menuiseries" : "plan de niveau",
    // Revêtements écrits par pièce (ADR 0331) : deux sols existants conservés, une faïence.
    pieces: written
      ? [
          {
            nom: "Séjour-cuisine",
            sol: "parquet existant à poncer et huiler",
            murs: "mur à peindre",
            plafond: "",
          },
          {
            nom: "WC",
            sol: "tomette existante à nettoyer",
            murs: "faïence ht 120 cm",
            plafond: "",
          },
        ]
      : [],
    menuiseries: written
      ? [
          {
            repere: "F-01",
            designation: "Fenêtre OF, 2 vantaux",
            largeur_cm: 167,
            hauteur_cm: 208,
            details: "volet bois",
          },
        ]
      : [],
    ouvrages: written
      ? [
          ouvrage("plaquiste", "creer", "Faux plafond suspendu BA13", "Séjour-cuisine"),
          ouvrage("plaquiste", "creer", "Cloison BA13 de 7 cm", "WC"),
          ouvrage("plombier", "deposer", "Baignoire à déposer", "WC"),
          ouvrage("plombier", "conserver", "Radiateur existant", "WC"),
        ]
      : [],
  });
}

function dpgfReading() {
  return JSON.stringify({
    lisible: true,
    est_un_dpgf: true,
    lignes: [
      {
        type: "titre",
        numero: "LOT 05",
        designation: "CARRELAGE, FAÏENCE",
        unite: null,
        quantite: null,
      },
      {
        type: "poste",
        numero: "5.1",
        designation: "Ragréage du sol, RDC",
        unite: "m²",
        quantite: 86,
      },
      {
        type: "poste",
        numero: "5.2",
        designation: "Carrelage sol grès cérame 60 x 60, RDC",
        unite: "m²",
        quantite: 62,
      },
      {
        type: "poste",
        numero: "5.6",
        designation: "Seuils et barres de transition",
        unite: "U",
        quantite: null,
      },
      { type: "titre", numero: null, designation: "TOTAL HT LOT 05", unite: null, quantite: null },
    ],
  });
}

function geocoding(url) {
  const q = url.searchParams.get("q") ?? "";
  const municipality = url.searchParams.get("type") === "municipality";
  // Nice, et Antibes pour le chantier à plusieurs métiers (ADR 0170).
  const towns = [
    { match: /nice/i, label: "Nice", citycode: "06088", postcode: "06000", at: [7.26, 43.7] },
    {
      match: /antibes/i,
      label: "Antibes",
      citycode: "06004",
      postcode: "06600",
      at: [7.1255, 43.5804],
    },
  ];
  const features = municipality
    ? towns
        .filter((town) => town.match.test(q))
        .map((town) => ({
          type: "Feature",
          geometry: { type: "Point", coordinates: town.at },
          properties: {
            label: town.label,
            city: town.label,
            citycode: town.citycode,
            postcode: town.postcode,
            score: 0.95,
            type: "municipality",
          },
        }))
    : [];
  return { type: "FeatureCollection", features };
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const text = Buffer.concat(chunks).toString("latin1");
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    // Corps non JSON (formulaire multipart de la transcription) : gardé brut.
    return { raw: text };
  }
}

function planChat(body) {
  const last = body.messages.at(-1);
  const toolUse = (name, input) => ({
    id: "msg_mock",
    type: "message",
    role: "assistant",
    model: body.model ?? "mock",
    content: [{ type: "tool_use", id: `toolu_${name}`, name, input }],
    stop_reason: "tool_use",
    stop_sequence: null,
    usage: { input_tokens: 900, output_tokens: 60 },
  });
  if (Array.isArray(last?.content) && last.content[0]?.type === "tool_result") {
    const asked = body.messages.at(-2)?.content?.find?.((block) => block.type === "tool_use");
    if (asked?.name === "proposer_actions") {
      return toolUse("repondre", {
        reponse: "**Le séjour passe en parquet.** Vérifiez le changement, puis appliquez-le.",
        titre: "Sol du séjour",
        a_verifier: ["Le parquet se pose sur un support sec et plan."],
        suites: ["Combien de plinthes pour le séjour ?"],
      });
    }
    // MENAO renvoie une fois une réponse dont un chiffre ne vient de nulle part (ici la longueur lue
    // sur le plan) : la même réponse repart, et l'écran dit le chiffre à vérifier.
    const cloison = body.messages
      .flatMap((message) => (Array.isArray(message.content) ? message.content : []))
      .filter((block) => block.type === "tool_result" && !block.is_error)
      .filter((block) => typeof block.content === "string")
      .map((block) => JSON.parse(block.content))
      .find((result) => result?.plaques);
    if (!cloison) throw new Error("faux modèle : aucun résultat de l'outil « cloison »");
    return toolUse("repondre", {
      reponse: `Il vous faut ${cloison.plaques} plaques BA13 pour ${String(cloison.longueur_ml).replace(".", ",")} ml de cloisons.`,
      titre: "Cloisons 72/48 · hauteur 2,50 m",
      lignes: [
        { libelle: "Cloison A", quantite: 7.58, unite: "ml", piece: "Séjour-cuisine" },
        { libelle: "Cloison B", quantite: 3, unite: "ml", piece: "WC" },
      ],
      fournitures: [
        {
          libelle: "Plaques BA13",
          quantite: cloison.plaques,
          unite: "u",
          prix_unitaire_centimes: 790,
        },
      ],
    });
  }
  // La question est le dernier texte du message, après les résultats déjà donnés.
  const question =
    typeof last?.content === "string"
      ? last.content
      : (last?.content?.findLast?.((block) => block.type === "text")?.text ?? "");
  if (/parquet/i.test(question)) {
    return toolUse("proposer_actions", { pieces: [{ piece: "Séjour-cuisine", sol: "parquet" }] });
  }
  if (/peinture/i.test(question)) {
    return toolUse("demander_precision", {
      question: "Le plan ne cote pas les portes. Je prends des dimensions courantes ?",
      choix: ["Portes 0,83 × 2,04 m", "Je les donne"],
    });
  }
  return toolUse("cloison", { longueurs_m: [7.58, 3], hauteur_m: 2.5 });
}

/** Assistante personnelle (ADR 0590) : agit d'après la question et les repères de la situation. */
function agent(body) {
  const last = body.messages.at(-1);
  const blocks = Array.isArray(last?.content) ? last.content : [];
  const call = (...uses) => ({
    id: "msg_mock",
    type: "message",
    role: "assistant",
    model: body.model ?? "mock",
    content: uses.map(([name, input], at) => ({
      type: "tool_use",
      id: `toolu_${body.messages.length}_${at}`,
      name,
      input,
    })),
    stop_reason: "tool_use",
    stop_sequence: null,
    usage: { input_tokens: 900, output_tokens: 60 },
  });
  const say = (texte, more = {}) => ["repondre", { texte, ...more }];
  const results = blocks.filter((b) => b.type === "tool_result");
  if (results.length > 0) {
    const refused = results.find((r) => r.is_error);
    const used = (name) =>
      body.messages.at(-2)?.content?.find?.((b) => b.type === "tool_use" && b.name === name);
    const read = used("chercher");
    if (refused) return call(say(`Je n'ai pas pu : ${refused.content}`));
    if (read) {
      const first = String(results[0].content).split("\n")[1] ?? "";
      return call(say(`Trouvé : ${first.replace(/^- /, "").replaceAll(" | ", ", ")}.`));
    }
    if (used("voir_entreprise")) {
      const zone = String(results[0].content)
        .split("\n")
        .find((line) => line.startsWith("Zone"));
      return call(say(zone ?? "Je ne la trouve pas.", { ouvrir: [{ ecran: "zone" }] }));
    }
    if (used("trouver_prix")) return call(say(String(results[0].content).split("\n")[0]));
    // Chantier ouvert pour un devis dicté : il s'écrit dessus dans la foulée (F-458).
    const opened = used("nouveau_chantier") && /\[?(C-[0-9a-f]+)\]?/.exec(results[0].content)?.[1];
    if (opened) {
      return call([
        "ecrire_devis",
        {
          chantier: opened,
          ajouter: [
            {
              designation: "Dépose de l'ancienne faïence",
              quantite: "1",
              unite: "forfait",
              prix: 180,
            },
            { designation: "Pose de faïence murale", quantite: "4 x 2,50", unite: "m2", prix: 65 },
            { designation: "Joints et finitions" },
          ],
        },
      ]);
    }
    if (used("ecrire_devis")) return call(say("Le devis est écrit. Il manque le prix des joints."));
    return call(say("C'est fait."));
  }
  const texts = blocks.filter((b) => b.type === "text").map((b) => b.text);
  const situation = texts[0] ?? "";
  const question = texts.at(-1) ?? "";
  const day = (add) => {
    const at = new Date(Date.now() + add * 86_400_000);
    return new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" }).format(at);
  };
  const here = /sous les yeux le chantier \[(C-[0-9a-f]+)\]/.exec(texts.at(-2) ?? "")?.[1];
  const open = /CHANTIERS OUVERTS\n- \[(C-[0-9a-f]+)\]/.exec(situation)?.[1];
  const paule = /\[(C-[0-9a-f]+)\][^\n]*Paule/.exec(situation)?.[1];
  const chantier = here ?? open;
  const before = JSON.stringify(body.messages.at(-2)?.content ?? "");
  if (/^(oui|ok|vas-y)/i.test(question)) {
    const gestes = [...before.matchAll(/\[(G-[0-9a-f]+)\][^[]*?pas encore confirmé/g)].map(
      (m) => m[1],
    );
    return call(["confirmer_gestes", { gestes }]);
  }
  // Devis dicté (F-458) : la demande cite aussi les joints, elle passe avant la correction.
  if (/devis pour/i.test(question)) {
    const client = { prenom: "Paule", nom: "Exemple", telephone: "06 00 00 00 02" };
    return call([
      "nouveau_chantier",
      {
        ...client,
        titre: "Faïence de la cuisine",
        ville: "Antibes",
        date: day(9),
        heure: "09:00",
      },
    ]);
  }
  // Sans Paule, un repère inconnu : le geste est refusé, jamais fait sur le chantier d'un autre.
  if (/annule le chantier/i.test(question)) {
    return call(
      ["annuler_chantier", { chantier: paule, motif: "Cliente partie ailleurs" }],
      say("C'est prêt, il ne reste qu'à confirmer."),
    );
  }
  if (/facture du dépannage/i.test(question)) {
    return call(
      [
        "creer_facture",
        {
          chantier: paule,
          titre: "Dépannage de la robinetterie",
          lignes: [{ designation: "Main-d'œuvre", quantite: "2", unite: "h", prix: 55 }],
        },
      ],
      say("La facture est prête, il ne reste qu'à confirmer."),
    );
  }
  if (/envoie le devis/i.test(question)) {
    return call(
      ["envoyer_devis", { chantier: paule, debut: day(20), duree_jours: 3 }],
      say("Relisez-le, cochez la case, puis envoyez-le."),
    );
  }
  if (/les joints/i.test(question)) {
    return call([
      "ecrire_devis",
      { chantier: paule, modifier: [{ ligne: 3, prix: 90, unite: "forfait" }] },
    ]);
  }
  if (/annule/i.test(question)) {
    const geste = /\[(G-[0-9a-f]+)\][^[]*?annulable/.exec(before)?.[1] ?? "G-0000";
    return call(["annuler_geste", { geste }]);
  }
  if (/bloque/i.test(question)) {
    return call(
      ["bloquer_creneau", { date: day(9), debut: "14:00", fin: "16:00", motif: "Médecin" }],
      say("C'est bloqué. Vous ne recevrez pas de rendez-vous à ce moment-là.", {
        ouvrir: [{ ecran: "agenda" }],
      }),
    );
  }
  if (/rappelle/i.test(question)) {
    return call(
      ["rappel", { texte: "Commander les rails", date: day(2), heure: "08:00" }],
      say("Je vous le rappellerai après-demain à 8 h."),
    );
  }
  if (/préviens|message|retard/i.test(question)) {
    return call(
      [
        "envoyer_message",
        {
          chantier,
          texte: "Bonjour, j'aurai une vingtaine de minutes de retard. À tout à l'heure !",
        },
      ],
      say("Le message est prêt, il ne reste qu'à l'envoyer.", {
        ouvrir: [{ ecran: "conversation", repere: chantier }],
      }),
    );
  }
  if (/zone/i.test(question)) return call(["voir_entreprise", {}]);
  if (/gasoil/i.test(question)) {
    return call(["noter_depense", { montant: 45, objet: "Gasoil", categorie: "carburant" }]);
  }
  if (/combien je facture/i.test(question)) {
    return call(["trouver_prix", { texte: "pose de faïence", quantite: 12 }]);
  }
  if (/cherche|qui est/i.test(question)) {
    return call([
      "chercher",
      {
        texte: question
          .split(/\s+/)
          .at(-1)
          .replace(/[^\p{L}]/gu, ""),
      },
    ]);
  }
  return call(
    say("Rien de prévu demain. Il reste un devis à finir et un acompte à relancer.", {
      ouvrir: [{ ecran: "agenda" }],
      suggestions: ["Relance l'acompte", "Bloque demain après-midi", "Qui attend un devis ?"],
    }),
  );
}

async function handle(req, res) {
  const url = new URL(req.url ?? "/", "http://localhost");
  const send = (status, body) => {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(body));
  };
  if (url.pathname === "/") return send(200, { ok: true });
  if (url.pathname === "/search") return send(200, geocoding(url));

  // Clé Anthropic (en-tête x-api-key, API Messages) ou jeton Bearer (transcription Mistral).
  const apiKey = req.headers["x-api-key"];
  if (
    !(typeof apiKey === "string" && apiKey) &&
    !/^Bearer \S+/.test(req.headers.authorization ?? "")
  ) {
    return send(401, { error: { message: "Unauthorized" } });
  }
  const body = await readJson(req);

  if (req.method === "POST" && url.pathname === "/v1/messages") {
    // Comme la vraie API : Sonnet 5.5 refuse le raisonnement désactivé.
    if (/sonnet/.test(body?.model ?? "") && body?.thinking?.type === "disabled") {
      return send(400, {
        type: "error",
        error: {
          type: "invalid_request_error",
          message: "Reasoning is mandatory for this endpoint and cannot be disabled.",
        },
      });
    }
    if (body?.tools?.some?.((tool) => tool?.name === "confirmer_gestes")) {
      return send(200, agent(body));
    }
    // « Demander à MENAO » (ADR 0346, 0557) : outil « cloison », puis réponse avec le résultat de
    // MENAO ; une question sur la peinture demande une précision, « parquet » prépare un changement.
    if (Array.isArray(body?.tools) && body.tools.some((tool) => tool?.name === "repondre")) {
      return send(200, planChat(body));
    }
    const content = body?.messages?.[0]?.content;
    const text = typeof content === "string" ? content : JSON.stringify(content ?? "");
    const document =
      Array.isArray(content) &&
      content.some((block) => block?.type === "image" || block?.type === "document");
    return send(200, {
      id: "msg_mock",
      type: "message",
      role: "assistant",
      model: body?.model ?? "mock",
      content: [
        {
          type: "text",
          text: text.includes("Photo envoyée par le particulier")
            ? photoDescription()
            : text.includes("<dpgf>")
              ? dpgfReading()
              : text.includes("Trace les pièces")
                ? contourReading()
                : text.includes("Relève ce qui est écrit")
                  ? notesReading(content)
                  : text.includes("Liste chaque symbole")
                    ? symbolsReading(content)
                    : text.includes("<pieces_deja_relevees>")
                      ? addedPlanReading()
                      : text.includes("<plan>")
                        ? /<metiers>[^<]*terrassier/.test(text)
                          ? terrainReading()
                          : planReading()
                        : document
                          ? documentReading(content)
                          : text.includes("<saisie>")
                            ? needSuggestion(text)
                            : text.includes("<dictee>")
                              ? quoteLines()
                              : analysis(text, body?.model ?? ""),
        },
      ],
      stop_reason: "end_turn",
      stop_sequence: null,
      usage: { input_tokens: 120, output_tokens: 80 },
    });
  }

  if (req.method === "POST" && url.pathname === "/v1/audio/transcriptions") {
    // Comme l'API Mistral : formulaire multipart avec le modèle et le fichier audio.
    const raw = typeof body?.raw === "string" ? body.raw : "";
    if (!raw.includes('name="model"') || !raw.includes('name="file"')) {
      return send(400, { error: "audio" });
    }
    return send(200, { text: "Fuite sous l'évier de la cuisine à Nice.", usage: { seconds: 3 } });
  }

  return send(404, { error: "not found" });
}

// Une réponse impossible à fabriquer rate son essai, sans arrêter le serveur pour les suivants.
createServer((req, res) => {
  handle(req, res).catch((error) => {
    console.error("faux serveur IA :", error);
    if (!res.headersSent) res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: { message: String(error) } }));
  });
}).listen(PORT, "0.0.0.0", () => process.stdout.write(`Faux serveur IA sur le port ${PORT}\n`));
