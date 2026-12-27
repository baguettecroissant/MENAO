/**
 * Dessine les deux planches du dossier d'exemple (F-420, ADR 0588) à partir des cotes de
 * packages/core/src/plan-example-data.ts : les murs, les surfaces et les symboles affichés sont
 * ceux du calcul. À relancer après un changement de ces cotes :
 *   node apps/web/scripts/plan-exemple.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import {
  EXAMPLE_PLAN_DOORS as DOORS,
  EXAMPLE_PLAN_ROOMS as ROOMS,
  EXAMPLE_PLAN_SHEET as SHEET,
  EXAMPLE_PLAN_SYMBOLS as SYMBOLS,
  EXAMPLE_PLAN_WINDOWS as WINDOWS,
} from "../../../packages/core/src/plan-example-data.ts";

const OUT = new URL("../public/images/exemples/", import.meta.url);
const { width: W, height: H, pxPerCm: K, origin, inside, wall } = SHEET;
const DOOR = 83;
const INK = "#1f2430";
const THIN = "#8b93a3";
const BLUE = "#2f4fd0";

const x = (cm) => origin.x + cm * K;
const y = (cm) => origin.y + cm * K;
const n = (value) => Math.round(value * 10) / 10;
const path = (points) => `M${points.map(([a, b]) => `${x(a)} ${y(b)}`).join("L")}Z`;
const line = (x1, y1, x2, y2, extra = "") =>
  `<path d="M${n(x(x1))} ${n(y(y1))}L${n(x(x2))} ${n(y(y2))}"${extra}/>`;
const rect = (x1, y1, x2, y2, extra = "") =>
  `<rect x="${x(x1)}" y="${y(y1)}" width="${(x2 - x1) * K}" height="${(y2 - y1) * K}"${extra}/>`;
const circle = (cx, cy, r, extra = "") =>
  `<circle cx="${x(cx)}" cy="${y(cy)}" r="${r * K}"${extra}/>`;
const text = (cx, cy, size, content, extra = "") =>
  `<text x="${n(cx)}" y="${n(cy)}" font-size="${size}"${extra}>${content}</text>`;

/** Surface d'un contour, en m². */
const areaM2 = (points) =>
  Math.abs(
    points.reduce((sum, [a, b], i) => {
      const [c, d] = points[(i + 1) % points.length];
      return sum + a * d - c * b;
    }, 0),
  ) / 20_000;

/** Murs : le logement plein, moins les pièces. */
function walls(fill) {
  const outer = [
    [-wall, -wall],
    [inside.width + wall, -wall],
    [inside.width + wall, inside.height + wall],
    [-wall, inside.height + wall],
  ];
  return `<path fill="${fill}" fill-rule="evenodd" d="${[outer, ...ROOMS.map((r) => r.points)].map(path).join("")}"/>`;
}

function openings(ink) {
  const parts = [];
  for (const { side, from, size } of WINDOWS) {
    const [x1, y1, x2, y2] =
      side === "top"
        ? [from, -wall, from + size, 0]
        : [inside.width, from, inside.width + wall, from + size];
    parts.push(rect(x1, y1, x2, y2, ` fill="#fff" stroke="${ink}" stroke-width="2.5"`));
    for (const t of [0.42, 0.58]) {
      parts.push(
        side === "top"
          ? line(x1, y1 + wall * t, x2, y1 + wall * t, ` stroke="${ink}" stroke-width="2"`)
          : line(x1 + wall * t, y1, x1 + wall * t, y2, ` stroke="${ink}" stroke-width="2"`),
      );
    }
  }
  for (const { at, wall: dir, hinge, before, entrance } of DOORS) {
    const [a, b] = at;
    const depth = entrance ? wall : 10;
    const flat = dir === "horizontal";
    parts.push(
      flat
        ? rect(a, b, a + DOOR, b + depth, ` fill="#fff"`)
        : rect(a, b, a + depth, b + DOOR, ` fill="#fff"`),
    );
    // Vantail ouvert à 90° et son débattement.
    const start = hinge === "start";
    const side = before ? 0 : depth;
    const [hx, hy] = flat ? [start ? a : a + DOOR, b + side] : [a + side, start ? b : b + DOOR];
    const sign = before ? -1 : 1;
    const [ox, oy] = flat ? [hx, hy + sign * DOOR] : [hx + sign * DOOR, hy];
    const [ex, ey] = flat ? [start ? a + DOOR : a, hy] : [hx, start ? b + DOOR : b];
    // Sens de l'arc : celui qui tourne autour de la charnière.
    const cross = (ox - hx) * (ey - hy) - (oy - hy) * (ex - hx);
    parts.push(
      line(hx, hy, ox, oy, ` stroke="${ink}" stroke-width="5"`),
      `<path fill="none" stroke="${ink}" stroke-width="1.6" d="M${x(ox)} ${y(oy)}A${DOOR * K} ${DOOR * K} 0 0 ${cross > 0 ? 1 : 0} ${x(ex)} ${y(ey)}"/>`,
    );
  }
  return parts.join("");
}

