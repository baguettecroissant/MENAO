import { describe, expect, it } from "vitest";
import {
  chatActionsDelta,
  EXAMPLE_PLAN_DOORS,
  EXAMPLE_PLAN_ROOMS,
  EXAMPLE_PLAN_SHEET,
  EXAMPLE_PLAN_WINDOWS,
  examplePlanChat,
  examplePlanLines,
  examplePlanRooms,
  examplePlanSymbols,
  examplePlanTraces,
  examplePlanWorks,
  exampleTenders,
  EXAMPLE_PLAN_COUNTS,
  examplePlanChoices,
  withExampleActions,
  withExampleFinishes,
  EXAMPLE_PLAN_TENDER_ID,
  measureContour,
  markPoints,
  planNameKey,
  tenderOptions,
} from "../src/index";

const lines = examplePlanLines();
const post = (start: string) => lines.find((l) => l.designation.startsWith(start));

describe("dossier de plans d'exemple (F-420)", () => {
  it("chaque surface est celle du contour dessiné, à l'échelle du plan", () => {
    const [trace] = examplePlanTraces();
    expect(trace?.origin).toBe("dwg");
    for (const room of examplePlanRooms()) {
      const drawn = trace?.rooms.find((r) => planNameKey(r.name) === planNameKey(room.name));
      const measured = measureContour(markPoints(drawn?.contour ?? ""), {
        mmPerPx: (trace?.umPerPx ?? 0) / 1000,
      });
      expect(measured, room.name).toMatchObject({
        areaCm2: room.area_cm2,
        perimeterMm: room.perimeter_mm,
      });
    }
  });

  it("tout tient dans la planche, portes et fenêtres comprises", () => {
    const { inside, origin, pxPerCm, width, height, wall } = EXAMPLE_PLAN_SHEET;
    expect(origin.x + (inside.width + wall) * pxPerCm).toBeLessThan(width);
    expect(origin.y + (inside.height + wall) * pxPerCm).toBeLessThan(height);
    const inner = EXAMPLE_PLAN_DOORS.filter((d) => !d.entrance);
    expect(inner).toHaveLength(EXAMPLE_PLAN_COUNTS.portes);
    expect(EXAMPLE_PLAN_WINDOWS).toHaveLength(EXAMPLE_PLAN_COUNTS.fenetres);
    for (const [x, y] of EXAMPLE_PLAN_ROOMS.flatMap((r) => r.points)) {
      expect(x >= 0 && x <= inside.width && y >= 0 && y <= inside.height).toBe(true);
    }
  });

  it("chaque symbole est dans une pièce", () => {
    const symbols = examplePlanSymbols();
    expect(symbols.filter((s) => s.room === null)).toEqual([]);
    expect(symbols).toHaveLength(54);
  });

  it("le DPGF vient du relevé : quantités calculées, un poste à chiffrer, une option", () => {
    expect(post("Carrelage de sol")).toMatchObject({ quantity_milli: 29_720, unit_label: "m²" });
    expect(post("Parquet")).toMatchObject({ quantity_milli: 60_820 });
    expect(post("Prises de courant")).toMatchObject({ quantity_milli: 19_000 });
    const posts = lines.filter((l) => l.kind === "poste");
    expect(posts.every((l) => l.quantity_milli !== null)).toBe(true);
    expect(posts.filter((l) => l.unit_price_ht_cents === null).map((l) => l.designation)).toEqual([
      "Alimentations et évacuations",
    ]);
    const options = tenderOptions(lines.map((l) => ({ ...l, isOption: l.option })) as never);
    expect(options.filter(Boolean)).toHaveLength(1);
    // Numéros à la suite dans chaque lot, malgré les postes retirés.
    expect(lines.filter((l) => l.code?.startsWith("3.")).map((l) => l.code)).toEqual([
      "3.1",
      "3.2",
      "3.3",
      "3.4",
      "3.5",
      "3.6",
      "3.7",
    ]);
  });

  it("un revêtement changé se retrouve dans l'adresse, le relevé et le DPGF", () => {
    const [entrance] = examplePlanRooms().filter((r) => r.name === "Entrée");
    const back = {
      id: entrance?.id ?? "",
      floor: "carrelage",
      walls: "peinture",
      ceiling: "peinture",
      tileHeightMm: null,
    } as const;
    const text = withExampleFinishes("", [{ ...back, floor: "parquet" }]);
    expect(text).toBe("4100");
    const choices = examplePlanChoices(text);
    expect(examplePlanRooms(choices)[4]).toMatchObject({ name: "Entrée", floor: "parquet" });
    const changed = examplePlanLines(choices);
    const tiles = changed.find((l) => l.designation === "Carrelage de sol");
    expect(tiles?.quantity_milli).toBe(21_720);
    // Remis comme sur le plan : l'adresse redevient vide.
    expect(withExampleFinishes(text, [back])).toBe("");
  });

  it("une adresse abîmée ne casse rien", () => {
    for (const text of ["", "zzz", "9999", "4900", "p1", "41000", "0010h", null, undefined]) {
      expect(examplePlanLines(examplePlanChoices(text))).toEqual(lines);
    }
    expect(examplePlanChoices("7010h9999").finishes[7]?.tileHeightMm).toBe(2500);
  });

  it("chaque revêtement possible donne un DPGF chiffré", () => {
    const seen = new Set<string>();
    for (let floor = 0; floor < 6; floor++) {
      for (let ceiling = 0; ceiling < 3; ceiling++) {
        const all = Array.from({ length: 9 }, (_, i) => `${i}${floor}0${ceiling}`).join(".");
        for (const l of examplePlanLines(examplePlanChoices(all))) {
          if (l.kind === "poste" && l.unit_price_ht_cents === null) seen.add(l.designation);
        }
      }
    }
    expect([...seen].sort()).toEqual([
      "Alimentations et évacuations",
      "Nettoyage et remise en état du sol existant",
    ]);
  });

  it("identifiants uniques, distincts de ceux des autres exemples", () => {
    const { tenders, lines: others } = exampleTenders();
    const ids = [
      EXAMPLE_PLAN_TENDER_ID,
      ...tenders.map((t) => t.id),
      ...others.map((l) => l.id),
      ...lines.map((l) => l.id),
      ...examplePlanRooms().map((r) => r.id),
      ...examplePlanWorks().map((w) => w.id),
    ];
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids)
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
  });
});

