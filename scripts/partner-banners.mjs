#!/usr/bin/env node
// Bannières du kit partenaire (ADR 0141) : SVG statiques aux couleurs de MENAO, servies par le
// site (apps/web/public/bannieres). Textes repris du site, aucune promesse nouvelle.
// Usage : node scripts/partner-banners.mjs
import { mkdirSync, writeFileSync } from "node:fs";

const OUT = new URL("../apps/web/public/bannieres/", import.meta.url);
const FONT = "'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif";
const STRONG = "#3451d1";

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/'/g, "&#39;");

/** Logo (toit et sourire), blanc, `size` = largeur en px. */
function mark(x, y, size, opacity = 1) {
  const k = size / 32;
  return `<g transform="translate(${x} ${y}) scale(${k})" fill="none" stroke="#fff" stroke-opacity="${opacity}" stroke-linecap="round">
    <path d="M10.07 9.76 16 5.84 21.93 9.76" stroke-width="5.08" stroke-linejoin="round"/>
    <path d="M5.23 17.43C10.96 23.82 21.04 23.82 26.77 17.43" stroke-width="5.07"/>
  </g>`;
}
/** Mot « menao » du logo officiel (apps/web/src/components/brand/logo-paths.ts), repère 496 × 90. */
const WORDMARK =
  "M31.1 0.2l3.7-0.2 5.4 0 2.6 0.2 0.4 0.3 4.6 1 5.4 2.2 2.6 1.3 4 2.8 3.5 3.4 0.5 0.3 0.6-0.3 3.7-3.4 3.1-2.3 4-2.1 4-1.6 4-1.1 4-0.6 3.6-0.1 4 0.1 4 0.6 4 1.1 4.6 2 6.5 4 4.9 4.7 0.4 1 2.1 2.3 1.5 2.4 2.3 4.6 1 3 1.3 6 0.4 4 0 49-0.2 1-0.4 0.4-16.4 0-2 0.1-0.6-0.5-0.1-1.6 0-48.4-0.6-4-2.3-4.8-2.3-2.8-1.9-1.4-2.2-1.5-2-0.8-3.6-0.8-2.4-0.2-2 0.1-3 0.6-2.6 1-2.4 1.6-2.3 2-1.3 1.4-1.5 2.6-1.3 3-0.6 4 0 47.4-0.1 2.6-0.5 0.4-18.4 0.2-0.5-0.6-0.2-50-0.6-4-1-2.6-1.7-2.9-3-3.1-1-0.8-4-2.1-4-0.8-3.6 0-4 0.8-4 2-1.8 1.5-2.2 2.2-0.4 1.2-1.2 1.6-1.3 3-0.7 4 0 50-0.4 0.4-0.4 0.1-16-0.1-2 0.1-0.6-0.2-0.1-1.9 0.1-49 0.4-5 0.6-2.4 1.2-4 0.4-0.6 0.3-1 1.3-3 2.8-4.4 2.7-3 4.2-4 0.7-0.3 2-1.7 2-1 0.4-0.5 3-1.4 5-1.9zM175.2 0.2l4-0.2 5 0 4 0.2 4.6 0.7 3 0.7 5.4 2.1 5.6 3.3 5.5 4.8 1.9 2.4 0.6 0.4 0.1 0.6 0.6 0.6 2.6 4 2.8 7 1.2 4.4 0.3 0.6 0.8 8 0.1 4-0.2 3.4-0.3 1.8-1.6 0.2-50.4-0.1-0.7-0.3 0-0.6 0.1-0.4 0-12.6 0.4-0.4 32.6 0 0.7-0.6-0.3-2-1.5-4.4-3.3-4.8-4-3.3-0.6-0.2-3.4-1.8-2-0.7-2-0.4-5-0.4-2.6 0.1-4 0.8-4 1.9-5 3.7-2.4 3-2 3.3-2 5.2-0.7 3-0.2 2-0.3 0.6 0 7.4 0.5 4 1 4 1.6 4 0.6 0.6 0.3 1 2.6 3.4 3.6 3.2 4 2.4 2.4 1 2.6 0.5 5.4 0.6 3.6-0.1 4-0.7 4-1.5 5-3.4 2.1-2 2.3-2.9 0.6-1 1-0.9 0.4 0 6.6 3.4 2 0.7 0.4 0.5 4.6 2.2 1.6 1-1.6 3-3 4-3.9 4-2.9 2.6-2.6 2-3.6 2.1-4.2 1.9-4.8 1.5-4 0.7-4.6 0.4-7 0-4-0.5-4-0.8-5-1.5-4-1.8-3.4-2-4.6-3.5-3.2-3.1-0.2-0.4-0.6-0.4-3.3-4.2-0.1-0.6-2.3-3.4-1.4-3-1.9-5-0.9-4-0.7-4-0.2-4 0.2-7.4 0.5-4 0.9-4 1.4-4 1.5-4 1.3-1.8 1.2-2.2 0.5-0.6 2.1-3.4 2.2-2.6 5-4.7 3-2.2 4.6-2.5 3.4-1.5 2-0.7 1.6-0.3 0.4-0.3zM266.9 0.2l3.9-0.2 5.4 0.2 6.6 1.3 5.4 2.3 2.6 1.4 4 2.8 3.4 3.5 0.6 0.2 3.1 4.1 0.9 1.4 0.9 2 0.6 0.6 1.7 4 1.2 4 0.4 3.4 0.4 0.6 0.1 2.4 0.2 51-0.5 1-18.6 0-0.2-0.4-0.1-2.6 0-47.4-0.6-4-2.3-5-2.8-3-1.8-1.6-2.6-1.5-2.6-0.9-1.4-0.3-3.6-0.3-4 0.5-4 1.6-2.2 1.5-1.8 1.5-2 2.5-2.4 5-0.5 4 0 50-0.5 0.5-2.6 0-16-0.1-0.3-0.4 0-50 0.2-4 0.8-4 0.3-0.6 0.9-3.4 2.1-4.8 3-4.5 4.2-4.7 3.7-3 4.7-2.8 0.4-0.5 3-1.2 5-1.5zM350.0 0.2l5.2-0.4 9 0.4 6.6 1 5.4 1.8 3.6 1.7 4.7 3.1 3.7 3.7 3.6 5.4 1.3 2.9 0.9 3.4 0.4 0.6 0.6 4 0.5 4 0 53-0.1 1-0.5 0.4-18.1 0.1-0.6-0.5-0.1-7 0.1-1-0.1-0.6-0.3-0.4-0.9 0.4-2.6 3-3.6 3-1.9 1.3-5.8 2.7-4.8 1.2-4 0.4-5 0-4-0.4-4-0.9-0.4-0.4-3.6-1.2-4-2.3-4-3.3-4-5.1-1.5-3-1.2-3.4-1-5.6 0.4-7.4 1-4 1.2-3 1.1-2.1 0.6-0.5 2.4-3.4 3.4-3 1.2-0.6 0.4-0.7 4-2.3 6.6-2.2 5.4-1 4-0.5 12.6 0 0.6 0.3 0.1 1 0.1 12.4-0.4 1-9 0-4 0.4-4 1-3 1.8-2.7 2.8-1.4 2.6-0.7 3-0.1 2 0.2 2.4 0.2 1 1.4 3 2.1 2.6 4 2.4 4 0.9 4 0.1 3.6-0.3 4-1.1 4-2 3.1-2.6 3.1-4 1.9-4 1.1-4 0.2-3-0.2-22-0.5-2.4-2-4-1.7-2.2-1.7-1.4-0.2-0.4-5.1-2.6-4.6-1-5-0.3-4 0.3-4 1.3-4.7 2.3-4.2 3-2.5 2.9-0.6 0.3-1-0.3-2.4-2.2-0.6-0.1-4.4-3.9-0.6-0.1-3-2.4-0.7-0.8-0.1-0.4 0.6-0.6 0.2-0.4 1.8-2 1.8-1.6 0.4-0.7 3.4-2.7 3.9-2.6 3.3-1.5 1-0.3 0.4-0.4 3.6-1 0.4-0.4zM443.8 0.2l7.4-0.4 4.6 0.2 3 0.2 4 0.8 0.4 0.3 3.6 0.9 4 1.5 0.4 0.5 4.8 2.6 1.6 1 0.6 0.7 0.6 0.2 3.4 3.1 4.6 5 4.2 7 1.6 4 1.4 4 1.3 8 0.1 7.4-0.4 4-0.6 4-0.4 0.6-0.7 3.4-1.8 4.6-2.3 4.4-2.4 3.9-1 1.1-2.6 2.6-0.4 0.8-4 3.6-4 2.6-4 2.1-3.6 1.3-0.4 0.5-4 1-4 0.7-4 0.4-7.6 0-4-0.5-4-0.7-5-1.6-7-3.4-4-2.8-2.9-2.6-5.3-6 0-0.4-2.4-3.6-1.5-3-2-5-0.7-3.4-0.4-0.6-1-8 0.1-7.4 0.5-4 2.1-8 2.1-4.7 1.7-3.3 1.3-1.4 0.4-1.1 2-2.5 1.6-1.5 1.2-1.5 0.8-0.6 1.4-1.4 5-3.7 4-2.1 4-1.6 3.6-1 0.4-0.3zM448.8 18.2l-4 0.7-2.7 0.9-2.9 1.3-4 2.7-3.6 4-2.5 4-1.5 4-1 6.4 0 5 0.6 4 1.6 5 1.6 3 0.5 0.6 0.1 0.4 1.8 2.3 2.4 2.4 4 2.8 4 1.7 4 1 3 0.2 4.6-0.2 4-0.9 4-1.6 4-2.6 0.3-0.5 3.7-3.6 2.1-3.4 1.1-2.6 1.2-4 0.6-4-0.2-7.4-0.7-4-1.5-4-2.4-4-4.2-4.4-3.3-2.2-4.7-2.1-4-0.8-3-0.2z";
