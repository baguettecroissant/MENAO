import { Drawing, flat } from "./drawing";

/** Maison : murs en traits séparés, séjour en L, cuisine ouverte sans porte, placard, WC sans surface. */
export function house(layerless = false): Drawing {
  const d = new Drawing();
  const M = layerless ? "0" : "A-MURS",
    C = layerless ? "0" : "A-CLOISON",
    F = layerless ? "0" : "A-FENETRES",
    P = layerless ? "0" : "A-PORTES",
    MB = layerless ? "0" : "MOBILIER";
  const L = (p: [number, number][], l: string) =>
    p.slice(1).forEach((q, i) => d.line(p[i]?.[0] ?? 0, p[i]?.[1] ?? 0, q[0], q[1], l));
  // Extérieur 12 000 × 9 000, murs 200, tracés en traits simples.
  L(
    [
      [-200, -200],
      [12200, -200],
      [12200, 9200],
      [-200, 9200],
      [-200, -200],
    ],
    M,
  );
  // Nu intérieur coupé par deux fenêtres (bas x 1500-3000, droite y 6000-7200), avec tableaux.
  L(
    [
      [1500, 0],
      [0, 0],
      [0, 9000],
      [12000, 9000],
      [12000, 7200],
    ],
    M,
  );
  L(
    [
      [12000, 6000],
      [12000, 0],
      [3000, 0],
    ],
    M,
  );
  L(
    [
      [1500, 0],
      [1500, -200],
    ],
    M,
  );
  L(
    [
      [3000, 0],
      [3000, -200],
    ],
    M,
  );
  L(
    [
      [12000, 7200],
      [12200, 7200],
    ],
    M,
  );
  L(
    [
      [12000, 6000],
      [12200, 6000],
    ],
    M,
  );
  L(
    [
      [1500, -100],
      [3000, -100],
    ],
    F,
  );
  L(
    [
      [1500, -140],
      [3000, -140],
    ],
    F,
  );
  L(
    [
      [12100, 6000],
      [12100, 7200],
    ],
    F,
  );
  // Cuisine en bas à droite : cloison x 7000-7100, passage libre de 1 200 (y 2000-3200), puis cloison horizontale y 4000-4100.
  L(
    [
      [7000, 0],
      [7000, 2000],
      [7100, 2000],
      [7100, 0],
    ],
    C,
  );
  L(
    [
      [7000, 4100],
      [7000, 3200],
      [7100, 3200],
      [7100, 4000],
      [12000, 4000],
    ],
    C,
  );
  L(
    [
      [7000, 4100],
      [8000, 4100],
    ],
    C,
  );
  L(
    [
      [8800, 4100],
      [12000, 4100],
    ],
    C,
  );
  L(
    [
      [8000, 4100],
      [8000, 4000],
    ],
    C,
  );
  L(
    [
      [8800, 4100],
      [8800, 4000],
    ],
    C,
  );
  // Dégagement et WC : cloison x 5000-5100 de 6000 à 9000, porte ; WC 1000 × 1500 dans l'angle.
  L(
    [
      [5000, 9000],
      [5000, 6900],
      [5100, 6900],
      [5100, 9000],
    ],
    C,
  );
  L(
    [
      [5000, 6100],
      [5000, 6000],
      [0, 6000],
    ],
    C,
  );
  L(
    [
      [0, 5900],
      [5100, 5900],
      [5100, 6100],
      [5000, 6100],
    ],
    C,
  );
  L(
    [
      [5100, 7400],
      [5300, 7400],
      [5300, 7300],
      [5100, 7300],
    ],
    C,
  );
  L(
    [
      [6100, 9000],
      [6100, 7400],
      [6000, 7400],
      [6000, 7300],
      [6200, 7300],
      [6200, 9000],
    ],
    C,
  );
  d.door(5000, 6100, Math.PI / 2, 800, 1, P);
  d.door(5300, 7400, 0, 700, 1, P);
  d.door(8000, 4100, 0, 800, 1, P);
  d.line1(2500, 3000, "SEJOUR", 200);
  d.line1(2500, 2600, "S = 69.82 m2", 150);
  d.line1(9000, 2000, "CUISINE");
  d.line1(9000, 1700, "19,60 m²", 150);
  d.line1(2000, 7500, "CHAMBRE 1");
  d.line1(2000, 7200, "15.00 m²", 150);
  d.line1(5400, 8300, "WC", 150);
  // Mobilier : table et canapé.
  d.poly(
    [
      [8000, 500],
      [9500, 500],
      [9500, 1300],
      [8000, 1300],
    ],
    MB,
  );
  d.poly(
    [
      [200, 200],
      [1200, 200],
      [1200, 2200],
      [200, 2200],
    ],
    MB,
  );
  return d;
}