describe("« Demander à MENAO » d'exemple", () => {
  const chat = examplePlanChat();

  it("chaque question proposée a sa réponse, et chaque suite aussi", () => {
    for (const [, question] of chat.ideas) expect(chat.replies[question], question).toBeDefined();
    for (const reply of Object.values(chat.replies)) {
      expect(reply.steps.length).toBeGreaterThan(1);
      for (const next of reply.result.suites ?? []) expect(chat.replies[next], next).toBeDefined();
    }
  });

  it("le chiffrage du carrelage est celui du DPGF", () => {
    const pricing = chat.replies[chat.ideas[0]?.[1] ?? ""]?.result.chiffrage;
    const amount = (start: string) => {
      const l = post(start);
      return Math.round(((l?.quantity_milli ?? 0) * (l?.unit_price_ht_cents ?? 0)) / 1000);
    };
    const dpgf = ["Ragréage", "Carrelage de sol", "Plinthes carrelage", "Faïence"]
      .map(amount)
      .reduce((a, b) => a + b, 0);
    // Pièce par pièce, l'arrondi au centime peut différer de quelques centimes.
    expect(Math.abs((pricing?.total_centimes ?? 0) - dpgf)).toBeLessThan(10);
    expect(pricing?.sans_prix).toEqual([]);
    expect(pricing?.jours).toBeGreaterThan(3);
    expect(pricing?.marge_centimes).toBeGreaterThan(0);
  });

  it("les murs à peindre retombent sur ceux du DPGF", () => {
    const answer = chat.replies[chat.ideas[1]?.[1] ?? ""]?.answer ?? "";
    const walls = (post("Peinture des murs")?.quantity_milli ?? 0) / 1000;
    expect(answer).toContain(`${walls.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} m²`);
  });

  it("les changements se lisent avant et après", () => {
    const floor = chat.replies["Passe l'entrée en parquet"]?.result.actions;
    expect(floor).toMatchObject([
      { type: "piece", libelle: "Entrée", avant: { sol: "carrelage" }, apres: { sol: "parquet" } },
    ]);
    const raise = chat.replies["Augmente tous les prix de peinture de 5 %"]?.result.actions ?? [];
    expect(raise).toMatchObject([{ type: "coefficient", postes: 3, coefficient: 1.05 }]);
    expect(chatActionsDelta(raise)).toBeGreaterThan(0);
  });

  it("un changement appliqué compte dans la réponse suivante", () => {
    const tiling = chat.ideas[0]?.[1] ?? "";
    const floor = chat.replies["Passe l'entrée en parquet"]?.result.actions ?? [];
    const raise = chat.replies["Augmente tous les prix de peinture de 5 %"]?.result.actions ?? [];
    const kept = withExampleActions(withExampleActions("", floor), raise);
    expect(kept).toBe("4100.p10500");
    const later = examplePlanChat(kept);
    expect(later.replies["Passe l'entrée en parquet"]?.result.actions).toBeUndefined();
    expect(later.replies[tiling]?.answer).not.toBe(chat.replies[tiling]?.answer);
    const paint = examplePlanLines(examplePlanChoices(kept)).find((l) =>
      l.designation.startsWith("Peinture des murs"),
    );
    expect(paint?.unit_price_ht_cents).toBe(2734);
  });
});