function logo(x, y, size) {
  const h = size * 0.46;
  const k = h / 90;
  return `${mark(x, y, size)}<path transform="translate(${x + size * 1.12} ${y + size * 0.21}) scale(${k})" fill="#fff" d="${WORDMARK}"/>`;
}
function text(
  x,
  y,
  size,
  value,
  { weight = 700, opacity = 1, anchor = "start", fill = "#fff" } = {},
) {
  return `<text x="${x}" y="${y}" font-family="${FONT}" font-size="${size}" font-weight="${weight}" fill="${fill}" fill-opacity="${opacity}" text-anchor="${anchor}">${esc(value)}</text>`;
}
function pill(x, y, w, h, label, size) {
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${h / 2}" fill="#fff"/>
  ${text(x + w / 2, y + h / 2 + size * 0.36, size, label, { anchor: "middle", fill: STRONG })}`;
}
function svg(w, h, title, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(title)}">
  <title>${esc(title)}</title>
  <defs>
    <linearGradient id="fond" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#0b1438"/>
      <stop offset="0.45" stop-color="#1a2b85"/>
      <stop offset="0.8" stop-color="#4869f6"/>
      <stop offset="1" stop-color="#8ea4fb"/>
    </linearGradient>
  </defs>
  <rect width="${w}" height="${h}" rx="${Math.min(12, h / 6)}" fill="url(#fond)"/>
  ${body}
</svg>
`;
}

