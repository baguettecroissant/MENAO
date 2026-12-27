import { describe, expect, it } from "vitest";
import {
  type Building,
  buildingKind,
  buildingMeasures,
  type ControlLine,
  controlFigures,
  controlKind,
  defaultFinishes,
  EMPTY_BUILDING,
  headingsOf,
  planControl,
  type PlanControlInput,
  type PlanCounts,
  type TakeoffRoom,
} from "../src/index";

const counts = (over: Partial<PlanCounts> = {}): PlanCounts => ({
  portes: null,
  fenetres: null,
  wc: null,
  lavabos: null,
  douches: null,
  baignoires: null,
  eviers: null,
  escaliers: null,
  ...over,
});
const room = (name: string, m2: number, over: Partial<TakeoffRoom> = {}): TakeoffRoom => ({
  name,
  level: null,
  areaCm2: m2 * 10_000,
  // Pièce carrée.
  perimeterMm: Math.round(4 * Math.sqrt(m2) * 1000),
  heightMm: 2500,
  wet: false,
  habitable: true,
  source: "plan",
  uncertain: false,
  finishes: defaultFinishes({ name, wet: false, habitable: true }),
  ...over,
});
let next = 0;
const line = (
  designation: string,
  unitLabel: string,
  quantity: number | null,
  price: number | null = null,
): ControlLine => ({
  id: `l${++next}`,
  code: null,
  designation,
  unitLabel,
  quantityMilli: quantity === null ? null : Math.round(quantity * 1000),
  unitPriceHtCents: price === null ? null : price * 100,
});
const control = (over: Partial<PlanControlInput>) =>
  planControl({
    lines: [],
    rooms: [],
    counts: counts(),
    symbols: {},
    floorsKnown: true,
    ...over,
  });
const rowsOf = (over: Partial<PlanControlInput>) =>
  Object.fromEntries(control(over).rows.map((r) => [r.kind, r]));

describe("controlKind", () => {
  it.each([
    [
      "Fourniture et pose de carrelage grès cérame 60x60, y compris joints et ragréage",
      "m²",
      "carrelage",
    ],
    ["Peinture acrylique mate 2 couches sur murs, compris préparation", "m2", "murs"],
    ["Peinture mate sur plafonds BA13", "M2", "plafonds"],
    ["Peinture velours sur murs et plafonds des pièces humides", "m²", "murs_plafonds"],
    ["Faïence 20x20 toute hauteur", "m²", "faience"],
    ["Carrelage mural des sanitaires", "m²", "faience"],
    ["Plinthes assorties", "ml", "plinthes"],
    ["Parquet contrecollé chêne avec sous-couche", "m²", "parquet"],
    ["Sol PVC en lés U3P3", "m²", "sol_souple"],
    ["Bloc-porte isoplane 83x204", "U", "portes"],
    ["Porte-fenêtre 2 vantaux alu", "u", "fenetres"],
    ["WC suspendu, bâti-support et cuvette", "u", "wc"],
    ["Receveur extra-plat 90x120", "u", "douches"],
    ["Prise de courant 2P+T 16A", "u", "prises"],
    ["PC 16A", "u", "prises"],
    ["Prise RJ45 catégorie 6", "u", "rj45"],
    ["Point lumineux DCL en plafond", "u", "points_lumineux"],
    ["Interrupteur va-et-vient", "u", "interrupteurs"],
  ])("« %s » → %s %s", (designation, unit, kind) => {
    expect(controlKind(designation, unit)).toEqual({ kind, apart: false });
  });

  it.each([
    ["Dépose du carrelage existant", "m²"],
    ["Préparation des murs avant peinture", "m²"],
    ["Couche d'impression sur murs", "m²"],
    ["Ragréage avant carrelage", "m²"],
    ["Mitigeur de lavabo", "u"],
    ["Paroi de douche fixe", "u"],
    ["Bloc-porte isoplane 83x204", "ens"],
    ["Peinture des portes", "u"],
    ["Porte de placard coulissante", "u"],
    ["Prise spécialisée 32A plaque de cuisson", "u"],
    ["Interrupteur différentiel 40A 30mA", "u"],
    ["Installation de chantier", "forfait"],
  ])("ne se prononce pas sur « %s » (%s)", (designation, unit) => {
    expect(controlKind(designation, unit)).toBeNull();
  });

  it("met à part ce qui est hors des pièces ou hors du marché de base", () => {
    expect(controlKind("Carrelage 60x60 en terrasse", "m²")).toEqual({
      kind: "carrelage",
      apart: true,
    });
    expect(controlKind("Variante : parquet massif", "m²")).toMatchObject({ apart: true });
  });
});

