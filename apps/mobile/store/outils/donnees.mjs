// Données fictives des captures des stores (ADR 0097, refaites pour l'ADR 0526) : un monde de
// démonstration cohérent, servi à la place de Supabase pendant la capture. Camille refait sa salle
// de bain à Nice avec Julien Ferrand, plombier. Personnes, entreprises et montants fictifs ; aucun
// avis client affiché. Photos : voir photos/SOURCES.md.

export const IDS = {
  particulier: "00000000-0000-4000-8000-00000000c11e",
  artisan: "00000000-0000-4000-8000-0000000a0001",
  projet: "11111111-1111-4111-8111-111111111111",
  chantier: "22222222-2222-4222-8222-222222222222",
  chantierDevis: "33333333-3333-4333-8333-333333333333",
  devis: "44444444-4444-4444-8444-444444444444",
};

/** Moment affiché par toutes les captures : un mardi, 9 h 41 à Paris. */
export const MAINTENANT = new Date("2027-01-12T08:41:00Z");

const jour = 24 * 3600 * 1000;
/** Date ISO à `jours` de maintenant, à l'heure de Paris donnée (heure d'hiver). */
function le(jours, heure = 9, minute = 0) {
  const d = new Date(MAINTENANT.getTime() + jours * jour);
  d.setUTCHours(heure - 1, minute, 0, 0);
  return d.toISOString();
}
const date = (iso) => iso.slice(0, 10);
const id = (famille, n) =>
  `00000000-0000-4000-8000-${famille}${String(n).padStart(12 - famille.length, "0")}`;

const PHOTOS = {
  avant: "pexels-19980228.jpg",
  depose: "pexels-8488031.jpg",
  tuyaux: "pexels-8488035.jpg",
  plomberie: "pexels-6419128.jpg",
  carrelage: "pexels-11806490.jpg",
  apres: "pexels-7614405.jpg",
  cuisine: "pexels-10961064.jpg",
  bain: "pexels-6934184.jpg",
};

const TRADES = [
  ["electricien", "Électricien"],
  ["plombier", "Plombier"],
  ["chauffagiste", "Chauffagiste"],
  ["climaticien", "Climaticien"],
  ["macon", "Maçon"],
  ["peintre", "Peintre"],
  ["plaquiste", "Plaquiste"],
  ["carreleur", "Carreleur"],
  ["menuisier", "Menuisier"],
  ["charpentier", "Charpentier"],
  ["couvreur", "Couvreur"],
  ["facadier", "Façadier"],
  ["serrurier", "Serrurier"],
  ["terrassier", "Terrassier"],
  ["paysagiste", "Paysagiste"],
].map(([code, label]) => ({ code, label }));

/** Lignes du devis de la salle de bain (TVA 10 % : rénovation d'un logement de plus de deux ans). */
const LIGNES = [
  ["main_oeuvre", "Dépose de la baignoire et évacuation", 1000, "forfait", 38000],
  ["materiel", "Receveur de douche extra-plat 120 × 90 cm", 1000, "u", 39000],
  ["materiel", "Paroi de douche fixe, verre 8 mm", 1000, "u", 52000],
  ["materiel", "Colonne de douche thermostatique", 1000, "u", 24500],
  ["materiel", "Meuble vasque 80 cm et miroir", 1000, "u", 64000],
  ["autre", "Faïence murale, fourniture et pose", 18000, "m2", 7500],
  ["main_oeuvre", "Raccordements et évacuations", 12000, "h", 5500],
].map(([type, designation, quantity_milli, unit, unit_price_ht_cents], position) => ({
  position,
  type,
  designation,
  description: null,
  quantity_milli,
  unit,
  unit_price_ht_cents,
  vat_rate_bp: 1000,
  is_option: false,
  total_ht_cents: Math.round((quantity_milli * unit_price_ht_cents) / 1000),
}));
const HT = LIGNES.reduce((total, ligne) => total + ligne.total_ht_cents, 0);
const TTC = HT + Math.round(HT / 10);
const ACOMPTE = Math.round(TTC * 0.3);

const ARTISANS = [
  [
    IDS.artisan,
    "Julien Ferrand",
    "julien.jpg",
    12,
    2.4,
    true,
    ["Salle de bain", "Recherche de fuite"],
  ],
  [
    id("0000000a", 2),
    "Sophie Lambert",
    "sophie.jpg",
    9,
    4.8,
    true,
    ["Chauffe-eau", "Salle de bain"],
  ],
  [id("0000000a", 3), "Marc Bellini", "marc.jpg", 21, 7.1, false, ["Sanitaires", "Canalisations"]],
  [id("0000000a", 4), "Karim Haddad", "karim.jpg", 7, 9.6, true, ["Dépannage", "Robinetterie"]],
].map(
  ([artisan_id, display_name, avatar, experience_years, distance_km, disponible, specialties]) => ({
    artisan_id,
    display_name,
    experience_years,
    distance_km,
    available_now: disponible,
    available_from: disponible ? null : date(le(5)),
    avatar_path: `demo/${avatar}`,
    specialties,
    hors_zone: false,
    verified: true,
    menao_score: null,
    zone_city: "Nice",
    zone_communes: [],
    zone_mode: "rayon",
    zone_radius_km: 25,
  }),
);

