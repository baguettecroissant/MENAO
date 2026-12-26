import { describe, expect, it, vi } from "vitest";
import {
  DEMOLITION_LOT,
  indexWorks,
  menaoTenderPrices,
  type PricedCatalogueWork,
  type TenderWork,
  workFinder,
} from "../src";

// Lot F-378 : un poste d'appel d'offres prend le prix d'un ouvrage MENAO, ou rien. Le catalogue
// est inventé : celui de MENAO reste dans la base.

const work = (
  code: string,
  unit: string,
  designation: string,
  keywords = "",
  essential = false,
): TenderWork & { code: string } => ({
  code,
  unit,
  designation,
  description: null,
  family: null,
  keywords: keywords ? keywords.split(", ") : [],
  essential,
});

const WORKS = [
  work("prise", "u", "Création d'une prise 16 A encastrée dans un mur", "prise de courant", true),
  work("prise_depose", "u", "Dépose d'une prise et rebouchage"),
  work("prise_etanche", "u", "Prise étanche en saillie pour l'extérieur"),
  work("ballon_100", "u", "Chauffe-eau électrique de 100 L vertical mural", "ballon, cumulus"),
  work("ballon_200", "u", "Chauffe-eau électrique de 200 L vertical mural", "ballon, cumulus"),
  work("ballon_change", "u", "Remplacement d'un chauffe-eau électrique de 200 L, même place"),
  work("fenetre_pvc", "u", "Fenêtre PVC 2 vantaux, l. 120 x h. 125 cm, pose en rénovation"),
  work("fenetre_meleze", "u", "Fenêtre en mélèze 2 vantaux, l. 120 x h. 125 cm"),
  work("cloison", "m2", "Cloison de distribution 72/48, sans isolant", "placo", true),
  work("cloison_laine", "m2", "Cloison 72/48 avec laine de verre 45 mm", "placo, isolant"),
  work("cloison_depose", "m2", "Démolition d'une cloison en plaques de plâtre", "placo"),
  work("mur_peint", "m2", "Peinture mate sur murs, impression et deux couches", "", true),
  work("mur_pret", "m2", "Deux couches de peinture mate sur murs déjà préparés"),
  work("plafond_peint", "m2", "Peinture mate sur plafond, impression et deux couches"),
  work("porte", "u", "Bloc-porte intérieur à âme alvéolaire 83 x 204 cm", "porte isoplane", true),
  work("porte_feu", "u", "Bloc-porte coupe-feu EI 30 à âme pleine 83 x 204 cm"),
  work("parquet_colle", "m2", "Parquet contrecollé chêne collé en plein"),
  work("parquet_flottant", "m2", "Parquet contrecollé chêne en pose flottante"),
  work("groupe_bac", "u", "Bac de récupération sous un groupe extérieur"),
  work("carottage", "u", "Carottage d'un mur en béton de 20 cm", "percement de mur"),
  work("tableau", "forfait", "Tableau électrique neuf de deux rangées", "tableau de répartition"),
  work("isolant_100", "m2", "Isolation des combles, laine soufflée de 100 mm"),
  work("isolant_300", "m2", "Isolation des combles, laine soufflée de 300 mm"),
  work("radiateurs", "u", "Équipement de six radiateurs en têtes connectées"),
  work("dalle", "m2", "Démolition d'une dalle en béton de 10 à 15 cm d'épaisseur"),
  work("baignoire", "u", "Baignoire de 170 x 70 cm avec vidage"),
  work("baignoire_depose", "u", "Dépose d'une baignoire et de son tablier"),
  work("plafond_neuf", "m2", "Peinture mate sur plafond neuf, sous-couche et deux couches"),
  work("terre", "m3", "Terre végétale mise en place à la brouette, sans accès pour un engin"),
  work("vmc", "forfait", "VMC double flux complète, réseau et bouches", "ventilation"),
  work("arrosage", "forfait", "Arrosage automatique enterré d'un jardin d'environ 100 m²"),
];

const find = workFinder(indexWorks(WORKS));
const answer = (designation: string, unit: string | null) =>
  find({ designation, unit })?.code ?? null;

