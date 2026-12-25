// Remplacement des photos d'illustration du site par de vraies photos (ADR 0098) : recadrage aux
// formats du site, WebP léger sans métadonnées (ni position GPS). Voir docs/images/photos-reelles.md.
// Les cartes de partage se refont ensuite avec cartes-partage.mjs (ADR 0541).
//
// Usage, depuis la racine du dépôt :
//   node apps/web/scripts/photos-reelles.mjs <dossier>   photos nommées par emplacement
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
import { fileURLToPath } from "node:url";

const web = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const publicDir = join(web, "public", "images");
const require = createRequire(join(web, "package.json"));
const { chromium } = require("@playwright/test");

/** Emplacements du site : le bandeau de l'accueil et une photo par métier. */
const BANDEAU = "accueil-bandeau";
const EMPLACEMENTS = [
  BANDEAU,
  "electricien",
  "plombier",
  "climaticien",
  "macon",
  "peintre",
  "plaquiste",
  "carreleur",
  "menuisier",
  "couvreur",
  "etancheur",
  "facadier",
  "serrurier",
  "terrassier",
  "paysagiste",
];
const formatDe = (code) =>
  code === BANDEAU
    ? { fichier: "accueil-bandeau.webp", largeur: 1536, hauteur: 1024 }
    : { fichier: `metiers/${code}.webp`, largeur: 800, hauteur: 1200 };
/** Version réduite, même cadrage, pour les petits écrans et les vignettes (srcset, ADR 0103). */
const varianteDe = (code) =>
  code === BANDEAU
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

const args = process.argv.slice(2);
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
);
try {
  if (args.includes("--variantes")) {
    const page = await browser.newPage();
    for (const code of EMPLACEMENTS) {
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
      if (!m || !EMPLACEMENTS.includes(m[1])) {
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