const JOURNAL = [
  ["photo", null, PHOTOS.carrelage, 0, 8, 22],
  ["message", "Le carrelage est posé, les joints seront faits cet après-midi.", null, 0, 8, 20],
  ["photo", null, PHOTOS.plomberie, -1, 15, 10],
  ["photo", null, PHOTOS.tuyaux, -4, 11, 0],
  ["message", "Dépose terminée, les arrivées d'eau de la douche sont en place.", null, -4, 11, 5],
].map(([kind, message, photo, jours, heure, minute], i) => ({
  id: id("0000000d", i + 1),
  kind,
  message,
  storage_path: photo ? `${IDS.chantier}/${photo}` : null,
  created_at: le(jours, heure, minute),
  author_id: IDS.artisan,
}));

const chantierParticulier = {
  chantier_id: IDS.chantier,
  project_id: IDS.projet,
  title: "Rénovation de la salle de bain",
  description:
    "Remplacer la baignoire par une douche à l'italienne, changer le meuble vasque et refaire la faïence.",
  trade_label: "Plombier",
  adresse: "18 rue de la Buffa",
  code_postal: "06000",
  ville_nom: "Nice",
  status: "en_cours",
  appointment_at: le(-15, 10),
  start_at: le(-5, 8, 30),
  finished_at: null,
  received_at: null,
  closed_at: null,
  created_at: le(-20),
  artisan_id: IDS.artisan,
  artisan_name: "Julien Ferrand",
  artisan_phone: null,
  artisan_avatar_path: "demo/julien.jpg",
  photo_path: `${IDS.projet}/${PHOTOS.bain}`,
  quote_id: IDS.devis,
  quote_status: "signe",
  quote_total_ttc_cents: TTC,
  deposit_cents: ACOMPTE,
  deposit_status: "paye",
  start_payment_cents: 0,
  start_payment_status: null,
  balance_cents: TTC - ACOMPTE,
  balance_status: null,
};

/** Projet de la salle de bain, relu par l'écran du choix des artisans. */
const PROJET = {
  id: IDS.projet,
  analyzed_at: le(-20),
  ai_confidence: 0.92,
  trade_code: "plombier",
  lieu_type: "appartement",
  room_codes: ["salle-de-bain"],
  surface: "moins_10",
  ville_code_insee: "06088",
  ville_nom: "Nice",
  code_postal: "06000",
  adresse: "18 rue de la Buffa",
  date_mode: "des_que_possible",
  date_souhaitee: null,
  urgence: false,
  work_type_codes: ["sanitaires"],
  description: chantierParticulier.description,
};

const DEMANDES = [
  [
    1,
    "Douche à l'italienne à la place de la baignoire",
    "Claire",
    "06000",
    "Nice",
    2.1,
    "des_que_possible",
    null,
    false,
    PHOTOS.avant,
    -0.1,
  ],
  [
    2,
    "Remplacement d'un chauffe-eau de 200 L",
    "Hugo",
    "06200",
    "Nice",
    5.4,
    "date",
    date(le(9)),
    false,
    null,
    -0.5,
  ],
  [
    3,
    "Fuite sous l'évier de la cuisine",
    "Nadia",
    "06300",
    "Nice",
    3.2,
    "des_que_possible",
    null,
    true,
    PHOTOS.cuisine,
    -0.8,
  ],
].map(
  ([
    n,
    summary,
    prenom,
    code_postal,
    ville_nom,
    distance_km,
    date_mode,
    date_souhaitee,
    urgence,
    photo,
    jours,
  ]) => ({
    request_id: id("0000000e", n),
    status: "envoyee",
    summary,
    trade_label: "Plombier",
    trade_code: "plombier",
    client_first_name: prenom,
    code_postal,
    ville_nom,
    distance_km,
    budget: null,
    date_mode,
    date_souhaitee,
    urgence,
    photo_path: photo ? `${IDS.projet}/${photo}` : null,
    created_at: new Date(MAINTENANT.getTime() + jours * jour).toISOString(),
    expires_at: new Date(MAINTENANT.getTime() + (3 + jours) * jour).toISOString(),
  }),
);