describe("planControl", () => {
  it("une option complète l'offre de base ou en remplace un ouvrage : jamais un faux écart", () => {
    const rooms = [room("Séjour", 40), room("Cuisine", 10)].map((r) => ({
      ...r,
      finishes: { ...r.finishes, floor: "carrelage" as const },
    }));
    const base = line("Carrelage 60x60", "m²", 50);
    const statuses = (lines: ControlLine[]) => rowsOf({ lines, rooms }).carrelage?.status;
    // Au lieu du carrelage de base : 50 + 50 m² ne font pas un surplus.
    expect(statuses([base, { ...line("Carrelage 90x90", "m²", 50), isOption: true }])).toBe("ok");
    // En plus de l'offre de base : les 10 m² de la cuisine sont bien au DPGF.
    const partial = line("Carrelage 60x60", "m²", 40);
    const kitchen = { ...line("Carrelage 60x60 cuisine", "m²", 10), isOption: true };
    expect(statuses([partial, kitchen])).toBe("ok");
    // Un vrai oubli reste un écart, et l'option ne compte pas comme contrôlée.
    const short = control({
      lines: [
        line("Carrelage 60x60", "m²", 20),
        { ...line("Carrelage 90x90", "m²", 5), isOption: true },
      ],
      rooms,
    });
    expect(short.rows.find((r) => r.kind === "carrelage")).toMatchObject({
      status: "manque",
      dpgfMilli: 20_000,
    });
    expect(short.unchecked).toBe(1);
  });

  const rooms = [room("Séjour", 36), room("Cuisine", 16), room("Chambre", 25)];

  it("trouve la surface oubliée et la chiffre au prix de l'artisan", () => {
    const { carrelage, parquet } = rowsOf({
      rooms,
      lines: [
        line("Carrelage grès cérame y compris plinthes", "m²", 36, 60),
        line("Parquet chêne", "m²", 25, 80),
      ],
    });
    expect(carrelage).toMatchObject({
      status: "manque",
      dpgfMilli: 36_000,
      planMilli: 52_000,
      gapMilli: 16_000,
      valueHtCents: 96_000,
      source: "plan",
    });
    expect(carrelage?.detail).toContain("Séjour 36 + Cuisine 16");
    expect(parquet).toMatchObject({ status: "ok", valueHtCents: null });
  });

  it("additionne les lignes d'un même ouvrage, à 5 % près", () => {
    const { carrelage } = rowsOf({
      rooms,
      lines: [line("Carrelage séjour", "m²", 37), line("Carrelage cuisine", "m²", 17)],
    });
    expect(carrelage).toMatchObject({ status: "ok", dpgfMilli: 54_000 });
    expect(carrelage?.lines).toHaveLength(2);
  });

  it("sans revêtement connu, ne compare pas un seul lot de sol, mais le total de plusieurs", () => {
    const alone = control({ rooms, floorsKnown: false, lines: [line("Carrelage", "m²", 30)] });
    expect(alone.floorsToChoose).toBe(true);
    expect(alone.rows).toEqual([]);
    expect(alone.unchecked).toBe(1);
    const both = control({
      rooms,
      floorsKnown: false,
      lines: [line("Carrelage et plinthes", "m²", 30), line("Parquet et plinthes", "m²", 25)],
    });
    expect(both.floorsToChoose).toBe(false);
    expect(both.rows).toMatchObject([
      { kind: "sols", status: "manque", dpgfMilli: 55_000, planMilli: 77_000 },
    ]);
  });

  it("compare « murs et plafonds » au total, et signale les plafonds sans ligne", () => {
    const together = rowsOf({ rooms, lines: [line("Peinture murs et plafonds", "m²", 100)] });
    expect(Object.keys(together)).toEqual(["murs_plafonds"]);
    const walls = rowsOf({ rooms, lines: [line("Peinture sur murs", "m²", 135)] });
    expect(walls.murs?.status).toBe("ok");
    expect(walls.plafonds).toMatchObject({ status: "absent", dpgfMilli: null, planMilli: 77_000 });
  });

  it("compte les portes à l'unité, et les sanitaires absents du DPGF", () => {
    const rows = rowsOf({
      counts: counts({ portes: 8, wc: 2, lavabos: 3, douches: 0 }),
      lines: [line("Bloc-porte 83x204", "u", 7), line("Cuvette WC", "u", 2)],
    });
    expect(rows.portes).toMatchObject({ status: "manque", gapMilli: 1000 });
    expect(rows.wc?.status).toBe("ok");
    expect(rows.lavabos).toMatchObject({ status: "absent", planMilli: 3000 });
    expect(rows.douches).toBeUndefined();
    expect(rows.baignoires).toBeUndefined();
  });

  it("ne contrôle l'électricité que si les symboles ont été comptés", () => {
    const lines = [line("Prise de courant 16A", "u", 12), line("Point lumineux", "u", 6)];
    expect(control({ rooms, lines })).toMatchObject({ rows: [], unchecked: 2 });
    const one = (total: number) => ({ total, doubt: false, rooms: { Séjour: total } });
    const rows = rowsOf({
      rooms,
      lines,
      symbols: { prise: one(19), point_lumineux: one(4), spot: one(2), interrupteur: one(5) },
    });
    expect(rows.prises).toMatchObject({ status: "manque", gapMilli: 7000 });
    // Le DPGF ne distingue pas les spots : 4 points et 2 spots font bien 6.
    expect(rows.points_lumineux).toMatchObject({ status: "ok", planMilli: 6000 });
    expect(rows.interrupteurs?.status).toBe("absent");
  });

  it("une pièce sans mesure prouve un oubli, jamais un surplus", () => {
    const holed = [...rooms, room("Entrée", 0, { areaCm2: null })];
    const rows = (quantity: number) =>
      control({ rooms: holed, lines: [line("Carrelage et plinthes", "m²", quantity)] });
    expect(rows(40).rows).toMatchObject([{ status: "manque", source: "partiel" }]);
    expect(rows(70)).toMatchObject({ rows: [], unchecked: 1 });
  });

  it("montre les lignes mises à part sans les compter", () => {
    const { carrelage } = rowsOf({
      rooms,
      lines: [
        line("Carrelage intérieur et plinthes", "m²", 40),
        line("Carrelage terrasse", "m²", 12),
      ],
    });
    expect(carrelage).toMatchObject({ dpgfMilli: 40_000, status: "manque" });
    expect(carrelage?.apart.map((l) => l.designation)).toEqual(["Carrelage terrasse"]);
  });

  it("remplit une case laissée vide par l'architecte, seulement si l'ouvrage n'a qu'une ligne", () => {
    const { carrelage, parquet } = rowsOf({
      rooms,
      lines: [
        line("Carrelage et plinthes", "m²", null, 50),
        line("Parquet chambre 1", "m²", null),
        line("Parquet chambre 2", "m²", 12),
      ],
    });
    expect(carrelage).toMatchObject({
      status: "vide",
      dpgfMilli: null,
      planMilli: 52_000,
      gapMilli: 0,
      valueHtCents: null,
      takes: [{ id: carrelage?.lines[0]?.id, quantityMilli: 52_000 }],
    });
    expect(parquet).toMatchObject({ status: "vide", planMilli: 25_000, takes: [] });
  });

  it("propose la quantité des plans quand une seule ligne porte l'ouvrage", () => {
    const one = rowsOf({ rooms, lines: [line("Carrelage et plinthes", "m²", 36)] }).carrelage;
    expect(one?.takes).toEqual([{ id: one?.lines[0]?.id, quantityMilli: 52_000 }]);
    const fine = rowsOf({ rooms, lines: [line("Carrelage et plinthes", "m²", 52)] }).carrelage;
    expect(fine?.takes).toEqual([]);
  });

  it("résume les écarts", () => {
    const result = control({
      rooms,
      counts: counts({ portes: 4 }),
      lines: [
        line("Carrelage et plinthes", "m²", 36, 50),
        line("Parquet et plinthes", "m²", 25, 80),
        line("Bloc-porte", "u", 6, 300),
        line("Nettoyage de fin de chantier", "ens", 1),
      ],
    });
    expect(controlFigures(result)).toEqual({
      checked: 3,
      ok: 1,
      missing: 1,
      over: 1,
      empty: 0,
      missingHtCents: 80_000,
    });
    expect(result.unchecked).toBe(1);
  });
});