const CLIENT = "MENAO : trouvez un artisan du bâtiment vérifié";
const PRO = "MENAO pour les artisans : des chantiers près de chez vous, sans commission";

const banners = {
  "particuliers-728x90": svg(
    728,
    90,
    CLIENT,
    [
      logo(20, 30, 30),
      text(146, 42, 18, "Trouvez un artisan du bâtiment vérifié"),
      text(146, 63, 12, "Artisans vérifiés · Gratuit pour vous · Sans engagement", {
        weight: 500,
        opacity: 0.85,
      }),
      pill(548, 25, 160, 40, "Décrire mon projet", 15),
    ].join("\n  "),
  ),
  "particuliers-300x250": svg(
    300,
    250,
    CLIENT,
    [
      logo(24, 24, 30),
      text(24, 104, 24, "Trouvez un artisan"),
      text(24, 134, 24, "du bâtiment vérifié"),
      text(24, 164, 13, "Artisans vérifiés · Gratuit pour vous", { weight: 500, opacity: 0.85 }),
      pill(24, 188, 252, 40, "Décrire mon projet", 15),
    ].join("\n  "),
  ),
  "particuliers-160x600": svg(
    160,
    600,
    CLIENT,
    [
      logo(20, 30, 28),
      text(20, 150, 21, "Trouvez"),
      text(20, 177, 21, "un artisan"),
      text(20, 204, 21, "du bâtiment"),
      text(20, 231, 21, "vérifié"),
      text(20, 300, 13, "✓ Artisans vérifiés", { weight: 500, opacity: 0.9 }),
      text(20, 324, 13, "✓ Gratuit pour vous", { weight: 500, opacity: 0.9 }),
      text(20, 348, 13, "✓ Sans engagement", { weight: 500, opacity: 0.9 }),
      mark(20, 380, 120, 0.14),
      pill(12, 524, 136, 44, "Décrire mon projet", 12.5),
    ].join("\n  "),
  ),
  "particuliers-320x50": svg(
    320,
    50,
    CLIENT,
    [
      mark(12, 12, 26),
      text(46, 30, 13, "Trouvez un artisan vérifié"),
      pill(220, 10, 90, 30, "Commencer", 12.5),
    ].join("\n  "),
  ),
  "artisans-728x90": svg(
    728,
    90,
    PRO,
    [
      logo(20, 30, 30),
      text(146, 42, 17, "Artisans : des chantiers près de chez vous"),
      text(146, 63, 12, "0 % de commission · Paiements versés sur votre compte", {
        weight: 500,
        opacity: 0.85,
      }),
      pill(528, 25, 180, 40, "Créer mon compte pro", 14),
    ].join("\n  "),
  ),
  "artisans-300x250": svg(
    300,
    250,
    PRO,
    [
      logo(24, 24, 30),
      text(24, 98, 22, "Artisans du bâtiment :"),
      text(24, 126, 22, "des chantiers"),
      text(24, 154, 22, "près de chez vous"),
      text(24, 178, 13, "0 % de commission", { weight: 500, opacity: 0.85 }),
      pill(24, 192, 252, 40, "Créer mon compte pro", 15),
    ].join("\n  "),
  ),
};

mkdirSync(OUT, { recursive: true });
for (const [name, content] of Object.entries(banners)) {
  writeFileSync(new URL(`menao-${name}.svg`, OUT), content);
  console.log(`menao-${name}.svg`);
}
