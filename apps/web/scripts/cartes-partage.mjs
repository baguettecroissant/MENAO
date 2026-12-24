// Cartes de partage du site (aperçu d'un lien dans WhatsApp, un SMS ou un réseau social, ADR 0541) :
// le haut de chaque vraie page, décor et titre seuls, en 1 200 × 630, dans public/images/og.
//
// Usage, avec le site lancé (pnpm --filter web dev), depuis la racine du dépôt :
//   node apps/web/scripts/cartes-partage.mjs                      toutes les cartes
//   node apps/web/scripts/cartes-partage.mjs formules pro-macon   quelques cartes
//   SITE=http://localhost:3080 node apps/web/scripts/cartes-partage.mjs
//
// À refaire quand le haut d'une page change (titre, photo, décor), puis à regarder une par une.
/* eslint-disable no-console -- outil en ligne de commande : il rend compte de chaque carte. */
import { Buffer } from "node:buffer";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const web = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const sortie = join(web, "public", "images", "og");
const { chromium } = createRequire(join(web, "package.json"))("@playwright/test");
const SITE = process.env.SITE ?? "http://localhost:3000";
const LARGEUR = 1200;
const HAUTEUR = 630;
const POIDS_MAX = 150_000;

const METIERS = [
  "plombier",
  "electricien",
  "macon",
  "peintre",
  "menuisier",
  "carreleur",
  "plaquiste",
  "couvreur",
  "climaticien",
  "facadier",
  "etancheur",
  "serrurier",
  "terrassier",
  "paysagiste",
];

/** Titre : taille, largeur de la colonne de texte. */
const titre = (taille, largeur) => `
  .sd-title { font-size: ${taille}px !important; }
  ${largeur ? `.sd-text, .tv-text, .cw-text, .tw-text { width: ${largeur}px !important; max-width: none !important; }` : ""}`;

/** Réglages communs : ni menu, ni texte d'appui, ni bouton ; le décor sur toute la carte. */
const COMMUN = `
  nextjs-portal, .tape, .sh-burger, .sh-main, .sd-checks, .sd-eyebrow, .sd-lead, .sd-actions,
  .tv-hint, .tv-inside, footer, nav[aria-label="Fil d'Ariane"] { display: none !important; }
  html { scrollbar-width: none; overflow: hidden; }
  .sd-sheet { visibility: hidden !important; }
  .sd-hero { height: 630px !important; min-height: 630px !important; max-height: none !important; }
  .sd-title { font-size: 82px !important; line-height: 0.98 !important; letter-spacing: -0.042em !important; max-width: none !important; margin: 0 !important; text-wrap: balance; }
  .sd-text, .tv-text { padding-top: 96px !important; padding-bottom: 0 !important; justify-content: center !important; }`;

const maison = (taille) => `
  .tv-text { width: 660px !important; }
  .sd-title { font-size: ${taille}px !important; line-height: 1 !important; }`;

/** Carte : adresse de la page et réglages propres. */
const CARTES = {
  accueil: [
    "/",
    `.hs-search, .hs-hero .hs-lead { display: none !important; }
     .hs-hero h1 { font-size: 88px !important; line-height: 0.98 !important; margin-top: 14px !important; }`,
  ],
  // Carte générale : la ville et le logo, pour les pages sans carte à elles.
  menao: [
    "/",
    `.hs-hero { visibility: hidden !important; }
     .sh-logo { position: fixed !important; left: 50% !important; top: 128px !important; transform: translateX(-50%) scale(2.5) !important; transform-origin: 50% 0 !important; }`,
  ],
  pro: [
    "/pro",
    `.photo-actions, .photo-lead { display: none !important; }
     .photo-hero { padding-top: 0 !important; }
     .photo-title { font-size: 69px !important; line-height: 0.99 !important; margin-top: 0 !important; }`,
  ],
  formules: ["/pro/formules", titre(70, 700)],
  secretaire: ["/pro/secretaire-telephonique", titre(74, 660)],
  devis: ["/pro/logiciel-devis", titre(80, 620)],
  facturation: ["/pro/facturation", titre(84, 700)],
  acompte: ["/pro/acompte-en-ligne", titre(70, 640)],
  "faq-pro": ["/pro/faq", titre(96, 700)],
  garanties: ["/garanties", titre(88, 640)],
  fonctionnement: ["/comment-ca-marche", titre(74, 600)],
  contact: ["/contact", titre(92, 600)],
  faq: ["/faq", titre(96, 620)],
  guides: ["/guides", titre(80, 660)],
  "a-propos": ["/a-propos", titre(84, 680)],
  partenaires: ["/partenaires", titre(72, 680)],
  metiers: ["/metiers", `${titre(64)} .tw-text { padding-top: 120px !important; }`],
  villes: ["/villes", ""],
  conseiller: [
    "/devenir-conseiller",
    `${titre(80, 560)}
     .cw-checks { display: none !important; }
     .cw-hero { height: 640px !important; position: relative !important; }
     .cw-text { grid-area: auto !important; position: absolute !important; inset: 0 auto auto 0 !important; height: 630px !important; margin: 0 !important; padding: 96px 0 0 64px !important; display: flex !important; flex-direction: column !important; justify-content: center !important; }`,
  ],
  inscription: [
    "/pro/inscription",
    `section.ac-words, .ac-form > *:not(:has(h1)):not(h1), .ac-form button, .ac-form p, header button { display: none !important; }
     .ac-form { max-width: none !important; width: 500px !important; padding: 0 !important; margin: 0 0 0 60px !important; }
     .ac-title { font-size: 66px !important; line-height: 1 !important; letter-spacing: -0.045em !important; }`,
  ],
  connexion: [
    "/connexion",
    `.ac-words, header a:not([aria-label="MENAO"]):not(:has([aria-label="MENAO"])), header button,
     main form, main p, main a, main button, main .grid, main hr { visibility: hidden !important; }
     .ac-title { font-size: 76px !important; line-height: 1 !important; letter-spacing: -0.045em !important; margin-top: 60px !important; }`,
  ],
  recherche: [
    "/recherche",
    `.rh-eyebrow, .rh-panel { display: none !important; }
     .rh-top { height: 630px !important; }
     .rh-title { position: absolute !important; top: 150px !important; left: 32px !important; width: 640px !important; margin: 0 !important; padding: 0 !important; }
     .rh-title h1 { font-size: 76px !important; line-height: 0.99 !important; }`,
  ],
  ...Object.fromEntries(METIERS.map((metier) => [metier, [`/${metier}`, maison(76)]])),
  ...Object.fromEntries(METIERS.map((metier) => [`pro-${metier}`, [`/pro/${metier}`, maison(70)]])),
};

