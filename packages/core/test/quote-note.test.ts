import { describe, expect, it } from "vitest";
import type { PurchaseWork } from "../src/purchase-list";
import {
  buildQuoteNote,
  correctNotePost,
  estimatedHours,
  lastPurchase,
  materialToBuy,
  noteAsText,
  noteFingerprint,
  type NoteLine,
  noteKeys,
  notePlan,
  noteProfit,
  noteShopping,
  noteTime,
  noteTools,
  parseNoteMoney,
  parseQuoteNote,
  shopMapUrl,
} from "../src/quote-note";

const tiling: PurchaseWork = {
  designation: "Carrelage collé",
  unit: "m2",
  trade: "carreleur",
  hoursMilli: 1_000,
  parts: [
    {
      key: "carreau",
      designation: "Carreau 60 x 60",
      unit: "m2",
      quantityMilli: 1_100,
      unitPriceCents: 2_500,
      own: true,
      supplier: "Point.P",
      reference: "C60",
    },
    {
      key: "colle",
      designation: "Colle flexible",
      unit: "kg",
      quantityMilli: 4_500,
      unitPriceCents: 90,
      own: false,
      supplier: null,
      reference: null,
    },
  ],
};
const line = (designation: string, over: Partial<NoteLine> = {}): NoteLine => ({
  designation,
  description: null,
  unit: "m2",
  quantityMilli: 10_000,
  section: null,
  isOption: false,
  quantityNote: null,
  hoursMilli: null,
  work: null,
  ...over,
});
const LINES = [
  line("Dépose du carrelage", { section: "Dépose" }),
  line("Pose du carrelage", { work: tiling, section: "Sols" }),
];
const ANSWER = {
  postes: [
    {
      ligne: 1,
      calcul: "4 x 2,5 m",
      etapes: ["Protéger", "Déposer"],
      conditionnements: [],
      rayon: "bricolage",
      fournitures: [
        {
          nom: "Sac à gravats",
          quantite: 12,
          unite: "u",
          conditionnement: "rouleau de 10",
          contenance: 10,
          rayon: "bricolage",
        },
        {
          nom: "",
          quantite: 3,
          unite: "u",
          conditionnement: null,
          contenance: null,
          rayon: "bois",
        },
      ],
      outillage: ["Perforateur", "Masque FFP3"],
      heures: 8,
      personnes: 2,
      sechage: null,
      attention: ["Amiante possible avant 1997"],
    },
    {
      ligne: 2,
      calcul: null,
      etapes: ["Coller"],
      conditionnements: [{ fourniture: 2, libelle: "sac de 25 kg", contenance: 25 }],
      rayon: "carrelage",
      fournitures: [
        {
          nom: "Colle en trop",
          quantite: 1,
          unite: "u",
          conditionnement: null,
          contenance: null,
          rayon: "bois",
        },
      ],
      outillage: ["Carrelette", "perforateur"],
      heures: 99,
      personnes: 1,
      sechage: "24 h avant les joints",
      attention: [],
    },
  ],
};
const ORDER = {
  equipe: 2,
  ordre: [
    { titre: "Dépose", lignes: [1] },
    { titre: "Revêtement", lignes: [2, 1, 9] },
  ],
};
const make = (
  lines = LINES,
  answer: unknown = ANSWER,
  before = null as ReturnType<typeof buildQuoteNote> | null,
) =>
  buildQuoteNote({ lines, plan: notePlan(lines, before), posts: [answer], order: ORDER, before });

