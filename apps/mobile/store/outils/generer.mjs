// Visuels des stores (ADR 0097, refaits pour l'ADR 0526) : captures des vrais écrans de
// l'application (version web Expo, données fictives servies à la place de Supabase), mises en page
// aux formats App Store et Google Play, et image de présentation Google Play. Les icônes viennent de
// `icones.mjs`.
//
// Prérequis : serveur Expo lancé (`pnpm --filter mobile start`, port 8081) et Chromium de
// Playwright installé. Usage, depuis la racine du dépôt :
//   node apps/mobile/store/outils/generer.mjs              (tout)
//   node apps/mobile/store/outils/generer.mjs 6-demandes   (seulement ces écrans)
//   node apps/mobile/store/outils/generer.mjs --decouvrir  (affiche les requêtes non servies)
/* eslint-disable no-console -- outil en ligne de commande : il rend compte de chaque étape. */
import { Buffer } from "node:buffer";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { LOGO_SYMBOL, LOGO_WORDMARK } from "../../src/lib/logo-paths.ts";
import { IDS, MAINTENANT, donnees } from "./donnees.mjs";

const ici = dirname(fileURLToPath(import.meta.url));
const store = resolve(ici, "..");
const mobile = resolve(store, "..");
const requireWeb = createRequire(resolve(mobile, "../web/package.json"));
const requireMobile = createRequire(resolve(mobile, "package.json"));
const { chromium } = requireWeb("@playwright/test");
const decouvrir = process.argv.includes("--decouvrir");
const seulement = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const BASE = process.env.EXPO_URL ?? "http://localhost:8081";
const BRUTES = process.env.CAPTURES ?? mkdtempSync(join(tmpdir(), "menao-captures-"));

// Adresse Supabase de l'application (publique) : toutes ses requêtes sont interceptées.
const envFile = readFileSync(resolve(mobile, ".env"), "utf8");
const supabaseUrl = new URL(envFile.match(/^EXPO_PUBLIC_SUPABASE_URL=(.*)$/m)[1].trim());
const ref = supabaseUrl.hostname.split(".")[0];

/** Écrans capturés, dans l'ordre des stores. Accroches reprises de textes déjà publiés. */
const ECRANS = [
  {
    nom: "1-accueil",
    chemin: "/accueil",
    role: "particulier",
    titre: "Trouvez l'artisan pro du BTP dont vous avez besoin",
  },
  {
    nom: "2-projet",
    chemin: "/recherche?metier=plombier",
    role: "particulier",
    saisie:
      "Remplacer ma baignoire par une douche à l'italienne et refaire la faïence, appartement à Nice.",
    titre: "Décrivez votre projet, avec vos mots",
  },
  {
    nom: "3-artisans",
    chemin: `/projet/${IDS.projet}/artisans`,
    role: "particulier",
    cocher: 2,
    titre: "Choisissez vos artisans, tous vérifiés",
  },
  {
    nom: "4-suivi",
    chemin: `/chantier/${IDS.chantier}`,
    role: "particulier",
    defiler: "Suivi du chantier",
    titre: "Suivez vos chantiers, depuis votre poche",
  },
  {
    nom: "5-espace-pro",
    chemin: "/pro",
    role: "artisan",
    titre: "Artisans : tout votre chantier dans une seule app",
  },
  {
    nom: "6-demandes",
    chemin: "/pro/demandes",
    role: "artisan",
    titre: "Vous savez tout avant d'accepter",
  },
  {
    nom: "7-devis",
    chemin: `/pro-chantier/${IDS.chantierDevis}/devis`,
    role: "artisan",
    titre: "Vous dictez, MENAO rédige le devis",
  },
  {
    nom: "8-argent",
    chemin: "/pro/argent",
    role: "artisan",
    titre: "Paiements directs, sans commission",
  },
];

/** Formats demandés : téléphone 9:16 (Google Play) et iPhone 6,9 pouces (App Store). */
const FORMATS = [
  { dossier: "android", largeur: 1080, hauteur: 1920, os: "android" },
  { dossier: "ios", largeur: 1320, hauteur: 2868, os: "ios" },
];

// Écran capturé, en points : la barre d'état est dessinée par le cadre du téléphone.
const ECRAN = { largeur: 402, hauteur: 820, densite: 3 };

/** Session fictive (jeton non signé, jamais envoyé ailleurs qu'à l'interception). */
function session(role) {
  const id = role === "artisan" ? IDS.artisan : IDS.particulier;
  const exp = Math.floor(MAINTENANT.getTime() / 1000) + 24 * 3600;
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const user = {
    id,
    aud: "authenticated",
    role: "authenticated",
    email: "demo@exemple.invalid",
    app_metadata: { role },
    user_metadata: {},
    is_anonymous: false,
    created_at: "2026-09-01T09:00:00Z",
  };
  const token = `${b64({ alg: "none", typ: "JWT" })}.${b64({ sub: id, exp, role: "authenticated", app_metadata: { role } })}.demo`;
  return {
    user,
    value: {
      access_token: token,
      refresh_token: "demo",
      expires_at: exp,
      expires_in: 24 * 3600,
      token_type: "bearer",
      user,
    },
  };
}