describe("workFinder : l'ouvrage qui répond à un poste d'appel d'offres", () => {
  it("lit la langue des cahiers des charges", () => {
    expect(
      answer("Fourniture et pose de prise de courant 2P+T 16A, y compris sujétions", "u"),
    ).toBe("prise");
    expect(answer("F. et P. de chauffe-eau électrique 200 litres", "u")).toBe("ballon_200");
    expect(answer("Percement de mur", "u")).toBe("carottage");
  });

  it("ne change jamais d'unité, sauf un appareil seul compté au forfait", () => {
    expect(answer("Cloison 72/48", "ml")).toBeNull();
    expect(answer("Cloison 72/48", null)).toBeNull();
    expect(answer("Tableau électrique 2 rangées", "u")).toBe("tableau");
    expect(answer("Tableaux électriques 2 rangées", "u")).toBeNull();
  });

  it("respecte le geste demandé", () => {
    expect(answer("Dépose de cloisons existantes en placo", "m2")).toBe("cloison_depose");
    expect(answer("Dépose de prise", "u")).toBe("prise_depose");
    expect(answer("Nettoyage des chauffe-eau", "u")).toBeNull();
    expect(answer("Remplacement de chauffe-eau électrique 200 L", "u")).toBe("ballon_change");
  });

  it("respecte l'endroit et la matière, un mélèze étant du bois", () => {
    expect(answer("Peinture mate sur plafonds, 2 couches", "m2")).toBe("plafond_peint");
    expect(answer("Fenêtre bois 120 x 125 ht", "u")).toBe("fenetre_meleze");
    expect(answer("Fenêtre PVC 120 x 125 ht", "u")).toBe("fenetre_pvc");
    expect(answer("Fenêtre aluminium 120 x 125 ht", "u")).toBeNull();
  });

  it("n'accepte qu'une taille voisine", () => {
    expect(answer("Chauffe-eau électrique 100 L", "u")).toBe("ballon_100");
    expect(answer("Chauffe-eau électrique 500 L", "u")).toBeNull();
    expect(answer("Isolation des combles laine soufflée ép. 300 mm", "m2")).toBe("isolant_300");
    expect(answer("Fenêtre PVC 60 x 75", "u")).toBeNull();
    expect(answer("Démolition de dalle béton de 12 centimètres", "m2")).toBe("dalle");
    expect(answer("DÉMOLITION DE DALLE BÉTON DE 10 A 15 CM", "m2")).toBe("dalle");
    expect(answer("Démolition de dalle béton ép. 30 cm", "m2")).toBeNull();
  });

  it("ne confond pas les exigences : coupe-feu, étanche, collé ou flottant", () => {
    expect(answer("Bloc-porte 83 x 204", "u")).toBe("porte");
    expect(answer("Bloc-porte coupe-feu 1/2 h", "u")).toBe("porte_feu");
    expect(answer("Bloc-porte coupe-feu 1 h", "u")).toBeNull();
    expect(answer("Prise étanche", "u")).toBe("prise_etanche");
    expect(answer("Parquet chêne pose flottante", "m2")).toBe("parquet_flottant");
    expect(answer("Parquet chêne pose clouée", "m2")).toBeNull();
  });

  it("lit ce que l'ouvrage ne comprend pas", () => {
    expect(answer("Cloison 72/48 compris isolant", "m2")).toBe("cloison_laine");
    expect(answer("Cloison 72/48 sans isolant", "m2")).toBe("cloison");
    expect(answer("Peinture mate sur murs, compris impression", "m2")).toBe("mur_peint");
  });

  it("ne prend pas un ouvrage qui cite l'objet sans l'être, ni un lot pour une pièce", () => {
    expect(answer("Groupe extérieur", "u")).toBeNull();
    expect(answer("Radiateur en fonte", "u")).toBeNull();
    expect(answer("Tête de radiateur connectée", "u")).toBeNull();
  });

  it("lit les ouvrages écrits sur un plan : la pièce est à part, le geste est à la fin", () => {
    expect(answer("Baignoire 170 x 70 — Salle d'eau", "u")).toBe("baignoire");
    expect(answer("Baignoire à déposer — Salle d'eau", "u")).toBe("baignoire_depose");
    expect(answer("Baignoire à conserver — Salle d'eau", "u")).toBeNull();
    expect(answer("Pour mémoire : baignoire 170 x 70", "u")).toBeNull();
  });

  it("écarte un prix que le poste n'explique pas", () => {
    // Le neuf n'est pas la rénovation.
    expect(answer("Peinture mate sur plafonds neufs", "m2")).toBe("plafond_neuf");
    // Sans engin, c'est bien plus cher.
    expect(answer("Mise en place de terre végétale", "m3")).toBeNull();
    expect(answer("Terre végétale à la brouette", "m3")).toBe("terre");
    // Le groupe seul n'est pas l'installation.
    expect(answer("Groupe VMC double flux", "u")).toBeNull();
    // Un forfait dépend de l'ampleur du chantier.
    expect(answer("Arrosage automatique enterré", "forfait")).toBeNull();
    expect(answer("Arrosage automatique enterré, jardin d'environ 100 m²", "forfait")).toBe(
      "arrosage",
    );
  });

  it("laisse à l'entreprise les frais propres au chantier", () => {
    expect(answer("Installation de chantier", "forfait")).toBeNull();
    expect(answer("Dossier des ouvrages exécutés (DOE)", "forfait")).toBeNull();
  });

  it("sur un nom d'un seul mot, prend l'ouvrage courant s'il n'y a pas à choisir la matière", () => {
    const doors = ["PVC", "bois", "acier", "aluminium", "verre"].map((matter, i) =>
      work(`portail_${i}`, "u", `Portail en ${matter} posé entre deux piliers`, "", i < 2),
    );
    const rails = ["fer plat", "câbles", "barreaux", "tôle", "lisses"].map((model, i) =>
      work(`rampe_${i}`, "ml", `Rampe à ${model} fixée au sol`, "", i === 2),
    );
    const one = workFinder(indexWorks([...doors, ...rails]));
    expect(one({ designation: "Rampe", unit: "ml" })?.code).toBe("rampe_2");
    expect(one({ designation: "Portail", unit: "u" })).toBeNull();
  });
});