describe("note technique", () => {
  it("prend les fournitures et le temps de l'ouvrage connu, jamais ceux du modèle", () => {
    const post = make().posts[1];
    expect(post?.hoursMilli).toBe(10_000);
    expect(post?.materials.map((m) => [m.key, m.quantityMilli, m.known])).toEqual([
      ["carreau", 11_000, true],
      ["colle", 45_000, true],
    ]);
    expect(post?.materials[1]?.pack).toEqual({ label: "sac de 25 kg", sizeMilli: 25_000 });
  });

  it("garde les fournitures estimées d'une ligne sans ouvrage, signalées comme telles", () => {
    const post = make().posts[0];
    expect(post?.materials).toHaveLength(1);
    expect(post?.materials[0]).toMatchObject({ known: false, quantityMilli: 12_000 });
    expect(post).toMatchObject({ hoursMilli: 8_000, people: 2, calculation: "4 x 2,5 m" });
  });

  it("achète des conditionnements entiers", () => {
    expect(
      materialToBuy({
        quantityMilli: 45_000,
        unit: "kg",
        pack: { label: "sac", sizeMilli: 25_000 },
      }),
    ).toEqual({ packs: 2, quantityMilli: 50_000 });
    expect(
      materialToBuy({
        quantityMilli: 50_000,
        unit: "kg",
        pack: { label: "sac", sizeMilli: 25_000 },
      }),
    ).toEqual({ packs: 2, quantityMilli: 50_000 });
    expect(materialToBuy({ quantityMilli: 2_100, unit: "u", pack: null })).toEqual({
      packs: null,
      quantityMilli: 3_000,
    });
  });

  it("range les achats par fournisseur, les siens d'abord, options exclues", () => {
    const lines = [...LINES, line("Plinthes", { work: tiling, isOption: true })];
    const money = parseNoteMoney({
      prices: { carreau: { unitCents: 2_500, own: true }, colle: { unitCents: 90, own: false } },
      saleCents: 100_000,
      costCents: 60_000,
      marginCents: 40_000,
      costless: 1,
    });
    const note = make(lines);
    const groups = noteShopping(note, money);
    expect(groups.map((g) => g.supplier ?? g.shop)).toEqual(["Point.P", "bricolage", "carrelage"]);
    expect(groups[0]?.totalCents).toBe(27_500);
    expect(groups[1]?.totalCents).toBeNull();
    expect(groups[2]?.items[0]).toMatchObject({ totalCents: 4_500, posts: ["Pose du carrelage"] });
    expect(noteProfit(money, note)).toEqual({ leftCents: 40_000, bp: 4_000 });
    // Coûts inconnus pour plus de la moitié des lignes, ou du prix : aucun chiffre plutôt qu'un faux.
    const vague = { prices: {}, saleCents: 250_000, costCents: 60_000, marginCents: 40_000 };
    expect(noteProfit({ ...vague, costless: 0 }, note)).toBeNull();
    expect(noteProfit({ ...vague, saleCents: 100_000, costless: 9 }, note)).toBeNull();
  });

  it("met chaque ligne dans une seule étape, et n'en oublie aucune", () => {
    const lines = [...LINES, line("Joints", { section: "Finitions" })];
    expect(make(lines).order.map((o) => [o.title, o.keys.length])).toEqual([
      ["Dépose", 1],
      ["Revêtement", 1],
      ["Finitions", 1],
    ]);
  });

  it("compte le temps à la demi-journée et le matériel sans doublon", () => {
    const note = make();
    expect(noteTime(note)).toEqual({ hoursMilli: 18_000, days: 1.5 });
    expect(noteTools(note)).toEqual(["Carrelette", "Masque FFP3", "Perforateur"]);
  });

  it("suit une quantité changée sans rien redemander", () => {
    const before = make();
    const lines = LINES.map((l) => ({ ...l, quantityMilli: 20_000 }));
    const plan = notePlan(lines, before);
    expect(plan.ask).toEqual([]);
    expect(plan.kept[0]).toMatchObject({ hoursMilli: 16_000, calculation: null });
    expect(plan.kept[0]?.materials[0]?.quantityMilli).toBe(24_000);
    expect(plan.kept[1]?.materials[1]?.quantityMilli).toBe(90_000);
  });

  it("ne redemande que la ligne dont le texte change, sauf si l'artisan l'a corrigée", () => {
    const before = make();
    const lines = LINES.map((l, i) => (i === 0 ? { ...l, description: "Colle comprise" } : l));
    expect(notePlan(lines, before).ask).toEqual([0]);
    const key = before.posts[0]?.key ?? "";
    const corrected = correctNotePost(before, key, { hoursMilli: 5_000, tools: ["Burineur"] });
    const plan = notePlan(lines, corrected);
    expect(plan.ask).toEqual([]);
    expect(plan.kept[0]).toMatchObject({
      hoursMilli: 5_000,
      tools: ["Burineur"],
      steps: ["Protéger", "Déposer"],
      corrected: true,
    });
  });

  it("corrige les fournitures : une autre fourniture perd l'ancien prix", () => {
    const before = make();
    const key = before.posts[1]?.key ?? "";
    const after = correctNotePost(before, key, {
      materials: [
        {
          key: "carreau",
          name: "Carreau 60 x 60",
          quantityMilli: 12_000,
          unit: "m2",
          supplier: "Leroy",
        },
        { key: "colle", name: "Colle rapide", quantityMilli: 45_000, unit: "kg", supplier: null },
      ],
    });
    expect(after?.posts[1]?.materials.map((m) => [m.key, m.supplier, m.reference])).toEqual([
      ["carreau", "Leroy", "C60"],
      ["n:colle rapide|kg", null, null],
    ]);
    expect(correctNotePost(before, "inconnu", {})).toBeNull();
  });

  it("distingue deux lignes du même nom et change d'empreinte avec le devis", () => {
    expect(new Set(noteKeys([line("Pose"), line("Pose")])).size).toBe(2);
    expect(noteFingerprint(LINES)).toBe(noteFingerprint([...LINES]));
    expect(noteFingerprint(LINES)).not.toBe(
      noteFingerprint(LINES.map((l) => ({ ...l, quantityMilli: 9_000 }))),
    );
  });

  it("relit la note enregistrée telle quelle, et tient sans réponse du modèle", () => {
    const note = make();
    expect(parseQuoteNote(JSON.parse(JSON.stringify(note)))).toEqual(note);
    const bare = buildQuoteNote({
      lines: LINES,
      plan: notePlan(LINES, null),
      posts: [null],
      order: null,
      before: null,
    });
    expect(bare.posts[1]?.materials).toHaveLength(2);
    expect(bare.order.map((o) => o.title)).toEqual(["Dépose", "Sols"]);
  });

  it("retrouve le temps gardé avec un prix estimé", () => {
    expect(estimatedHours("12,5 h et 300 € de fournitures")).toBe(12_500);
    expect(estimatedHours("300 € de fournitures")).toBeNull();
    expect(estimatedHours("8 h")).toBe(8_000);
    expect(estimatedHours("2 heures de pose")).toBeNull();
  });

  it("retrouve le dernier achat, sans rapprochement hasardeux", () => {
    const bought = (designation: string, on: string, reference: string | null = null) => ({
      designation,
      on,
      reference,
      unitPriceCents: 1_990,
      supplier: "Point.P",
    });
    const past = [
      bought("COLLE FLEXIBLE C2S1 GRIS 25KG", "2026-10-01"),
      bought("Colle flexible blanche", "2026-11-01"),
      bought("Colle bois", "2026-12-01"),
      bought("Divers", "2026-12-02", "C60"),
    ];
    expect(lastPurchase({ name: "Colle flexible", reference: null }, past)?.on).toBe("2026-11-01");
    expect(lastPurchase({ name: "Carreau", reference: "c60" }, past)?.on).toBe("2026-12-02");
    expect(lastPurchase({ name: "Colle", reference: null }, past)).toBeNull();
  });

  it("redemande un poste resté sans réponse", () => {
    const bare = buildQuoteNote({
      lines: LINES,
      plan: notePlan(LINES, null),
      posts: [],
      order: null,
      before: null,
    });
    expect(notePlan(LINES, bare).ask).toEqual([0, 1]);
  });

  it("se lit en texte simple, sans un seul montant", () => {
    const said = noteAsText(make());
    expect(said).toContain("Colle flexible : 2 × sac de 25\u00a0kg");
    expect(said).toContain("Temps : 18 h de travail, environ 1,5 jour à 2.");
    expect(said).not.toMatch(/€|marge/);
  });

  it("cherche les magasins autour de la ville du chantier", () => {
    expect(shopMapUrl("sanitaire", "Nice")).toContain("Sanitaire%20et%20chauffage%20Nice");
  });
});