describe("plinthes comparées aux sols qu'elles accompagnent", () => {
  const floored = (name: string, m2: number, floor: "carrelage" | "parquet") =>
    room(name, m2, {
      finishes: { floor, walls: "peinture", ceiling: "peinture", tileHeightMm: null },
    });
  const rooms = [
    floored("Séjour", 36, "carrelage"),
    floored("Cuisine", 16, "carrelage"),
    floored("Chambre", 25, "parquet"),
  ];
  const skirting = (lines: ControlLine[], floorsKnown = true) =>
    planControl({ lines, rooms, counts: counts(), symbols: {}, floorsKnown }).rows.find(
      (r) => r.kind === "plinthes",
    );
  const all = skirting([line("Plinthes", "ml", 1)])?.planMilli ?? 0;
  const tiled = skirting([line("Plinthes carrelage", "ml", 1)])?.planMilli ?? 0;
  const wood = skirting([line("Plinthes médium à peindre", "ml", 1)])?.planMilli ?? 0;

  it("par matière, puis toutes les pièces quand rien ne le dit", () => {
    expect(tiled).toBeGreaterThan(wood);
    expect(wood).toBeGreaterThan(0);
    expect(tiled + wood).toBe(all);
  });

  it("« assorties » : le lot dit lesquelles", () => {
    const inLot = {
      ...line("Plinthes assorties", "ml", tiled / 1000),
      lot: "LOT 03 CARRELAGE FAÏENCE",
    };
    expect(skirting([inLot])).toMatchObject({ status: "ok", planMilli: tiled });
    // Un lot qui réunit les deux sols ne le dit pas.
    const both = { ...line("Plinthes", "ml", 1), lot: "Lot 5 Carrelage, parquet" };
    expect(skirting([both])?.planMilli).toBe(all);
  });

  it("deux lignes, deux matières : le total", () => {
    const lines = [line("Plinthes grès cérame", "ml", 1), line("Plinthes bois", "ml", 1)];
    expect(skirting(lines)?.planMilli).toBe(all);
  });

  it("sols pas encore choisis : des plinthes d'une seule matière ne se comparent pas", () => {
    expect(skirting([line("Plinthes carrelage", "ml", 1)], false)).toBeUndefined();
    expect(skirting([line("Plinthes", "ml", 1)], false)?.planMilli).toBe(all);
  });

  it("oubliées dans un lot carrelage : seulement celles du carrelage", () => {
    const found = skirting([line("Carrelage grès cérame", "m²", 52)]);
    expect(found).toMatchObject({ status: "absent", planMilli: tiled });
  });
});