const CHANTIERS_PRO = [
  [
    IDS.chantier,
    "Rénovation de la salle de bain",
    "Camille",
    "Martin",
    "en_cours",
    -15,
    -5,
    PHOTOS.carrelage,
    "18 rue de la Buffa",
  ],
  [
    IDS.chantierDevis,
    "Création d'une salle d'eau",
    "Paul",
    "Renaud",
    "rdv_planifie",
    -1,
    null,
    null,
    "7 avenue Malausséna",
  ],
  [
    id("0000000c", 3),
    "Recherche de fuite",
    "Léa",
    "Bernard",
    "rdv_planifie",
    0,
    null,
    null,
    "42 rue Gioffredo",
  ],
  [
    id("0000000c", 4),
    "Remplacement du chauffe-eau",
    "Yanis",
    "Morel",
    "devis_signe",
    -9,
    3,
    null,
    "3 boulevard Carnot",
  ],
].map(([chantier_id, title, prenom, nom, status, visite, debut, photo, adresse], i) => ({
  chantier_id,
  request_id: id("0000000e", 20 + i),
  particulier_id: id("0000000f", i + 1),
  client_id: null,
  origin: "demande",
  title,
  client_first_name: prenom,
  client_last_name: nom,
  adresse,
  code_postal: "06000",
  ville_nom: "Nice",
  trade_code: "plombier",
  status,
  appointment_at: le(visite, 14),
  start_at: debut === null ? null : le(debut, 8, 30),
  works_end_at: debut === null ? null : le(debut + 8, 17),
  photo_path: photo ? `${chantier_id}/${photo}` : null,
  request_photo_path: null,
  created_at: le(-20 + i * 4),
}));

const DEVIS_PRO = [
  [IDS.devis, IDS.chantier, "Rénovation de la salle de bain", "Camille Martin", "signe", TTC, -12],
  [
    id("00000044", 2),
    id("0000000c", 4),
    "Remplacement du chauffe-eau",
    "Yanis Morel",
    "signe",
    168000,
    -6,
  ],
  [
    id("00000044", 3),
    id("0000000c", 5),
    "Remplacement des radiateurs",
    "Inès Garnier",
    "envoye",
    326000,
    -2,
  ],
].map(([quote_id, chantier_id, title, client_name, status, total_ttc_cents, envoi], i) => ({
  quote_id,
  chantier_id,
  title,
  client_name,
  status,
  total_ttc_cents,
  numero: `DEVIS-2027-000${i + 1}`,
  version: 1,
  line_count: 7 - i,
  sent_at: le(envoi, 18),
  updated_at: le(envoi, 18),
  appointment_at: le(envoi - 3, 14),
  last_opened_at: le(envoi + 1, 19),
  open_count: 2,
}));

// Encaissements des derniers mois, pour les barres de l'onglet Argent.
const PAIEMENTS_PRO = [
  [ACOMPTE, -9, "acompte"],
  [214000, -4, "solde"],
  [386000, -27, "solde"],
  [142000, -34, "acompte"],
  [455000, -58, "solde"],
  [298000, -90, "solde"],
  [367000, -121, "solde"],
  [241000, -152, "solde"],
  [318000, -183, "solde"],
].map(([amount_cents, jours, kind], i) => ({
  chantier_id: i === 0 ? IDS.chantier : id("0000000c", 40 + i),
  quote_id: i === 0 ? IDS.devis : id("00000044", 40 + i),
  amount_cents,
  paid_at: le(jours, 15),
  status: "paye",
  kind,
}));

const demandeDuDevis = {
  id: id("0000000e", 21),
  status: "acceptee",
  created_at: le(-6),
  expires_at: le(-3),
  refusal_reason: null,
  message: null,
  description: "Créer une salle d'eau dans une chambre : douche, meuble vasque et faïence.",
  summary: "Création d'une salle d'eau",
  trade: "Plombier",
  trade_code: "plombier",
  lieu_type: "appartement",
  surface: "moins_10",
  rooms: ["Salle de bain"],
  work_types: ["Installation de sanitaires"],
  urgence: false,
  date_mode: "des_que_possible",
  date_souhaitee: null,
  ville_nom: "Nice",
  code_postal: "06000",
  adresse: "7 avenue Malausséna",
  lat: null,
  lon: null,
  photos: [],
  client: { first_name: "Paul", last_name: "Renaud", phone: null, email: null },
  chantier_id: IDS.chantierDevis,
  chantier: {
    id: IDS.chantierDevis,
    status: "rdv_planifie",
    title: "Création d'une salle d'eau",
    created_at: le(-6),
    start_at: null,
    cancelled_at: null,
  },
  appointment: { starts_at: le(-1, 14), status: "planifie", notes: null },
};