describe("menaoTenderPrices : le métier du lot, puis les métiers voisins", () => {
  const priced = (code: string, unit: string, designation: string, priceCents: number | null) =>
    ({
      ...work(code, unit, designation),
      trade: "",
      pricing: { priceCents },
    }) as unknown as PricedCatalogueWork;
  const shelves: Record<string, PricedCatalogueWork[]> = {
    peintre: [priced("p", "m2", "Peinture mate sur murs, impression et deux couches", 2400)],
    carreleur: [
      priced("c", "m2", "Sol souple PVC en rouleau collé", 4100),
      priced("s", "u", "Seau de colle", null),
    ],
    commun: [priced("n", "forfait", "Nettoyage de fin de travaux d'un logement", 26_000)],
  };
  const worksOf = () => vi.fn(async (trade: string) => shelves[trade] ?? []);

  it("rend le prix et le nom de l'ouvrage, dans l'ordre des postes", async () => {
    const load = worksOf();
    const posts = [
      { designation: "Peinture mate sur murs", unit: "m2" },
      { designation: "Poste inconnu", unit: "m2" },
      { designation: "Nettoyage d'un logement en fin de travaux", unit: "forfait" },
    ];
    expect(await menaoTenderPrices(posts, ["peintre"], load)).toEqual([
      { unitPriceHtCents: 2400, reference: "Peinture mate sur murs, impression et deux couches" },
      null,
      { unitPriceHtCents: 26_000, reference: "Nettoyage de fin de travaux d'un logement" },
    ]);
  });

  it("n'ouvre les métiers voisins que pour les postes restés sans prix", async () => {
    const load = worksOf();
    await menaoTenderPrices(
      [{ designation: "Peinture mate sur murs", unit: "m2" }],
      ["peintre"],
      load,
    );
    expect(load.mock.calls.map(([trade]) => trade)).toEqual(["peintre", "commun"]);

    const [floor] = await menaoTenderPrices(
      [{ designation: "Sol souple PVC collé", unit: "m2" }],
      ["peintre"],
      load,
    );
    expect(floor?.unitPriceHtCents).toBe(4100);
    expect(load.mock.calls.map(([trade]) => trade)).toContain("carreleur");
  });

  it("cherche dans le métier du lot, et n'ouvre chaque métier qu'une fois", async () => {
    const load = worksOf();
    const posts = ["peintre", "carreleur"].map((trade) => ({
      designation: "Peinture mate sur murs",
      unit: "m2",
      trade,
    }));
    const [own, other] = await menaoTenderPrices(posts, ["plombier"], load);
    expect(own?.unitPriceHtCents).toBe(2400);
    expect(other).toBeNull();
    const asked = load.mock.calls.map(([trade]) => trade);
    expect(asked).toHaveLength(new Set(asked).size);
    expect(asked).toEqual(expect.arrayContaining(["peintre", "carreleur", "commun"]));
  });

  it("cherche les déposes d'un plan chez tous les métiers concernés", async () => {
    const load = vi.fn(async (trade: string) =>
      trade === "plombier" ? [priced("d", "u", "Dépose d'une baignoire", 20_000)] : [],
    );
    const posts = [
      { designation: "Baignoire à déposer — Salle d'eau", unit: "u", trade: DEMOLITION_LOT },
    ];
    expect(await menaoTenderPrices(posts, ["plaquiste"], load)).toEqual([
      { unitPriceHtCents: 20_000, reference: "Dépose d'une baignoire" },
    ]);
    expect(load).not.toHaveBeenCalledWith(DEMOLITION_LOT);
  });

  it("ne propose rien sans prix ni sans catalogue", async () => {
    const posts = [{ designation: "Seau de colle", unit: "u" }];
    expect(await menaoTenderPrices(posts, ["carreleur"], worksOf())).toEqual([null]);
    expect(await menaoTenderPrices(posts, ["carreleur"], async () => [])).toEqual([null]);
    expect(await menaoTenderPrices([], ["carreleur"], worksOf())).toEqual([]);
  });
});