describe("endroit d'une ligne : niveaux et pièces", () => {
  const at = (name: string, level: string, m2: number, over: Partial<TakeoffRoom> = {}) =>
    room(name, m2, { level, ...over });
  const house = [
    at("Séjour", "RDC", 36),
    at("Cuisine", "RDC", 16),
    at("Chambre 1", "R+1", 16),
    at("Chambre 2", "R+1", 9),
  ];
  const kinds = (lines: ControlLine[], over: Partial<PlanControlInput> = {}) => {
    const done = control({ rooms: house, lines, ...over });
    return Object.fromEntries(done.rows.map((r) => [r.kind, r]));
  };
  const under = (heading: string, l: ControlLine): ControlLine => ({ ...l, heading });

  it("un niveau : comparé à ce niveau seul", () => {
    expect(kinds([line("Peinture des plafonds, RDC", "m²", 52)]).plafonds).toMatchObject({
      status: "ok",
      planMilli: 52_000,
      outside: ["Chambre 1", "Chambre 2"],
    });
    expect(kinds([line("Peinture plafonds rez-de-chaussée", "m²", 52)]).plafonds?.status).toBe(
      "ok",
    );
    expect(kinds([line("Peinture plafonds R+1", "m²", 25)]).plafonds?.status).toBe("ok");
    expect(kinds([line("Peinture plafonds 1er étage", "m²", 25)]).plafonds?.status).toBe("ok");
    expect(kinds([line("Peinture plafonds étage", "m²", 25)]).plafonds?.status).toBe("ok");
  });

  it("deux niveaux, deux lignes : chacune prend sa mesure", () => {
    const lines = [
      line("Peinture plafonds RDC", "m²", 40),
      line("Peinture plafonds étage", "m²", 25),
    ];
    expect(kinds(lines).plafonds).toMatchObject({
      status: "manque",
      dpgfMilli: 65_000,
      planMilli: 77_000,
      takes: [{ id: lines[0]?.id, quantityMilli: 52_000 }],
    });
  });

  it("cases vides pièce par pièce : toutes remplies", () => {
    const lines = [
      line("Parquet stratifié chambre 1", "m²", null),
      line("Parquet stratifié chambre 2", "m²", null),
    ];
    expect(kinds(lines).parquet).toMatchObject({
      status: "vide",
      takes: [
        { id: lines[0]?.id, quantityMilli: 16_000 },
        { id: lines[1]?.id, quantityMilli: 9_000 },
      ],
    });
  });

  it("pièces citées : celles qui manquent sont nommées, sans fausse alerte", () => {
    expect(
      kinds([line("Peinture des plafonds séjour et cuisine", "m²", 52)]).plafonds,
    ).toMatchObject({ status: "ok", outside: ["Chambre 1", "Chambre 2"] });
    // « y compris » et « hors » ne disent pas l'endroit.
    expect(kinds([line("Peinture des plafonds, hors cuisine", "m²", 77)]).plafonds).toMatchObject({
      status: "ok",
      outside: [],
    });
  });

  it("un titre au-dessus donne l'endroit", () => {
    const found = kinds([under("ÉTAGE", line("Peinture des plafonds", "m²", 25))]).plafonds;
    expect(found).toMatchObject({ status: "ok", planMilli: 25_000 });
  });

  it("un niveau que les plans ne montrent pas : ni comparé, ni annoncé oublié", () => {
    const found = kinds([
      line("Peinture des murs RDC", "m²", 90),
      line("Peinture des plafonds sous-sol", "m²", 40),
    ]);
    expect(found.murs).toBeDefined();
    expect(found.plafonds).toBeUndefined();
  });

  it("un oubli se cherche au même endroit que ses voisins", () => {
    expect(kinds([line("Peinture des murs étage", "m²", 65)]).plafonds).toMatchObject({
      status: "absent",
      planMilli: 25_000,
    });
  });

  it("appareils demandés pour un seul niveau : comptés sur tous les plans, pas comparés", () => {
    const over = { counts: counts({ wc: 2, lavabos: 3 }) };
    expect(kinds([line("WC suspendu, étage", "u", 1)], over).wc).toBeUndefined();
    expect(kinds([line("WC suspendu", "u", 2)], over).wc?.status).toBe("ok");
    expect(
      kinds([line("WC suspendu RDC", "u", 1), line("WC suspendu étage", "u", 1)], over).wc?.status,
    ).toBe("ok");
  });

  it("murs d'un seul niveau : les fenêtres de toute la maison ne se déduisent pas", () => {
    const over = { counts: counts({ fenetres: 6 }) };
    // (24 + 16) × 2,5 − 2 portes = 96,61 m² sans les fenêtres du rez-de-chaussée.
    const ground = (quantity: number) =>
      kinds([line("Peinture des murs RDC", "m²", quantity)], over).murs;
    expect(ground(96)).toMatchObject({ status: "ok", planMilli: 96_610 });
    // Quatre fenêtres déduites par l'architecte : pas une erreur.
    expect(ground(90.6)?.status).toBe("ok");
    expect(ground(60)?.status).toBe("manque");
  });

  it("plans sans niveau : une ligne « RDC » se compare à tout", () => {
    const flat = house.map((r) => ({ ...r, level: null }));
    const found = kinds([line("Peinture des plafonds RDC", "m²", 77)], { rooms: flat }).plafonds;
    expect(found?.status).toBe("ok");
  });

  it("titres d'un DPGF : le plus profond garde celui d'avant, le même rang le remplace", () => {
    const row = (
      kind: "titre" | "poste",
      code: string | null,
      designation: string,
      lot = "L1",
    ) => ({
      kind,
      code,
      designation,
      lot,
    });
    expect(
      headingsOf([
        row("titre", "3", "Étage"),
        row("titre", "3.1", "Plafonds"),
        row("poste", "3.1.1", "Peinture"),
        row("titre", "4", "Divers"),
        row("poste", "4.1", "Nettoyage"),
        row("titre", null, "Rez-de-chaussée"),
        row("poste", null, "Peinture"),
        row("titre", null, "Extérieurs"),
        row("poste", null, "Peinture"),
        row("poste", null, "Prises", "L2"),
      ]),
    ).toEqual([
      null,
      null,
      "Étage / Plafonds",
      null,
      "Divers",
      null,
      "Rez-de-chaussée",
      null,
      "Extérieurs",
      null,
    ]);
  });
});

