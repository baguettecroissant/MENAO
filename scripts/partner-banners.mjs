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
  return `<g transform="translate(${x} ${y}) scale(${k})" fill="#fff" fill-opacity="${opacity}">
    <path d="M8.632 7.68L14.682 3.695C15.502 3.153 16.498 3.153 17.318 3.695L23.368 7.68C24.54 8.456 24.832 10.009 24.071 11.151C23.309 12.308 21.756 12.616 20.599 11.839L16 8.822L11.401 11.839C10.244 12.616 8.691 12.308 7.929 11.151C7.168 10.009 7.46 8.456 8.632 7.68Z"/>
    <path d="M3.33 19.017C2.392 17.962 2.51 16.366 3.55 15.457C4.59 14.535 6.171 14.637 7.109 15.662C9.365 18.153 12.47 19.691 16 19.691C19.53 19.691 22.635 18.153 24.891 15.662C25.829 14.637 27.41 14.535 28.45 15.457C29.49 16.366 29.608 17.962 28.67 19.017C25.521 22.532 21.083 24.715 16 24.715C10.917 24.715 6.479 22.532 3.33 19.017Z"/>
  </g>`;
}
/** Mot « menao » du logo officiel (apps/web/src/components/brand/logo-paths.ts), repère 720,67 × 130. */
const WORDMARK =
  "M0 125.6L0 52.6C0 21.58 20.5 0 53.03 0C69.57 0 83.95 5.8 92.97 16.53C102.84 5.69 116.69 0 133.01 0C166.18 0 185.72 21.26 185.72 52.6L185.72 125.6L157.38 125.6L157.38 53.68C157.38 38.11 148.68 28.56 132.58 28.56C117.44 28.56 107.14 38.22 107.14 53.68L107.14 125.6L78.8 125.6L78.8 53.68C78.8 38.22 69.03 28.56 53.25 28.56C37.9 28.56 28.34 38.22 28.34 53.68L28.34 125.6ZM321.63 98.01C311.22 117.87 290.5 130.01 266.45 130.01C229.95 130.01 202.68 103.81 202.68 65.38C202.68 28.13 229.41 0 265.7 0C301.88 0 324.75 26.09 324.75 61.84C324.75 65.38 324.32 68.6 323.99 71.28L247.34 71.28L247.34 50.35L296.4 50.35C292.75 33.71 281.91 23.3 265.81 23.3C243.91 23.3 230.81 41.55 230.81 65.16C230.81 87.39 245.41 104.56 266.45 104.56C280.19 104.56 290.71 98.23 297.91 87.28ZM341.38 125.6L341.38 53.14C341.38 21.69 362.21 0 394.63 0C427.05 0 447.67 21.69 447.67 53.14L447.67 125.6L419.32 125.6L419.32 53.68C419.32 38 409.77 28.56 394.63 28.56C379.17 28.56 369.73 38 369.73 53.68L369.73 125.6ZM468.38 26.19C480.94 8.16 499.19 0 521.52 0C554.8 0 575.63 18.79 575.63 50.03L575.63 125.6L547.07 125.6L547.07 114.55C540.2 123.67 528.61 129.9 511.43 129.9C484.49 129.9 464.63 114.65 464.63 88.46C464.63 63.55 484.38 47.45 517.12 47.45L530.01 47.45L530.01 68.71L516.91 68.71C501.23 68.71 492.75 76.01 492.75 88.03C492.75 100.27 501.88 106.39 515.62 106.39C534.08 106.39 547.07 94.04 547.07 76.76L547.07 49.28C547.07 33.49 536.77 23.83 520.34 23.83C506.92 23.83 495.33 29.41 487.49 39.83ZM656.25 0C692.86 0 720.67 27.8 720.67 64.63C720.67 101.45 692.86 129.25 656.25 129.25C619.65 129.25 591.84 101.45 591.84 64.63C591.84 27.8 619.65 0 656.25 0ZM656.25 26.95C635.53 26.95 620.18 42.51 620.18 64.63C620.18 86.74 635.53 102.31 656.25 102.31C676.97 102.31 692.32 86.74 692.32 64.63C692.32 42.51 676.97 26.95 656.25 26.95Z";
function logo(x, y, size) {
  const h = size * 0.46;
  const k = h / 130;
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