/** Étage de bureaux : murs hachurés en noir, étiquettes en blocs, portes éclatées, poteaux, homonymes. */
export function offices(): Drawing {
  const d = new Drawing();
  d.wall(-300, -300, 24300, 12300);
  d.wall(0, 0, 24000, 12000);
  // Couloir y 5000-7000, cloisons 100 mm ; quatre bureaux en haut, deux WC et une salle en bas.
  const cloison = (x1: number, y1: number, x2: number, y2: number) =>
    d.wall(x1, y1, x2, y2, "CLOISONS");
  let x = 0;
  for (const door of [1000, 7000, 13000, 19000]) {
    cloison(x, 7000, door, 7100);
    d.looseDoor(door, 7100, 900, "PORTES");
    x = door + 900;
  }
  cloison(x, 7000, 24000, 7100);
  for (const c of [6000, 12000, 18000]) cloison(c, 7100, c + 100, 12000);
  // Bas : cloison y 4900-5000 avec portes 1500 (WC H), 4500 (WC F), 9000 (réunion).
  x = 0;
  for (const door of [1500, 4500, 9000]) {
    cloison(x, 4900, door, 5000);
    d.looseDoor(door, 5000, 900, "PORTES");
    x = door + 900;
  }
  cloison(x, 4900, 24000, 5000);
  cloison(3000, 0, 3100, 4900);
  cloison(6000, 0, 6100, 4900);
  // Poteaux isolés de 400 dans la salle de réunion.
  d.wall(12000, 2000, 12400, 2400, "POTEAUX");
  d.wall(18000, 2000, 18400, 2400, "POTEAUX");
  ["BUREAU 1", "BUREAU 2", "BUREAU 3", "BUREAU 4"].forEach((n, i) =>
    d.tag(i * 6000 + 3000, 10000, { NOM: n, SURF: i ? "" : "29,40 m²", SOL: "PVC" }),
  );
  d.tag(1500, 2500, { NOM: "WC", SURF: "14.70 m²" });
  d.tag(4500, 2500, { NOM: "WC", SURF: "" });
  d.tag(15000, 3500, { NOM: "SALLE DE REUNION", SURF: "" });
  d.tag(14000, 6000, { NOM: "CIRCULATION", SURF: "48.00 m2" });
  d.line1(12000, -2500, "PLAN DU 1ER ETAGE", 400);
  return d;
}

/** Deux niveaux côte à côte dans l'espace objet, et une présentation qui montre le premier au 1/50. */
export function levels(): Drawing {
  const d = flat();
  for (const [i, e] of [[1, "PLAN R+1"]] as const) {
    const x = i * 15000;
    d.wall(x - 200, -200, x + 8200, 5200);
    d.wall(x, 0, x + 8000, 5000);
    d.wall(x + 3000, 0, x + 3100, 2000, "CLOISONS");
    d.wall(x + 3000, 2900, x + 3100, 5000, "CLOISONS");
    d.text(x + 900, 2500, "CHAMBRE 3");
    d.text(x + 5000, 2500, "SALLE DE\\PBAINS\\P24,50 m²");
    d.text(x + 2000, -1200, e, 350);
  }
  d.text(3500, -1200, "PLAN RDC", 350);
  return d;
}
