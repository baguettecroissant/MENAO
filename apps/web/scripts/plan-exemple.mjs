/**
 * Dessine les planches des dossiers d'exemple, l'appartement (F-420, ADR 0588) et la maison (F-436,
 * ADR 0603), à partir des cotes de packages/core/src/plan-example-data.ts : les murs, les surfaces
 * et les symboles affichés sont ceux du calcul. À relancer après un changement de ces cotes :
 *   node apps/web/scripts/plan-exemple.mjs
 */
import { mkdirSync, writeFileSync } from "node:fs";
import {
  EXAMPLE_HOUSE_DOORS,
  EXAMPLE_HOUSE_ROOMS,
  EXAMPLE_HOUSE_SHEET,
  EXAMPLE_HOUSE_WINDOWS,
  EXAMPLE_PLAN_DOORS as DOORS,
  EXAMPLE_PLAN_ROOMS as ROOMS,
  EXAMPLE_PLAN_SHEET as SHEET,
  EXAMPLE_PLAN_SYMBOLS as SYMBOLS,
  EXAMPLE_PLAN_WINDOWS as WINDOWS,
} from "../../../packages/core/src/plan-example-data.ts";

const OUT = new URL("../public/images/exemples/", import.meta.url);
const FLAT = { sheet: SHEET, rooms: ROOMS, doors: DOORS, windows: WINDOWS };
const HOUSE = {
  sheet: EXAMPLE_HOUSE_SHEET,
  rooms: EXAMPLE_HOUSE_ROOMS,
  doors: EXAMPLE_HOUSE_DOORS,
  windows: EXAMPLE_HOUSE_WINDOWS,
};
// Même échelle et même origine pour toutes les planches.
const { height: H, pxPerCm: K, origin, inside, wall } = SHEET;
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
function walls({ rooms, sheet: { inside } }, fill) {
  const outer = [
    [-wall, -wall],
    [inside.width + wall, -wall],
    [inside.width + wall, inside.height + wall],
    [-wall, inside.height + wall],
  ];
  return `<path fill="${fill}" fill-rule="evenodd" d="${[outer, ...rooms.map((r) => r.points)].map(path).join("")}"/>`;
}