// Maison de 12 × 8 m hors tout, un étage, toit à deux pans : F-435.
const house = (over: Partial<Building> = {}): Building => ({
  ...EMPTY_BUILDING,
  areaCm2: 960_000,
  perimeterMm: 40_000,
  sidesMm: [12_000, 8_000],
  levels: 2,
  facadeMm: 5_500,
  roomMm: 2_500,
  openingsCm2: 240_000,
  partitionsMm: 38_000,
  roof: "pente",
  slopeValue: 30,
  pans: 2,
  overhangMm: 0,
  trenchWidthMm: 500,
  trenchDepthMm: 800,
  ...over,
});

describe("buildingKind", () => {
  it.each([
    ["Décapage de la terre végétale sur 20 cm", "m²", "terre_vegetale"],
    ["Fouilles en rigole pour fondations", "m3", "fouilles"],
    ["Semelles filantes en béton armé", "ml", "fondations"],
    ["Dallage béton armé ép. 13 cm sur hérisson", "m²", "dallage"],
    ["Plancher poutrelles hourdis 16+4", "m²", "planchers"],
    ["Murs en agglos creux de 20 cm", "m²", "murs_exterieurs"],
    ["Maçonnerie de briques à joints minces, compris linteaux", "m2", "murs_exterieurs"],
    ["Doublage collé 13+120 sur murs périphériques", "m²", "doublages"],
    ["Cloisons de distribution 72/48", "m²", "cloisons"],
    ["Cloisons en carreaux de plâtre de 7 cm", "m²", "cloisons"],
    ["Enduit monocouche gratté des façades", "m²", "facades"],
    ["Peinture des façades, deux couches", "m²", "facades"],
    ["Échafaudage de pied, montage et démontage", "m²", "echafaudage"],
    ["Charpente en fermettes industrielles", "m²", "charpente"],
    ["Couverture en tuiles romanes, compris liteaux", "m²", "couverture"],
    ["Gouttières demi-rondes en zinc", "ml", "gouttieres"],
    ["Étanchéité bicouche élastomère", "m²", "etancheite"],
    ["Relevés d'étanchéité", "ml", "releves"],
    ["Fourniture et pose de doublage collé PSE 100+13", "m²", "doublages"],
    ["Réalisation d'un dallage sur film polyane et isolant", "m²", "dallage"],
    ["Couverture en tuiles canal posées sur liteaux", "m²", "couverture"],
  ])("%s", (designation, unit, kind) => {
    expect(buildingKind(designation, unit)).toEqual({ kind, apart: false });
  });

  it.each([
    ["Démolition de cloisons", "m²"],
    ["Dépose de la couverture existante", "m²"],
    ["Peinture des murs", "m²"],
    ["Peinture sur cloisons neuves", "m²"],
    ["Parois de douche", "m²"],
    ["Isolant sous dallage", "m²"],
    ["Film polyane sous dallage", "m²"],
    ["Treillis soudé du dallage", "m²"],
    ["Carrelage sur dalle béton", "m²"],
    ["Écran sous toiture", "m²"],
    ["Rives en tuiles", "ml"],
    ["Étanchéité sous carrelage des douches", "m²"],
    ["Murs de refend intérieurs", "m²"],
    ["Mur de soutènement", "m²"],
    ["Étanchéité des murs enterrés", "m²"],
    ["Plancher chauffant basse température", "m²"],
    ["Descentes d'eaux pluviales", "ml"],
    ["Charpente", "ens"],
    ["Remblais des fouilles", "m3"],
    ["Isolation des combles", "m²"],
    ["Impression et deux couches acrylique velours sur murs", "m²"],
    ["Lessivage des murs", "m²"],
    ["Rejointoiement de murs en pierre à la chaux", "m²"],
    ["Ragréage sur dalle béton", "m²"],
    ["Remplacement de tuiles cassées", "m²"],
    ["Cloison à démolir", "m²"],
    ["Doublages et cloisons", "m²"],
    ["Fourniture de terre végétale", "m²"],
    ["Dallage pierre naturelle sur lit de sable", "m²"],
    ["Murs de douche en grès cérame", "m²"],
    ["Plancher de combles en dalles de 22 mm", "m²"],
    ["Fouille en trou pour une cuve", "m3"],
  ])("ne reconnaît pas « %s »", (designation, unit) => {
    expect(buildingKind(designation, unit)).toBeNull();
  });

  it("met à part les variantes et les ouvrages extérieurs", () => {
    expect(buildingKind("Variante : murs en briques", "m²")).toEqual({
      kind: "murs_exterieurs",
      apart: true,
    });
    expect(buildingKind("Couverture en tuiles de l'abri de jardin", "m²")?.apart).toBe(true);
  });
});