/** Photo de démonstration demandée au stockage, d'après la fin de son chemin. */
function photo(chemin) {
  const fichier = join(ici, "photos", basename(chemin));
  return existsSync(fichier) ? { body: readFileSync(fichier), contentType: "image/jpeg" } : null;
}

/** Répond à une requête Supabase avec les données fictives ; null si elle n'est pas prévue. */
function repondre(request, data, user) {
  const url = new URL(request.url());
  const path = decodeURIComponent(url.pathname);
  const single = (request.headers()["accept"] ?? "").includes("vnd.pgrst.object");
  if (path.startsWith("/auth/v1/user")) return { json: user };
  if (path.startsWith("/rest/v1/rpc/")) {
    const fn = path.slice("/rest/v1/rpc/".length);
    return fn in data.rpc ? { json: data.rpc[fn] } : null;
  }
  if (path.startsWith("/rest/v1/")) {
    const table = path.slice("/rest/v1/".length);
    if (request.method() === "HEAD") {
      return { status: 200, headers: { "content-range": "*/0" }, body: "" };
    }
    const value = data.tables[table];
    if (value === undefined) return null;
    const resolved = typeof value === "function" ? value(url) : value;
    const rows = Array.isArray(resolved) ? resolved : [resolved];
    return { json: single ? (rows[0] ?? null) : rows };
  }
  if (path.startsWith("/functions/v1/")) return { json: {} };
  const signature = "/storage/v1/object/sign/";
  if (path.startsWith(signature) && request.method() === "POST") {
    const [bucket, ...reste] = path.slice(signature.length).split("/");
    const lien = (p) => `/object/sign/${bucket}/${p}?token=demo`;
    const { paths } = JSON.parse(request.postData() || "{}");
    return paths
      ? { json: paths.map((p) => ({ path: p, signedURL: lien(p), error: null })) }
      : { json: { signedURL: lien(reste.join("/")) } };
  }
  if (path.startsWith("/storage/v1/")) return photo(path);
  return null;
}

async function capturer(browser, ecran, sortie) {
  const data = donnees(ecran.role);
  const context = await browser.newContext({
    viewport: { width: ECRAN.largeur, height: ECRAN.hauteur },
    deviceScaleFactor: ECRAN.densite,
    locale: "fr-FR",
    timezoneId: "Europe/Paris",
    reducedMotion: "reduce",
  });
  const s = session(ecran.role);
  await context.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [`sb-${ref}-auth-token`, JSON.stringify(s.value)],
  );
  const manquantes = new Set();
  await context.route(
    (u) => u.hostname === supabaseUrl.hostname,
    async (route) => {
      const reponse = repondre(route.request(), data, s.user);
      if (reponse) return route.fulfill(reponse);
      const u = new URL(route.request().url());
      manquantes.add(`${route.request().method()} ${u.pathname}${u.search}`);
      // Requête non prévue : réponse vide, sans jamais joindre Supabase.
      return route.fulfill({ json: u.pathname.includes("/rpc/") ? null : [] });
    },
  );
  const page = await context.newPage();
  await page.clock.setFixedTime(MAINTENANT);
  page.on("pageerror", (e) => console.error(`  ${ecran.nom} : ${e.message}`));
  await page.goto(BASE + ecran.chemin, { waitUntil: "load" });
  await page.waitForTimeout(6000);
  if (ecran.saisie) {
    await page.locator("textarea").first().fill(ecran.saisie);
    await page.locator("textarea").first().blur();
    await page.waitForTimeout(600);
  }
  // Premières cases de la liste cochées (artisans choisis).
  for (let i = 0; i < (ecran.cocher ?? 0); i += 1) {
    await page.getByRole("checkbox").nth(i).click({ timeout: 4000 });
    await page.waitForTimeout(400);
  }
  if (ecran.defiler) {
    // Titre de la partie à montrer, amené près du haut de l'écran.
    const repere = page.getByText(ecran.defiler, { exact: true }).first();
    await repere.evaluate((el) => el.scrollIntoView({ block: "start", behavior: "instant" }));
    await page.mouse.move(200, 400);
    await page.mouse.wheel(0, -200);
    await page.waitForTimeout(500);
  }
  // Avertissements de développement d'Expo masqués.
  await page.addStyleTag({
    content: "[data-testid*='logbox'], #logbox { display: none !important; }",
  });
  await page.screenshot({ path: sortie });
  // Couleurs du haut et du bas de la capture, prolongées sous la barre d'état et la barre de gestes.
  const [haut, bas] = await page.evaluate(
    async (source) => {
      const image = new Image();
      image.src = source;
      await image.decode();
      const toile = document.createElement("canvas");
      toile.width = image.width;
      toile.height = image.height;
      const dessin = toile.getContext("2d");
      dessin.drawImage(image, 0, 0);
      const couleur = (x, y) =>
        `rgb(${[...dessin.getImageData(x, y, 1, 1).data.slice(0, 3)].join(" ")})`;
      // En haut, la couleur change de gauche à droite (lueur bleue) : dégradé en cinq points.
      const points = [0, 0.25, 0.5, 0.75, 0.999].map((p) =>
        couleur(Math.floor(p * image.width), 0),
      );
      return [
        `linear-gradient(90deg, ${points.join(", ")})`,
        couleur(Math.floor(image.width / 2), image.height - 1),
      ];
    },
    `data:image/png;base64,${readFileSync(sortie).toString("base64")}`,
  );
  if (manquantes.size && decouvrir) {
    console.log(`  ${ecran.nom}, requêtes non servies :\n    ${[...manquantes].join("\n    ")}`);
  }
  await context.close();
  return { haut, bas };
}