/** Midi à Nice, un jour de février : ni nuit, ni décor de Noël. */
function midiEnFevrier() {
  const Horloge = Date;
  const decalage = new Horloge("2027-02-10T11:00:00Z").getTime() - Horloge.now();
  window.Date = class extends Horloge {
    constructor(...valeurs) {
      if (valeurs.length) super(...valeurs);
      else super(Horloge.now() + decalage);
    }
    static now() {
      return Horloge.now() + decalage;
    }
  };
}

/** Dans le titre, rien ne se coupe après « des », avant « / » ni à un trait d'union. */
function lierLesMots() {
  const mots = document.createTreeWalker(document.querySelector("h1"), NodeFilter.SHOW_TEXT);
  while (mots.nextNode()) {
    const texte = mots.currentNode;
    texte.data = texte.data
      .replace(/ \/ /g, "\u00a0/ ")
      .replace(/(\p{L})-(?=\p{L})/gu, "$1\u2011")
      .replace(/(^|\s)(des|de|du|en) (?=\p{L})/gu, "$1$2\u00a0");
  }
}

/** Photographiée au double, la carte est réduite et allégée jusqu'à 150 Ko au plus. */
async function alleger(page, png) {
  for (let qualite = 0.84; ; qualite -= 0.02) {
    const base64 = await page.evaluate(
      async ({ src, largeur, hauteur, qualite: q }) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        const toile = document.createElement("canvas");
        toile.width = largeur;
        toile.height = hauteur;
        const dessin = toile.getContext("2d");
        dessin.imageSmoothingQuality = "high";
        dessin.drawImage(image, 0, 0, largeur, hauteur);
        return toile.toDataURL("image/jpeg", q).split(",")[1];
      },
      {
        src: `data:image/png;base64,${png.toString("base64")}`,
        largeur: LARGEUR,
        hauteur: HAUTEUR,
        qualite,
      },
    );
    const jpeg = Buffer.from(base64, "base64");
    if (jpeg.length <= POIDS_MAX || qualite < 0.62) return jpeg;
  }
}

async function carte(navigateur, atelier, nom) {
  const [adresse, reglages] = CARTES[nom];
  const page = await navigateur.newPage({
    viewport: { width: LARGEUR, height: HAUTEUR },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
  });
  await page.addInitScript(midiEnFevrier);
  const reponse = await page.goto(SITE + adresse, { waitUntil: "load", timeout: 90_000 });
  if (!reponse?.ok()) throw new Error(`${adresse} : ${reponse?.status()}`);
  await page.addStyleTag({ content: COMMUN + reglages });
  await page.evaluate(() => {
    for (const image of document.querySelectorAll("img[loading=lazy]")) image.loading = "eager";
    window.dispatchEvent(new Event("resize"));
  });
  await page.waitForTimeout(1800);
  await page.evaluate(lierLesMots);
  await page.waitForTimeout(100);
  const jpeg = await alleger(atelier, await page.screenshot());
  await page.close();
  writeFileSync(join(sortie, `${nom}.jpg`), jpeg);
  console.log(`public/images/og/${nom}.jpg (${Math.round(jpeg.length / 1000)} Ko)`);
}

const demandees = process.argv.slice(2);
const inconnue = demandees.find((nom) => !(nom in CARTES));
if (inconnue) throw new Error(`carte inconnue : ${inconnue}`);
const reste = demandees.length ? [...demandees] : Object.keys(CARTES);
const navigateur = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
);
try {
  await Promise.all(
    [1, 2, 3].map(async () => {
      const atelier = await navigateur.newPage();
      for (let nom = reste.shift(); nom; nom = reste.shift()) await carte(navigateur, atelier, nom);
    }),
  );
} finally {
  await navigateur.close();
}
