// Remplacement des photos d'illustration du site par de vraies photos (ADR 0098) : recadrage aux
// formats du site, WebP léger sans métadonnées (ni position GPS), puis images de partage refaites
// avec le même gabarit (ADR 0094). Voir docs/images/photos-reelles.md.
//
// Usage, depuis la racine du dépôt :
//   node apps/web/scripts/photos-reelles.mjs <dossier>   photos nommées par emplacement
//   node apps/web/scripts/photos-reelles.mjs --partage   images de partage seules, d'après le site
//   node apps/web/scripts/photos-reelles.mjs --variantes versions réduites seules, d'après le site
//
// Noms acceptés : accueil-bandeau.jpg, plombier.jpg, electricien.png… (JPEG, PNG, WebP ou HEIC).
// Cadrage facultatif dans le nom : « plombier@50,30.jpg » garde le point situé à 50 % de la
// largeur et 30 % de la hauteur (centre par défaut).
/* eslint-disable no-console -- outil en ligne de commande : il rend compte de chaque fichier. */
import { Buffer } from "node:buffer";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const web = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = join(web, "public", "images");
const require = createRequire(join(web, "package.json"));
const { chromium } = require("@playwright/test");

/** Emplacements du site : fichier, format et libellé de l'image de partage. */
const EMPLACEMENTS = {
  "accueil-bandeau": { fichier: "accueil-bandeau.webp", largeur: 1536, hauteur: 1024 },
  electricien: { metier: "Électricien" },
  plombier: { metier: "Plombier / chauffagiste" },
  climaticien: { metier: "Climaticien" },
  macon: { metier: "Maçon" },
  peintre: { metier: "Peintre" },
  plaquiste: { metier: "Plaquiste / staffeur" },
  carreleur: { metier: "Carreleur" },
  menuisier: { metier: "Menuisier / fermetures" },
  couvreur: { metier: "Couvreur / charpentier" },
  etancheur: { metier: "Étancheur" },
  facadier: { metier: "Façadier" },
  serrurier: { metier: "Serrurier" },
  terrassier: { metier: "Terrassier" },
  paysagiste: { metier: "Jardinier / paysagiste" },
};
const formatDe = (code) =>
  code === "accueil-bandeau"
    ? EMPLACEMENTS[code]
    : { fichier: `metiers/${code}.webp`, largeur: 800, hauteur: 1200 };
/** Version réduite, même cadrage, pour les petits écrans et les vignettes (srcset, ADR 0103). */
const varianteDe = (code) =>
  code === "accueil-bandeau"
    ? { fichier: "accueil-bandeau-960.webp", largeur: 960, hauteur: 640 }
    : { fichier: `metiers/${code}-400.webp`, largeur: 400, hauteur: 600 };
const QUALITE_WEBP = 0.82;

const TYPES = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

/** Photo en data URL (même origine que la page : le canevas peut l'exporter). HEIC via sips. */
function dataUrl(chemin) {
  let source = chemin;
  let ext = extname(chemin).toLowerCase();
  if (ext === ".heic" || ext === ".heif") {
    source = join(mkdtempSync(join(tmpdir(), "menao-heic-")), "photo.jpg");
    execFileSync("sips", ["-s", "format", "jpeg", chemin, "--out", source], { stdio: "ignore" });
    ext = ".jpg";
  }
  const type = TYPES[ext];
  if (!type) throw new Error(`format non pris en charge : ${basename(chemin)}`);
  return `data:${type};base64,${readFileSync(source).toString("base64")}`;
}

/** Recadre (object-fit: cover) et encode en WebP ; renvoie les octets. */
async function recadrer(page, src, { largeur, hauteur }, x, y) {
  const base64 = await page.evaluate(
    async ({ src, largeur, hauteur, x, y, qualite }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const echelle = Math.max(largeur / img.naturalWidth, hauteur / img.naturalHeight);
      const l = largeur / echelle;
      const h = hauteur / echelle;
      const sx = Math.min(Math.max(img.naturalWidth * x - l / 2, 0), img.naturalWidth - l);
      const sy = Math.min(Math.max(img.naturalHeight * y - h / 2, 0), img.naturalHeight - h);
      const canvas = document.createElement("canvas");
      canvas.width = largeur;
      canvas.height = hauteur;
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(img, sx, sy, l, h, 0, 0, largeur, hauteur);
      return canvas.toDataURL("image/webp", qualite).split(",")[1];
    },
    { src, largeur, hauteur, x, y, qualite: QUALITE_WEBP },
  );
  return Buffer.from(base64, "base64");
}

const police = (poids) =>
  pathToFileURL(
    createRequire(resolve(web, "../mobile/package.json")).resolve(
      `@expo-google-fonts/google-sans/${poids}/GoogleSans_${poids}.ttf`,
    ),
  ).href;