const police = (paquet, fichier) =>
  pathToFileURL(requireMobile.resolve(`@expo-google-fonts/${paquet}/${fichier}`)).href;
const POLICES = `
@font-face { font-family: Titre; src: url(${police("inter-tight", "700Bold/InterTight_700Bold.ttf")}); }
@font-face { font-family: Texte; src: url(${police("inter", "600SemiBold/Inter_600SemiBold.ttf")}); }
* { box-sizing: border-box; margin: 0; }`;

const symbole = (attributs) =>
  `<svg viewBox="2.7 3.28 26.6 21.44" overflow="visible" fill="#fff" ${attributs}><path d="${LOGO_SYMBOL.roof}"/><path d="${LOGO_SYMBOL.smile}"/></svg>`;
const mot = (attributs) =>
  `<svg viewBox="${LOGO_WORDMARK.viewBox}" overflow="visible" fill="#fff" ${attributs}><path d="${LOGO_WORDMARK.d}"/></svg>`;

const RESEAU = {
  android: `<svg viewBox="0 0 58 16"><path d="M0 5.4a13 13 0 0 1 18 0L9 15Z"/><path d="M36 1v14H22Z"/><rect x="42" y="2.6" width="8" height="12.4" rx="1.8"/><rect x="44.4" y="1" width="3.2" height="2.4" rx=".8"/></svg>`,
  ios: `<svg viewBox="0 0 66 12"><rect x="0" y="7" width="3" height="5" rx="1"/><rect x="5" y="5" width="3" height="7" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/><path d="M30 3.5a9 9 0 0 1 12 0l-1.6 1.7a6.6 6.6 0 0 0-8.8 0ZM32.6 6.4a5.4 5.4 0 0 1 6.8 0L36 10Z"/><rect x="45" y="1" width="18" height="10" rx="3" fill="none" stroke="#111728" stroke-opacity=".4"/><rect x="47" y="3" width="13" height="6" rx="1.5"/><rect x="64" y="4" width="1.6" height="4" rx=".8" fill-opacity=".4"/></svg>`,
};

/** Téléphone neutre de `w` pixels de large, avec la capture sous sa barre d'état. */
function telephone(w, os, capture, couleurs) {
  const pt = (w * 0.955) / ECRAN.largeur; // un point de l'application, en pixels
  const barre = (os === "ios" ? 50 : 38) * pt;
  return {
    css: `
.tel { position: absolute; width: ${w}px; border-radius: ${w * 0.125}px; background: #0d1220;
  padding: ${w * 0.0225}px; box-shadow: 0 0 0 ${w * 0.004}px #3b4360, 0 ${w * 0.05}px ${w * 0.12}px rgba(10, 18, 60, .38); }
.ecran { border-radius: ${w * 0.105}px; overflow: hidden; position: relative; }
.barre { height: ${barre}px; background: ${couleurs.haut}; display: flex; align-items: center; justify-content: space-between;
  padding: 0 ${28 * pt}px; font: ${14.5 * pt}px Texte; color: #111728; }
.barre svg { height: ${(os === "ios" ? 11.5 : 13) * pt}px; fill: #111728; }
.ecran img { width: 100%; display: block; }
.bas { height: ${22 * pt}px; background: ${couleurs.bas}; display: flex; align-items: center; justify-content: center; }
.bas span { width: 32%; height: ${4 * pt}px; border-radius: 99px; background: #111728; }
.camera { position: absolute; left: 50%; transform: translateX(-50%); background: #0d1220; border-radius: 99px;
  ${os === "ios" ? `top: ${11 * pt}px; width: ${112 * pt}px; height: ${32 * pt}px` : `top: ${11 * pt}px; width: ${17 * pt}px; height: ${17 * pt}px`}; }`,
    html: `<div class="tel"><div class="ecran"><div class="barre"><span>9:41</span>${RESEAU[os]}</div><img src="${pathToFileURL(capture).href}"><div class="bas"><span></span></div><div class="camera"></div></div></div>`,
  };
}

