// Icônes de l'application et des stores, dessinées depuis les tracés officiels du logo (ADR 0493 et
// 0526). Usage, depuis la racine du dépôt : node apps/mobile/store/outils/icones.mjs
/* eslint-disable no-console -- outil en ligne de commande : il rend compte de chaque étape. */
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { LOGO_SYMBOL, LOGO_WORDMARK } from "../../src/lib/logo-paths.ts";

const ici = dirname(fileURLToPath(import.meta.url));
const mobile = resolve(ici, "../..");
const assets = resolve(mobile, "assets");
const android = resolve(mobile, "store", "android");
const { chromium } = createRequire(resolve(mobile, "../web/package.json"))("@playwright/test");

/** Fond de l'icône : même dégradé horizontal que celle du site. */
const FOND = "linear-gradient(90deg, #3156f9 0%, #7691ff 100%)";

// Cadre exact du symbole dans son repère 32 × 28, pour le centrer sur ce que l'œil voit.
const SYMBOLE = { x: 2.7, y: 3.28, largeur: 26.6, hauteur: 21.44 };

/** Symbole blanc de `largeur` pixels, centré dans un carré de `taille` pixels. */
const symbole = (largeur) =>
  `<svg width="${largeur}" height="${(largeur * SYMBOLE.hauteur) / SYMBOLE.largeur}" viewBox="${SYMBOLE.x} ${SYMBOLE.y} ${SYMBOLE.largeur} ${SYMBOLE.hauteur}" overflow="visible" fill="#fff"><path d="${LOGO_SYMBOL.roof}"/><path d="${LOGO_SYMBOL.smile}"/></svg>`;

const carre = (taille, contenu, fond = "transparent") =>
  `<!doctype html><body style="margin:0;background:transparent"><div style="width:${taille}px;height:${taille}px;display:flex;align-items:center;justify-content:center;background:${fond}">${contenu}</div></body>`;

// Écran de démarrage : image de 220 × 148 points (×3), le mot en bas ; le symbole se trace au-dessus.
const DEMARRAGE = { largeur: 660, hauteur: 444, mot: 489, haut: 292 };
const demarrage = `<!doctype html><body style="margin:0;background:transparent"><div style="position:relative;width:${DEMARRAGE.largeur}px;height:${DEMARRAGE.hauteur}px"><svg style="position:absolute;left:${(DEMARRAGE.largeur - DEMARRAGE.mot) / 2}px;top:${DEMARRAGE.haut}px" width="${DEMARRAGE.mot}" viewBox="${LOGO_WORDMARK.viewBox}" overflow="visible" fill="#fff"><path d="${LOGO_WORDMARK.d}"/></svg></div></body>`;

const IMAGES = [
  // Icône de l'iPhone et de l'App Store : sans transparence (exigé par Apple).
  { sortie: join(assets, "icon.png"), taille: 1024, html: carre(1024, symbole(530), FOND) },
  // Icône Android en deux calques. Le téléphone ne montre que les deux tiers du centre.
  {
    sortie: join(assets, "adaptive-icon.png"),
    taille: 1024,
    html: carre(1024, symbole(356)),
    transparent: true,
  },
  {
    sortie: join(assets, "adaptive-icon-fond.png"),
    taille: 1024,
    html: carre(
      1024,
      "",
      "linear-gradient(90deg, #3156f9 0%, #3156f9 16.67%, #7691ff 83.33%, #7691ff 100%)",
    ),
  },
  // Barre d'état Android : blanc sur fond transparent.
  {
    sortie: join(assets, "notification-icon.png"),
    taille: 96,
    html: carre(96, symbole(72)),
    transparent: true,
  },
  {
    sortie: join(assets, "splash-logo.png"),
    taille: DEMARRAGE.largeur,
    hauteur: DEMARRAGE.hauteur,
    html: demarrage,
    transparent: true,
  },
  // Fiche Google Play : icône haute résolution.
  { sortie: join(android, "icone-512.png"), taille: 512, html: carre(512, symbole(265), FOND) },
];

mkdirSync(android, { recursive: true });
const browser = await chromium.launch(
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
);
for (const { sortie, taille, hauteur = taille, html, transparent = false } of IMAGES) {
  const page = await browser.newPage({ viewport: { width: taille, height: hauteur } });
  await page.setContent(html);
  await page.screenshot({ path: sortie, omitBackground: transparent });
  await page.close();
  console.log(sortie.slice(mobile.length + 1));
}
await browser.close();