/** Réponses des RPC et des tables lues par les écrans capturés, selon le rôle. */
export function donnees(role) {
  const pro = role === "artisan";
  return {
    rpc: {
      requests_opening: { open: true, sms: true, opens_at: "2027-01-01T00:00:00Z" },
      my_unread_messages: pro ? 2 : 1,
      my_unread_notifications: pro ? 3 : 1,
      my_team_context: pro
        ? { role: "patron", artisan_id: IDS.artisan, entreprise: "JF Plomberie" }
        : null,
      my_conversations: [],
      // Particulier
      match_artisans: ARTISANS,
      artisans_feminine_trades: [{ artisan_id: id("0000000a", 2), label: "Plombière" }],
      particulier_requests: [],
      particulier_chantiers: pro ? [] : [chantierParticulier],
      chantier_messages: [],
      chantier_update_authors: [],
      chantier_money_summary: null,
      chantier_decennale_attestation: null,
      // Artisan
      artisan_inbox: DEMANDES,
      artisan_chantiers: CHANTIERS_PRO,
      artisan_chantier_detail: demandeDuDevis,
      artisan_quotes: DEVIS_PRO,
      artisan_previous_lines: [],
      my_response_stats: [{ minutes: 95, responses: 12 }],
      my_ai_agents: null,
      my_welcome_gift: null,
    },
    tables: {
      trades: TRADES,
      work_types: [
        { code: "sanitaires", label: "Installation de sanitaires", trade_code: "plombier" },
      ],
      rooms: [{ code: "salle-de-bain", label: "Salle de bain" }],
      profiles: pro
        ? { first_name: "Julien", last_name: "Ferrand", avatar_path: "demo/julien.jpg" }
        : { first_name: "Camille", last_name: "Martin", avatar_path: null },
      artisans: {
        id: IDS.artisan,
        status: "valide",
        assujetti_tva: true,
        regime_tva: "reel_normal",
        default_deposit_percent: 30,
        default_start_percent: 0,
        display_name: "Julien Ferrand",
      },
      artisan_charter_acceptances: {
        signer_name: "Julien Ferrand",
        company: "JF Plomberie",
        siret: "00000000000000",
        accepted_at: le(-90),
      },
      subscriptions: { status: "active", past_due_since: null },
      artisan_documents: ["decennale", "rc_pro", "urssaf", "kbis"].map((type) => ({
        type,
        status: "valide",
        date_fin: date(le(300)),
      })),
      // Accueil et « Mes chantiers » cherchent les projets non envoyés : il n'y en a pas.
      projects: (url) => {
        const cherche = url.searchParams.get("id") ?? "";
        return cherche.includes(IDS.projet) ? PROJET : [];
      },
      project_photos: [
        { id: id("0000000b", 1), storage_path: `${IDS.projet}/${PHOTOS.avant}`, position: 0 },
      ],
      payments: pro
        ? PAIEMENTS_PRO
        : [
            {
              amount_cents: ACOMPTE,
              paid_at: le(-9, 15),
              status: "paye",
              kind: "acompte",
              quote_id: IDS.devis,
            },
          ],
      // Éditeur de devis : le brouillon ; ailleurs, le devis signé de la salle de bain.
      quotes: (url) =>
        url.searchParams.get("status") === "eq.brouillon"
          ? [{ id: IDS.devis, total_ttc_cents: TTC, vat_rate_bp: 1000, quote_lines: LIGNES }]
          : [
              {
                id: IDS.devis,
                status: "signe",
                numero: "DEVIS-2027-0001",
                version: 1,
                total_ht_cents: HT,
                total_ttc_cents: TTC,
                valid_until: date(le(20)),
                sent_at: le(-12, 18),
                signed_at: le(-10, 20),
              },
            ],
      chantier_updates: JOURNAL,
      invoices: pro
        ? [
            { issued_on: date(le(-9)), total_ht_cents: Math.round(ACOMPTE / 1.1) },
            { issued_on: date(le(-4)), total_ht_cents: 194500 },
          ]
        : [
            {
              id: id("0000001f", 1),
              numero: "F-2027-0002",
              kind: "acompte",
              issued_on: date(le(-9)),
            },
          ],
      quote_line_costs: [25200, 27900, 36800, 17100, 44500, 4700, 3600].map(
        (unit_cost_cents, position) => ({ position, unit_cost_cents, work_id: null, origin: null }),
      ),
      expenses: [
        { issued_on: date(le(-8)), total_ht_cents: 61200 },
        { issued_on: date(le(-3)), total_ht_cents: 38400 },
      ],
      appointments: [{ starts_at: le(-1, 14) }],
      chantier_work_slots: pro
        ? [-5, -4, 0, 1, 2].map((j) => ({
            id: id("0000005c", j + 9),
            chantier_id: IDS.chantier,
            starts_at: le(j, 8, 30),
            ends_at: le(j, 12, 30),
          }))
        : [],
    },
  };
}