/** Mobilier et appareils, au trait fin. */
function furniture() {
  const r = (x1, y1, x2, y2, radius = 0) =>
    rect(x1, y1, x2, y2, ` fill="#fff"${radius ? ` rx="${radius * K}"` : ""}`);
  const seat = (cx, cy) => r(cx - 19, cy - 19, cx + 19, cy + 19, 6);
  return `<g stroke="${THIN}" stroke-width="2.2" fill="none">${[
    // Séjour : canapé, table basse, table et chaises, gaine technique.
    r(14, 110, 104, 330, 8),
    line(44, 116, 44, 324),
    line(44, 220, 104, 220),
    r(150, 180, 205, 260, 4),
    seat(316, 318),
    seat(384, 318),
    seat(316, 432),
    seat(384, 432),
    r(280, 328, 420, 422, 3),
    // Cuisine : plan de travail, évier, plaque, réfrigérateur.
    `<path fill="#fff" d="${path([
      [510, 0],
      [760, 0],
      [760, 325],
      [700, 325],
      [700, 60],
      [510, 60],
    ])}"/>`,
    r(600, 10, 645, 50, 5),
    line(650, 14, 690, 14),
    line(650, 24, 690, 24),
    line(650, 34, 690, 34),
    line(650, 44, 690, 44),
    r(706, 150, 754, 208, 3),
    circle(719, 165, 7),
    circle(741, 165, 7),
    circle(719, 193, 7),
    circle(741, 193, 7),
    r(698, 331, 758, 396),
    line(698, 331, 758, 396),
    // Chambre 1 : placard à deux vantaux, lit.
    r(770, 8, 830, 258),
    line(824, 8, 824, 140),
    line(830, 126, 830, 258),
    r(910, 130, 1096, 290, 4),
    r(1050, 138, 1090, 204, 6),
    r(1050, 216, 1090, 282, 6),
    line(1036, 130, 1036, 290),
    // Chambre 2 : lit, bureau.
    r(840, 670, 1000, 856, 4),
    r(848, 810, 914, 850, 6),
    r(926, 810, 992, 850, 6),
    line(840, 796, 1000, 796),
    r(654, 760, 714, 856, 2),
    // Salle de bains : receveur, paroi, meuble double vasque, sèche-serviettes.
    r(390, 720, 480, 860),
    line(390, 720, 480, 860),
    line(480, 720, 390, 860),
    line(481, 742, 481, 860, ` stroke="${INK}" stroke-width="5"`),
    r(502, 812, 622, 860, 2),
    `<ellipse cx="${x(532)}" cy="${y(837)}" rx="38" ry="26" fill="#fff"/>`,
    `<ellipse cx="${x(592)}" cy="${y(837)}" rx="38" ry="26" fill="#fff"/>`,
    r(390, 588, 399, 640),
    line(394, 588, 394, 640),
    // WC suspendu, étagères du rangement.
    r(362, 606, 380, 664),
    `<ellipse cx="${x(338)}" cy="${y(635)}" rx="50" ry="36" fill="#fff"/>`,
    r(345, 740, 380, 860),
    line(345, 780, 380, 780),
    line(345, 820, 380, 820),
  ].join("")}</g><g fill="${INK}" opacity=".85">${rect(442, 0, 500, 58, ' fill="none"')}</g>`;
}

/** Place du nom de chaque pièce, en cm : au clair, hors du mobilier. */
const LABELS = {
  Séjour: [262, 96],
  Cuisine: [606, 200],
  "Chambre 1": [945, 66],
  Dégagement: [800, 462],
  Entrée: [128, 700],
  WC: [306, 566],
  Rangement: [302, 762],
  "Salle de bains": [500, 662],
  "Chambre 2": [925, 596],
};
const SMALL = new Set(["WC", "Rangement"]);

function labels(withNotes) {
  return ROOMS.map((room) => {
    const [cx, cy] = LABELS[room.name];
    const small = SMALL.has(room.name);
    const [title, body] = small ? [24, 20] : [34, 26];
    const area = areaM2(room.points).toLocaleString("fr-FR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const rows = [`${area} m²`, ...(withNotes ? [room.floor, room.walls] : [])].filter(Boolean);
    return [
      text(x(cx), y(cy), title, room.name.toUpperCase(), ` font-weight="700" fill="${INK}"`),
      ...rows.map((row, i) =>
        text(
          x(cx),
          y(cy) + (i + 1) * (body + 8) + 2,
          i === 0 ? body : body - 4,
          row,
          i === 0 ? ` font-weight="600" fill="${INK}"` : ` fill="#4a5263" font-style="italic"`,
        ),
      ),
    ].join("");
  }).join("");
}

/** Chaîne de cotes : traits de rappel, tirets obliques et valeurs. */
function chain(values, at, vertical) {
  const parts = [];
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    parts.push(
      vertical ? line(at - 7, v, at + 7, v) : line(v, at - 7, v, at + 7),
      vertical ? line(at - 4, v + 4, at + 4, v - 4) : line(v - 4, at + 4, v + 4, at - 4),
    );
    const next = values[i + 1];
    if (next === undefined) continue;
    parts.push(vertical ? line(at, v, at, next) : line(v, at, next, at));
    if (next - v < 20) continue;
    const mid = (v + next) / 2;
    const label = String(next - v);
    parts.push(
      vertical
        ? `<text transform="translate(${n(x(at) - 10)} ${n(y(mid))}) rotate(-90)" font-size="22" fill="${INK}" stroke="none">${label}</text>`
        : text(x(mid), y(at) - 10, 22, label, ` fill="${INK}" stroke="none"`),
    );
  }
  return `<g stroke="${INK}" stroke-width="1.6" fill="none">${parts.join("")}</g>`;
}

const dimensions = () =>
  [
    chain([0, 440, 500, 510, 760, 770, 1100], -48, false),
    chain([-wall, inside.width + wall], -74, false),
    chain([0, 530, 540, 860], -48, true),
    chain([-wall, inside.height + wall], -74, true),
    chain([0, 250, 260, 380, 390, 640, 650, 1100], inside.height + 52, false),
  ].join("");

function titleBlock(sheet, name) {
  const top = H - 176;
  const cells = [
    [90, 760, "RÉNOVATION D'UN APPARTEMENT DE 3 PIÈCES", "Dossier de consultation des entreprises"],
    [850, 560, name, "Cotes en centimètres"],
    [1410, 330, "ÉCHELLE", "1/50"],
    [1740, 330, "INDICE", "B"],
    [2070, 440, "PLANCHE", sheet],
  ];
  return `<g><rect x="90" y="${top}" width="2420" height="116" fill="#fff" stroke="${INK}" stroke-width="3"/>${cells
    .map(
      ([left, , title, sub], i) =>
        `${i ? `<path d="M${left} ${top}V${top + 116}" stroke="${INK}" stroke-width="2"/>` : ""}<g text-anchor="start">${text(left + 22, top + 48, 24, title, ` font-weight="700" fill="${INK}"`)}${text(left + 22, top + 88, 24, sub, ` fill="#4a5263"`)}</g>`,
    )
    .join("")}</g>`;
}

/** Symboles normalisés du plan d'électricité, centrés sur leur place. */
const DRAW = {
  point_lumineux: `<circle r="20" fill="#fff"/><path d="M-14 -14L14 14M14 -14L-14 14"/>`,
  spot: `<circle r="13" fill="#fff"/><circle r="4" fill="${BLUE}"/>`,
  applique: `<path fill="#fff" d="M-20 9A20 20 0 0 1 20 9Z"/><path d="M-11 5L11 -9M11 5L-11 -9"/>`,
  prise: `<path fill="#fff" d="M-17 -8A17 17 0 0 0 17 -8"/><path d="M-20 -8H20M0 9V21"/>`,
  prise_specialisee: `<path fill="${BLUE}" d="M-17 -8A17 17 0 0 0 17 -8Z"/><path d="M-20 -8H20M0 9V21"/>`,
  interrupteur: `<circle r="9" fill="#fff"/><path d="M6 -6L24 -24L31 -17"/>`,
  prise_rj45_tv: `<path fill="#fff" d="M-16 -13H16V13H-16Z"/><path d="M-8 13V5H8V13"/>`,
  tableau: `<path fill="#fff" d="M-36 -17H36V17H-36Z"/><path fill="${BLUE}" d="M-36 17L36 -17V17Z"/>`,
};
const NAMES = {
  point_lumineux: "Point lumineux",
  spot: "Spot encastré",
  applique: "Applique",
  prise: "Prise 16 A",
  prise_specialisee: "Prise spécialisée",
  interrupteur: "Interrupteur",
  prise_rj45_tv: "Prise RJ45",
  tableau: "Tableau",
};
const symbol = (type, px, py, angle = 0) =>
  `<g transform="translate(${n(px)} ${n(py)})${angle ? ` rotate(${angle})` : ""}" fill="none" stroke="${BLUE}" stroke-width="3">${DRAW[type]}</g>`;

/** Appareils posés contre un mur : leur côté plat est tourné vers lui. */
const AGAINST_WALL = new Set(["applique", "prise", "prise_specialisee", "prise_rj45_tv"]);

/** Mur le plus proche d'un point de la pièce : angle du dessin et décalage vers ce mur. */
function facing([a, b]) {
  const room = ROOMS.find(({ points }) => {
    const [xs, ys] = [points.map((p) => p[0]), points.map((p) => p[1])];
    return a > Math.min(...xs) && a < Math.max(...xs) && b > Math.min(...ys) && b < Math.max(...ys);
  });
  const xs = room.points.map((p) => p[0]);
  const ys = room.points.map((p) => p[1]);
  return [
    { gap: b - Math.min(...ys), angle: 0, dx: 0, dy: -1 },
    { gap: Math.max(...xs) - a, angle: 90, dx: 1, dy: 0 },
    { gap: Math.max(...ys) - b, angle: 180, dx: 0, dy: 1 },
    { gap: a - Math.min(...xs), angle: -90, dx: -1, dy: 0 },
  ].sort((one, two) => one.gap - two.gap)[0];
}

const symbols = () =>
  SYMBOLS.flatMap(([type, places]) =>
    places.map((place) => {
      const [px, py] = [x(place[0]), y(place[1])];
      if (!AGAINST_WALL.has(type)) return symbol(type, px, py);
      const { angle, dx, dy } = facing(place);
      // L'applique a son côté plat en bas : un demi-tour de plus que les prises.
      return symbol(type, px + dx * 10, py + dy * 10, type === "applique" ? angle + 180 : angle);
    }),
  ).join("");

const legend = () =>
  SYMBOLS.map(([type], i) => {
    const left = 120 + i * 302;
    const at = H - 212;
    return `${symbol(type, left + 14, at)}<g text-anchor="start">${text(left + (type === "tableau" ? 68 : 58), at + 8, 23, NAMES[type], ` fill="${INK}"`)}</g>`;
  }).join("");

function sheet(body, label) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Inter,Helvetica,Arial,sans-serif" text-anchor="middle" role="img" aria-label="${label}"><rect width="${W}" height="${H}" fill="#fff"/>${body}</svg>\n`;
}

mkdirSync(OUT, { recursive: true });
writeFileSync(
  new URL("plan-projet.svg", OUT),
  sheet(
    [
      walls(INK),
      openings(INK),
      furniture(),
      labels(true),
      dimensions(),
      titleBlock("A 01", "PLAN PROJET"),
    ].join(""),
    "Plan projet d'un appartement de 3 pièces",
  ),
);
writeFileSync(
  new URL("plan-electricite.svg", OUT),
  sheet(
    [
      walls("#b9bfca"),
      openings("#9aa2b1"),
      labels(false),
      symbols(),
      legend(),
      titleBlock("E 01", "PLAN D'ÉLECTRICITÉ"),
    ].join(""),
    "Plan d'électricité d'un appartement de 3 pièces",
  ),
);