/** Image de partage 1200 × 630, même gabarit que celles générées pour l'ADR 0094. */
function partage(photo, metier) {
  // Espaces insécables : « l'artisan du BTP » reste sur une ligne, comme sur le site.
  const titre = metier ?? "Trouvez l'artisan\u00a0du\u00a0BTP";
  const suite = metier ? "dans les Alpes‑Maritimes" : "dont vous avez besoin";
  const puces = ["Gratuit pour vous", "Artisans vérifiés", "Paiement direct à l'artisan"];
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>
@font-face { font-family: GS; src: url(${police("500Medium")}); font-weight: 500; }
@font-face { font-family: GS; src: url(${police("400Regular")}); font-weight: 400; }
* { box-sizing: border-box; margin: 0; }
body { width: 1200px; height: 630px; overflow: hidden; position: relative; background: #1a2a8c; font-family: GS, sans-serif; }
.photo { position: absolute; top: 0; right: 0; height: 100%; width: 62%; object-fit: cover; }
.voile { position: absolute; inset: 0; background: linear-gradient(90deg, #1a2a8c 0%, rgba(37,57,184,.96) 46%, rgba(37,57,184,.55) 66%, rgba(37,57,184,0) 82%); }
.texte { position: relative; height: 100%; width: 660px; padding: 64px; display: flex; flex-direction: column; justify-content: space-between; color: #fff; }
.logo { display: flex; align-items: center; gap: 13px; font-weight: 500; font-size: 38px; letter-spacing: -0.03em; line-height: 1; }
.logo svg { width: 45px; }
.logo svg { overflow: visible; }
.logo .mot { width: auto; height: 24px; }
h1 { font-weight: 500; font-size: 54px; line-height: 1.06; letter-spacing: -0.02em; }
h1 span { color: #b9c8ff; }
p { margin-top: 20px; font-size: 23px; line-height: 1.35; color: rgba(255,255,255,.86); }
.puces { display: flex; gap: 12px; font-size: 17px; }
.puces span { border-radius: 999px; border: 1px solid rgba(255,255,255,.3); background: rgba(255,255,255,.1); padding: 8px 16px; white-space: nowrap; }
</style></head><body>
<img class="photo" src="${photo}"><div class="voile"></div>
<div class="texte">
  <div class="logo"><svg viewBox="0 0 32 28" fill="none"><path d="M8.632 7.68L14.682 3.695C15.502 3.153 16.498 3.153 17.318 3.695L23.368 7.68C24.54 8.456 24.832 10.009 24.071 11.151C23.309 12.308 21.756 12.616 20.599 11.839L16 8.822L11.401 11.839C10.244 12.616 8.691 12.308 7.929 11.151C7.168 10.009 7.46 8.456 8.632 7.68Z" fill="#fff"/><path d="M3.33 19.017C2.392 17.962 2.51 16.366 3.55 15.457C4.59 14.535 6.171 14.637 7.109 15.662C9.365 18.153 12.47 19.691 16 19.691C19.53 19.691 22.635 18.153 24.891 15.662C25.829 14.637 27.41 14.535 28.45 15.457C29.49 16.366 29.608 17.962 28.67 19.017C25.521 22.532 21.083 24.715 16 24.715C10.917 24.715 6.479 22.532 3.33 19.017Z" fill="#fff"/></svg><svg class="mot" viewBox="0 0 720.67 130.01" fill="#fff"><path d="M0 125.6L0 52.6C0 21.58 20.5 0 53.03 0C69.57 0 83.95 5.8 92.97 16.53C102.84 5.69 116.69 0 133.01 0C166.18 0 185.72 21.26 185.72 52.6L185.72 125.6L157.38 125.6L157.38 53.68C157.38 38.11 148.68 28.56 132.58 28.56C117.44 28.56 107.14 38.22 107.14 53.68L107.14 125.6L78.8 125.6L78.8 53.68C78.8 38.22 69.03 28.56 53.25 28.56C37.9 28.56 28.34 38.22 28.34 53.68L28.34 125.6ZM321.63 98.01C311.22 117.87 290.5 130.01 266.45 130.01C229.95 130.01 202.68 103.81 202.68 65.38C202.68 28.13 229.41 0 265.7 0C301.88 0 324.75 26.09 324.75 61.84C324.75 65.38 324.32 68.6 323.99 71.28L247.34 71.28L247.34 50.35L296.4 50.35C292.75 33.71 281.91 23.3 265.81 23.3C243.91 23.3 230.81 41.55 230.81 65.16C230.81 87.39 245.41 104.56 266.45 104.56C280.19 104.56 290.71 98.23 297.91 87.28ZM341.38 125.6L341.38 53.14C341.38 21.69 362.21 0 394.63 0C427.05 0 447.67 21.69 447.67 53.14L447.67 125.6L419.32 125.6L419.32 53.68C419.32 38 409.77 28.56 394.63 28.56C379.17 28.56 369.73 38 369.73 53.68L369.73 125.6ZM468.38 26.19C480.94 8.16 499.19 0 521.52 0C554.8 0 575.63 18.79 575.63 50.03L575.63 125.6L547.07 125.6L547.07 114.55C540.2 123.67 528.61 129.9 511.43 129.9C484.49 129.9 464.63 114.65 464.63 88.46C464.63 63.55 484.38 47.45 517.12 47.45L530.01 47.45L530.01 68.71L516.91 68.71C501.23 68.71 492.75 76.01 492.75 88.03C492.75 100.27 501.88 106.39 515.62 106.39C534.08 106.39 547.07 94.04 547.07 76.76L547.07 49.28C547.07 33.49 536.77 23.83 520.34 23.83C506.92 23.83 495.33 29.41 487.49 39.83ZM656.25 0C692.86 0 720.67 27.8 720.67 64.63C720.67 101.45 692.86 129.25 656.25 129.25C619.65 129.25 591.84 101.45 591.84 64.63C591.84 27.8 619.65 0 656.25 0ZM656.25 26.95C635.53 26.95 620.18 42.51 620.18 64.63C620.18 86.74 635.53 102.31 656.25 102.31C676.97 102.31 692.32 86.74 692.32 64.63C692.32 42.51 676.97 26.95 656.25 26.95Z"/></svg></div>
  <div><h1>${titre}<br><span>${suite}</span></h1><p>Artisans vérifiés. Devis, signature, paiement et suivi du chantier au même endroit.</p></div>
  <div class="puces">${puces.map((p) => `<span>${p}</span>`).join("")}</div>
</div></body></html>`;
}

async function refairePartage(browser, code) {
  const metier = EMPLACEMENTS[code].metier ?? null;
  const photo = pathToFileURL(join(publicDir, formatDe(code).fichier)).href;
  const dossier = mkdtempSync(join(tmpdir(), "menao-partage-"));
  const fichier = join(dossier, "page.html");
  writeFileSync(fichier, partage(photo, metier));
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto(pathToFileURL(fichier).href, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  const sortie = join(publicDir, "og", `${code === "accueil-bandeau" ? "menao" : code}.jpg`);
  await page.screenshot({ path: sortie, type: "jpeg", quality: 82 });
  await page.close();
  console.log(`  partage : ${sortie.slice(web.length + 1)}`);
}

const args = process.argv.slice(2);
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
);
try {
  if (args.includes("--partage")) {
    for (const code of Object.keys(EMPLACEMENTS)) await refairePartage(browser, code);
  } else if (args.includes("--variantes")) {
    const page = await browser.newPage();
    for (const code of Object.keys(EMPLACEMENTS)) {
      const variante = varianteDe(code);
      const octets = await recadrer(
        page,
        dataUrl(join(publicDir, formatDe(code).fichier)),
        variante,
        0.5,
        0.5,
      );
      writeFileSync(join(publicDir, variante.fichier), octets);
      console.log(`public/images/${variante.fichier} (${Math.round(octets.length / 1000)} Ko)`);
    }
  } else {
    const dossier = args[0];
    if (!dossier)
      throw new Error("indiquez le dossier des photos (voir docs/images/photos-reelles.md)");
    const page = await browser.newPage();
    let traitees = 0;
    for (const nom of readdirSync(dossier).sort()) {
      const m = nom.match(/^([a-z-]+)(?:@(\d{1,3}),(\d{1,3}))?\.[a-z]+$/i);
      if (!m || !(m[1] in EMPLACEMENTS)) {
        if (!nom.startsWith(".")) console.warn(`ignoré (nom inconnu) : ${nom}`);
        continue;
      }
      const code = m[1];
      const x = m[2] ? Number(m[2]) / 100 : 0.5;
      const y = m[3] ? Number(m[3]) / 100 : 0.5;
      const format = formatDe(code);
      const octets = await recadrer(page, dataUrl(join(dossier, nom)), format, x, y);
      writeFileSync(join(publicDir, format.fichier), octets);
      const variante = varianteDe(code);
      writeFileSync(
        join(publicDir, variante.fichier),
        await recadrer(page, dataUrl(join(dossier, nom)), variante, x, y),
      );
      console.log(
        `${nom} → public/images/${format.fichier} (${Math.round(octets.length / 1000)} Ko)`,
      );
      await refairePartage(browser, code);
      traitees += 1;
    }
    console.log(
      traitees
        ? `${traitees} photo(s) remplacée(s). Pensez à mettre à jour docs/images/photos-generees.md et photos-reelles.md.`
        : "Aucune photo reconnue.",
    );
  }
} finally {
  await browser.close();
}