/** Page HTML d'un visuel : fond bleu MENAO, accroche, grand téléphone qui sort par le bas. */
function cadre({ largeur, hauteur, os }, ecran, capture, couleurs) {
  const u = largeur / 100; // unité : 1 % de la largeur
  const w = (os === "ios" ? 86 : 79) * u;
  const tel = telephone(w, os, capture, couleurs);
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${POLICES}${tel.css}
body { width: ${largeur}px; height: ${hauteur}px; overflow: hidden; position: relative;
  background: linear-gradient(160deg, #3156f9 0%, #5472fc 55%, #7691ff 100%); }
h1 { position: absolute; top: ${(os === "ios" ? 9 : 6) * u}px; left: ${4 * u}px; right: ${4 * u}px;
  height: ${(os === "ios" ? 20 : 17.5) * u}px; display: flex; align-items: center; justify-content: center; text-align: center;
  text-wrap: balance; color: #fff; font: ${7.4 * u}px/1.1 Titre; letter-spacing: -0.025em; }
.tel { left: 50%; margin-left: ${-w / 2}px; top: ${(os === "ios" ? 35 : 29) * u}px; }
</style></head><body><h1><span>${ecran.titre}</span></h1>${tel.html}</body></html>`;
}

/**
 * Image de présentation Google Play (1024 × 500) : logo, accroche et deux écrans, sans téléphone
 * autour (recommandation de Google).
 */
function presentation(particulier, artisan) {
  const ecran = ({ capture }, classe) =>
    `<img class="${classe}" src="${pathToFileURL(capture).href}">`;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>${POLICES}
body { width: 1024px; height: 500px; overflow: hidden; position: relative; color: #fff;
  background: linear-gradient(100deg, #3156f9 0%, #5472fc 55%, #7691ff 100%); }
.marque { position: absolute; left: 60px; top: 112px; display: flex; align-items: center; gap: 15px; }
h1 { position: absolute; left: 60px; top: 206px; width: 440px; font: 46px/1.1 Titre; letter-spacing: -0.025em; }
img { position: absolute; width: 228px; border-radius: 24px; box-shadow: 0 16px 44px rgba(10, 18, 60, .3); }
.a { left: 516px; top: 92px; }
.b { left: 764px; top: 44px; }
</style></head><body>
<div class="marque">${symbole('height="44"')}${mot('height="30"')}</div>
<h1>Trouvez l'artisan pro du BTP dont vous avez besoin</h1>
${ecran(particulier, "a")}${ecran(artisan, "b")}
</body></html>`;
}

async function rendre(browser, html, largeur, hauteur, sortie, quality) {
  const fichier = join(mkdtempSync(join(tmpdir(), "menao-store-")), "page.html");
  writeFileSync(fichier, html);
  const page = await browser.newPage({ viewport: { width: largeur, height: hauteur } });
  await page.goto(pathToFileURL(fichier).href, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: sortie, type: "jpeg", quality });
  await page.close();
}

const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
);
mkdirSync(BRUTES, { recursive: true });
const faits = {};
/** Capture un écran puis le met en page dans chaque format. */
async function traiter(ecran) {
  const capture = join(BRUTES, `${ecran.nom}.png`);
  const couleurs = await capturer(browser, ecran, capture);
  faits[ecran.nom] = { capture, couleurs };
  if (decouvrir) return;
  for (const format of FORMATS) {
    mkdirSync(join(store, format.dossier), { recursive: true });
    await rendre(
      browser,
      cadre(format, ecran, capture, couleurs),
      format.largeur,
      format.hauteur,
      join(store, format.dossier, `${ecran.nom}.jpg`),
      90,
    );
  }
  console.log(`visuel ${ecran.nom}`);
}
// Trois écrans à la fois : assez pour aller vite, sans surcharger la machine.
const file = ECRANS.filter((e) => !seulement.length || seulement.includes(e.nom));
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let ecran = file.shift(); ecran; ecran = file.shift()) await traiter(ecran);
  }),
);
const [particulier, artisan] = [faits["1-accueil"], faits["5-espace-pro"]];
if (!decouvrir && particulier && artisan) {
  const sortie = join(store, "android", "presentation-1024x500.jpg");
  await rendre(browser, presentation(particulier, artisan), 1024, 500, sortie, 92);
  console.log("image de présentation Google Play");
}
await browser.close();