function openings({ doors, windows, sheet: { inside } }, ink) {
  const parts = [];
  for (const { side, from, size } of windows) {
    const [x1, y1, x2, y2] =
      side === "top"
        ? [from, -wall, from + size, 0]
        : side === "bottom"
          ? [from, inside.height, from + size, inside.height + wall]
          : [inside.width, from, inside.width + wall, from + size];
    parts.push(rect(x1, y1, x2, y2, ` fill="#fff" stroke="${ink}" stroke-width="2.5"`));
    for (const t of [0.42, 0.58]) {
      parts.push(
        side === "right"
          ? line(x1 + wall * t, y1, x1 + wall * t, y2, ` stroke="${ink}" stroke-width="2"`)
          : line(x1, y1 + wall * t, x2, y1 + wall * t, ` stroke="${ink}" stroke-width="2"`),
      );
    }
  }
  for (const { at, wall: dir, hinge, before, entrance } of doors) {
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

const r = (x1, y1, x2, y2, radius = 0) =>
  rect(x1, y1, x2, y2, ` fill="#fff"${radius ? ` rx="${radius * K}"` : ""}`);
const seat = (cx, cy) => r(cx - 19, cy - 19, cx + 19, cy + 19, 6);
/** Lit de 140 ou 160 cm, tête en haut (`up`) ou en bas. */
function bed(left, top, width, length, up) {
  const [head, fold] = up ? [top + 8, top + 60] : [top + length - 48, top + length - 60];
  const half = width / 2;
  return [
    r(left, top, left + width, top + length, 4),
    r(left + 8, head, left + half - 6, head + 40, 6),
    r(left + half + 6, head, left + width - 8, head + 40, 6),
    line(left, fold, left + width, fold),
  ].join("");
}

/** Mobilier et appareils de l'appartement, au trait fin. */
function furniture() {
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

/** Mobilier et appareils de la maison. */
const houseFurniture = () =>
  `<g stroke="${THIN}" stroke-width="2.2" fill="none">${[
    bed(30, 8, 160, 196, true),
    bed(510, 8, 140, 196, true),
    bed(870, 640, 160, 196, false),
    // Salle de bains : baignoire, meuble vasque, douche.
    r(680, 0, 755, 180, 6),
    r(690, 10, 745, 170, 22),
    r(862, 30, 910, 150, 2),
    `<ellipse cx="${x(886)}" cy="${y(90)}" rx="28" ry="42" fill="#fff"/>`,
    // WC suspendu, lave-linge et ballon du cellier.
    r(1120, 246, 1140, 304),
    `<ellipse cx="${x(1096)}" cy="${y(275)}" rx="50" ry="36" fill="#fff"/>`,
    r(922, 6, 982, 66, 2),
    circle(952, 36, 22),
    circle(1026, 34, 28),
    // Cuisine : plan de travail en L, évier, plaque ; table et chaises ; canapé.
    `<path fill="#fff" d="${path([
      [560, 480],
      [760, 480],
      [760, 760],
      [698, 760],
      [698, 542],
      [560, 542],
    ])}"/>`,
    r(600, 490, 646, 532, 5),
    r(704, 610, 754, 668, 3),
    circle(717, 625, 7),
    circle(741, 625, 7),
    circle(717, 653, 7),
    circle(741, 653, 7),
    seat(436, 660),
    seat(504, 660),
    seat(436, 780),
    seat(504, 780),
    r(400, 676, 540, 764, 3),
    r(8, 600, 98, 810, 8),
    line(36, 606, 36, 804),
    r(140, 660, 200, 750, 4),
  ].join("")}</g>`;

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
const HOUSE_LABELS = {
  "Chambre 1": [165, 246],
  "Chambre 2": [430, 246],
  "Salle de bains": [815, 226],
  Cellier: [1010, 110],
  WC: [1000, 262],
  Entrée: [560, 406],
  "Séjour et cuisine": [300, 556],
  "Chambre 3": [950, 540],
};
const SMALL = new Set(["WC", "Rangement", "Cellier"]);

function labels({ rooms }, places, withNotes) {
  return rooms
    .map((room) => {
      const [cx, cy] = places[room.name];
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
    })
    .join("");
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

/** Cotes de la maison et ce que les façades et la coupe diraient : hauteurs et toiture. */
const houseDimensions = () =>
  [
    chain([0, 330, 340, 670, 680, 910, 920, 1140], -48, false),
    chain([-wall, HOUSE.sheet.inside.width + wall], -74, false),
    chain([0, 350, 360, 470, 480, 840], -48, true),
    chain([-wall, HOUSE.sheet.inside.height + wall], -74, true),
    chain([0, 760, 770, 1140], HOUSE.sheet.inside.height + 52, false),
    `<g text-anchor="start">${text(
      112,
      HOUSE.sheet.height - 212,
      25,
      "Hauteur sous plafond 2,50 m · Égout du toit à 2,80 m · Toit à deux pans, pente 35 %, débord 30 cm",
      ` font-weight="600" fill="${INK}"`,
    )}</g>`,
  ].join("");

const dimensions = () =>
  [
    chain([0, 440, 500, 510, 760, 770, 1100], -48, false),
    chain([-wall, inside.width + wall], -74, false),
    chain([0, 530, 540, 860], -48, true),
    chain([-wall, inside.height + wall], -74, true),
    chain([0, 250, 260, 380, 390, 640, 650, 1100], inside.height + 52, false),
  ].join("");

function titleBlock({ sheet: { width, height } }, title, sheet, name) {
  const top = height - 176;
  const cells = [
    [90, 760, title, "Dossier de consultation des entreprises"],
    [850, 560, name, "Cotes en centimètres"],
    [1410, 330, "ÉCHELLE", "1/50"],
    [1740, 330, "INDICE", "B"],
    [2070, 440, "PLANCHE", sheet],
  ];
  return `<g><rect x="90" y="${top}" width="${width - 180}" height="116" fill="#fff" stroke="${INK}" stroke-width="3"/>${cells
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

function sheet({ sheet: { width: W, height: H } }, body, label) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Inter,Helvetica,Arial,sans-serif" text-anchor="middle" role="img" aria-label="${label}"><rect width="${W}" height="${H}" fill="#fff"/>${body}</svg>\n`;
}

const FLAT_TITLE = "RÉNOVATION D'UN APPARTEMENT DE 3 PIÈCES";

mkdirSync(OUT, { recursive: true });
writeFileSync(
  new URL("plan-projet.svg", OUT),
  sheet(
    FLAT,
    [
      walls(FLAT, INK),
      openings(FLAT, INK),
      furniture(),
      labels(FLAT, LABELS, true),
      dimensions(),
      titleBlock(FLAT, FLAT_TITLE, "A 01", "PLAN PROJET"),
    ].join(""),
    "Plan projet d'un appartement de 3 pièces",
  ),
);
writeFileSync(
  new URL("plan-electricite.svg", OUT),
  sheet(
    FLAT,
    [
      walls(FLAT, "#b9bfca"),
      openings(FLAT, "#9aa2b1"),
      labels(FLAT, LABELS, false),
      symbols(),
      legend(),
      titleBlock(FLAT, FLAT_TITLE, "E 01", "PLAN D'ÉLECTRICITÉ"),
    ].join(""),
    "Plan d'électricité d'un appartement de 3 pièces",
  ),
);
writeFileSync(
  new URL("plan-maison.svg", OUT),
  sheet(
    HOUSE,
    [
      walls(HOUSE, INK),
      openings(HOUSE, INK),
      houseFurniture(),
      labels(HOUSE, HOUSE_LABELS, false),
      houseDimensions(),
      titleBlock(HOUSE, "MAISON INDIVIDUELLE DE PLAIN-PIED", "A 02", "PLAN DU REZ-DE-CHAUSSÉE"),
    ].join(""),
    "Plan d'une maison de plain-pied de 12 mètres sur 9",
  ),
);