describe("contrôle du gros œuvre (F-435)", () => {
  const building = buildingMeasures(house());

  it("compare murs, dalle et toiture au bâtiment mesuré", () => {
    const rows = rowsOf({
      building,
      lines: [
        line("Dallage béton armé", "m²", 88),
        line("Murs en agglos de 20", "m²", 150, 65),
        line("Couverture en tuiles", "m²", 100, 60),
        line("Gouttières en zinc", "ml", 24),
      ],
    });
    // Emprise 96 m², 84,36 m² entre les murs : les deux façons de mesurer sont justes.
    expect(rows.dallage?.status).toBe("ok");
    // 40,00 × 5,50 − 24 + 9,60 m² de pignons.
    expect(rows.murs_exterieurs).toMatchObject({
      status: "manque",
      unit: "m2",
      planMilli: 205_600,
      gapMilli: 55_600,
      valueHtCents: 361_400,
    });
    expect(rows.murs_exterieurs?.takes).toHaveLength(1);
    expect(rows.couverture?.status).toBe("ok");
    expect(rows.gouttieres?.status).toBe("ok");
  });

  it("admet des murs comptés sans déduire les ouvertures", () => {
    const rows = rowsOf({ building, lines: [line("Murs en agglos", "m²", 229.6)] });
    expect(rows.murs_exterieurs?.status).toBe("ok");
    const over = rowsOf({ building, lines: [line("Murs en agglos", "m²", 300)] });
    expect(over.murs_exterieurs?.status).toBe("trop");
  });

  it("ne parle pas de surplus quand la mesure n'est qu'un minimum", () => {
    // Fondations : les refends s'ajoutent au tour du bâtiment.
    const lines = [line("Semelles filantes", "ml", 62)];
    expect(rowsOf({ building, lines }).fondations).toBeUndefined();
    const short = rowsOf({ building, lines: [line("Semelles filantes", "ml", 25)] });
    expect(short.fondations?.status).toBe("manque");
    // Sans débord connu, une couverture plus grande n'est pas un écart.
    const open = buildingMeasures(house({ overhangMm: null }));
    const roof = rowsOf({ building: open, lines: [line("Couverture en tuiles", "m²", 118)] });
    expect(roof.couverture).toBeUndefined();
  });

  it("remplit les cases vides de l'architecte", () => {
    const empty = line("Cloisons de distribution", "m²", null);
    const row = rowsOf({ building, lines: [empty] }).cloisons;
    expect(row).toMatchObject({ status: "vide", planMilli: 95_000 });
    expect(row?.takes).toEqual([{ id: empty.id, quantityMilli: 95_000 }]);
  });

  it("se tait si plusieurs lignes couvrent peut-être la même surface", () => {
    const lines = [
      line("Enduit d'imperméabilisation des façades", "m²", 206),
      line("Peinture des façades", "m²", 206),
    ];
    expect(rowsOf({ building, lines }).facades).toBeUndefined();
  });

  it("signale les gouttières et les relevés oubliés", () => {
    const roof = rowsOf({ building, lines: [line("Couverture en tuiles", "m²", 100)] });
    expect(roof.gouttieres).toMatchObject({ status: "absent", planMilli: 24_000 });
    const said = rowsOf({
      building,
      lines: [line("Couverture en tuiles", "m²", 100), line("Zinguerie, l'ensemble", "ens", 1)],
    });
    expect(said.gouttieres).toBeUndefined();
    const flat = buildingMeasures(house({ roof: "terrasse" }));
    const terrace = rowsOf({ building: flat, lines: [line("Étanchéité bicouche", "m²", 86)] });
    expect(terrace.releves?.status).toBe("absent");
    expect(terrace.couverture).toBeUndefined();
  });

  it("ne juge pas une seule façade", () => {
    const lines = [line("Enduit monocouche, façade sud", "m²", 60)];
    expect(rowsOf({ building, lines }).facades).toBeUndefined();
  });

  it("suit les niveaux du DPGF", () => {
    const rooms = [room("Séjour", 40, { level: "RDC" }), room("Chambre", 40, { level: "R+1" })];
    const at = (heading: string, quantity: number) => ({
      ...line("Murs en agglos", "m²", quantity),
      heading,
    });
    // Un seul niveau : rien à en dire. Les deux : le total se compare.
    expect(rowsOf({ building, rooms, lines: [at("RDC", 100)] }).murs_exterieurs).toBeUndefined();
    const both = rowsOf({ building, rooms, lines: [at("RDC", 100), at("Étage", 105)] });
    expect(both.murs_exterieurs?.status).toBe("ok");
    // La dalle n'a qu'un niveau, son titre ne la restreint pas.
    const slab = { ...line("Dallage béton", "m²", 50), heading: "RDC" };
    expect(rowsOf({ building, rooms, lines: [slab] }).dallage?.status).toBe("manque");
  });

  it("sans bâtiment mesuré, rien ne change", () => {
    const { rows, unchecked } = control({ lines: [line("Murs en agglos", "m²", 150)] });
    expect(rows).toEqual([]);
    expect(unchecked).toBe(1);
  });

  it("propose de tracer le bâtiment quand le DPGF en parle", () => {
    const lines = [line("Murs en agglos", "m²", 150)];
    expect(control({ lines, building: null }).buildingToDraw).toBe(true);
    expect(control({ lines }).buildingToDraw).toBe(false);
    expect(control({ lines, building }).buildingToDraw).toBe(false);
    const paint = [line("Peinture des murs", "m²", 150)];
    expect(control({ lines: paint, building: null }).buildingToDraw).toBe(false);
  });
});
