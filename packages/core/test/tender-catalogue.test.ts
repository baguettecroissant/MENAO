import { describe, expect, it } from "vitest";
import { indexWorks, sameThing, type TenderWork, thingOf, workFinder } from "../src";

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
  work("cloison_double", "m2", "Cloison 98/48 à double peau, avec laine de verre 45 mm"),
  work("cloison_phonique", "m2", "Cloison phonique 98/48 à double peau, laine 45 mm", "", true),
  work("joints", "m2", "Traitement des joints de plaques de plâtre, bandes et enduit"),
  work("lissage", "m2", "Enduit de lissage en deux passes, prêt à peindre", "", true),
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
    expect(answer("F&P appareillage PC 16A+T encastrée blanc", "u")).toBe("prise");
    expect(answer("Peinture mate sur murs, sur support ciment", "m2")).toBe("mur_peint");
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

  it("ne propose un ouvrage phonique que si le poste le dit, même courant", () => {
    expect(answer("Cloison 98/48 double parement", "m2")).toBe("cloison_double");
    expect(answer("Cloison 98/48", "m2")).toBe("cloison_double");
    expect(answer("Cloison 98/48 double parement phonique", "m2")).toBe("cloison_phonique");
  });

  it("prend « bandes et enduits » pour les joints des plaques, pas pour un lissage", () => {
    expect(answer("Bandes et enduit de finition des joints", "m2")).toBe("joints");
    expect(answer("Bandes + enduits", "m2")).toBe("joints");
    expect(answer("Enduit de lissage", "m2")).toBe("lissage");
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

describe("workFinder : les lignes de l'entreprise elle-même", () => {
  const lines = [
    work("ragreage", "m2", "Ragréage", "", true),
    work("faience", "m2", "Faïence salle de bain", "", true),
    work("porte", "u", "Porte intérieure isoplane posée", "", true),
    work("clim", "u", "Climatisation monosplit 3,5 kW", "", true),
    work("pac", "u", "Pompe à chaleur air-air multisplit 8 kW", "", true),
  ];
  const own = workFinder(indexWorks(lines), { own: true });
  const line = (designation: string, unit: string) => own({ designation, unit })?.code ?? null;

  it("se contente d'un nom court, qui ne dit rien d'autre que le poste", () => {
    expect(line("Ragréage autolissant épaisseur 5 mm", "m2")).toBe("ragreage");
    expect(find({ designation: "Ragréage autolissant épaisseur 5 mm", unit: "m2" })).toBeNull();
  });

  it("ne prend pas la ligne d'un autre ouvrage aux mots voisins", () => {
    expect(line("Butée de porte", "u")).toBeNull();
    expect(line("Dépose de faïence", "m2")).toBeNull();
    expect(line("Climatisation bi-split 5 kW", "u")).toBeNull();
    expect(line("Porte à galandage 83 cm", "u")).toBeNull();
    expect(line("Pompe à chaleur air/eau 8 kW", "u")).toBeNull();
    expect(line("Alimentation d'une pompe à chaleur 8 kW", "u")).toBeNull();
  });

  it("pèse les mots pareil, que l'entreprise ait quelques lignes ou cent", () => {
    const many = Array.from({ length: 100 }, (_, n) =>
      work(`x${n}`, "ml", `Ligne ${n} sans suite`),
    );
    const large = workFinder(indexWorks([...lines, ...many]), { own: true });
    for (const post of [
      { designation: "Ragréage autolissant épaisseur 5 mm", unit: "m2" },
      { designation: "Butée de porte", unit: "u" },
    ]) {
      expect(large(post)?.code).toBe(own(post)?.code);
    }
  });
});

describe("sameThing : deux noms du même ouvrage", () => {
  const same = (one: string, other: string) => sameThing(thingOf(one), thingOf(other));

  it("compare l'objet, pas les mots voisins", () => {
    expect(same("Porte intérieure isoplane", "Bloc-porte intérieur à âme alvéolaire")).toBe(true);
    expect(same("Alimentation multicouche 16", "Alimentation en tube multicouche 16 mm")).toBe(
      true,
    );
    expect(same("Volet roulant électrique", "Alimentation d'un volet roulant")).toBe(false);
    expect(same("Faux plafond BA13", "Peinture de plafond neuf")).toBe(false);
  });
});

describe("workFinder : un poste rédigé par un architecte (F-394)", () => {
  const TILES = [
    ...WORKS,
    work("carrelage_60", "m2", "Carrelage de sol en grès cérame 60 x 60 cm, pose droite", "", true),
    work("carrelage_45", "m2", "Carrelage de sol en grès cérame 45 x 45 cm, pose droite"),
    work("carrelage_depose", "m2", "Dépose d'un carrelage de sol collé, colle grattée"),
    work("faience", "m2", "Faïence murale 25 x 40 cm, collée", "carrelage mural", true),
    work("ragreage", "m2", "Ragréage autolissant de 5 mm sur sol intérieur", "", true),
    work("tube", "ml", "Alimentation en tube multicouche 16 mm, raccords compris"),
    work("bloc_secours", "u", "Bloc autonome d'éclairage d'évacuation", "baes"),
    work("volets", "u", "Volets coulissants 2 vantaux avec rail", "porte fenêtre, volet roulant"),
    work("porte_fenetre", "u", "Porte-fenêtre aluminium 1 vantail, l. 80 x h. 215 cm"),
  ];
  const tiles = workFinder(indexWorks(TILES));
  const said = (designation: string, unit: string) => tiles({ designation, unit })?.code ?? null;

  it("n'écarte pas l'ouvrage pour des précisions d'exécution", () => {
    expect(
      said(
        "Fourniture et pose de carrelage en grès cérame 60 x 60 cm, collé au mortier-colle C2, joints de 3 mm",
        "m2",
      ),
    ).toBe("carrelage_60");
    expect(said("Dépose du carrelage existant et évacuation en décharge", "m2")).toBe(
      "carrelage_depose",
    );
    expect(
      said("Ragréage autolissant P3 sur dalle béton, compris primaire d'accrochage", "m2"),
    ).toBe("ragreage");
    expect(
      said("Faïence 25 x 40 cm sur murs de salle d'eau, compris baguettes d'angle", "m2"),
    ).toBe("faience");
    expect(
      said("Réseau d'alimentation en multicouche diamètre 16 mm, compris fixations", "ml"),
    ).toBe("tube");
  });

  it("nomme un revêtement par sa matière", () => {
    expect(said("Revêtement de sol en grès cérame rectifié 45 x 45 cm, pose collée", "m2")).toBe(
      "carrelage_45",
    );
    expect(said("Revêtement mural en faïence blanche 25 x 40 cm", "m2")).toBe("faience");
  });

  it("garde ses exigences : la taille, et l'autre ouvrage compris dans le poste", () => {
    expect(said("Carrelage en grès cérame 120 x 120 cm, collé, joints de 2 mm", "m2")).toBeNull();
    expect(said("Porte-fenêtre deux vantaux, compris volet roulant motorisé", "u")).not.toBe(
      "volets",
    );
  });

  it("ne prend les essais pour des frais de chantier que s'ils font le poste", () => {
    expect(
      said("Bloc autonome d'éclairage de sécurité (BAES), compris raccordement et essais", "u"),
    ).toBe("bloc_secours");
    expect(said("Essais et réception des blocs autonomes d'éclairage", "u")).toBeNull();
  });
});

describe("workFinder : les tournures courantes d'un DPGF (F-409)", () => {
  const find = workFinder(
    indexWorks([
      work("sol_depose", "m2", "Dépose d'un sol PVC ou linoléum collé, colle grattée", "lino"),
      work("rigole", "m3", "Fouille en rigole à la mini-pelle pour semelles, terres évacuées"),
      work("enrobe", "m2", "Enrobé noir à chaud de 5 cm, allée ou cour d'accès"),
      work("epdm", "m2", "Membrane EPDM de 1,2 mm collée sur toute la surface d'un toit plat"),
      work("isolant", "m2", "Isolant polyuréthane de 100 mm sous étanchéité de toit plat"),
      work("bicouche", "m2", "Étanchéité bicouche en bitume élastomère, finition ardoisée"),
      work("bicouche_isolee", "m2", "Toit plat isolé complet : polyuréthane 120 mm et bicouche"),
      work("rebouchage", "forfait", "Rebouchage d'une ancienne ouverture de porte"),
      work("ragreage", "m2", "Ragréage autolissant de 3 mm sur sol intérieur, primaire compris"),
      work("dallage_depose", "m2", "Démolition à la mini-pelle d'un dallage en béton de 15 cm"),
      work("monocouche", "m2", "Enduit monocouche de façade projeté, finition grattée"),
      work("stratifie", "m2", "Bardage en panneaux compacts de 8 mm", "bardage, aspect bois"),
      work("cloison_depose", "m2", "Démolition d'une cloison en plaques de plâtre", "placo"),
      work("cloison_brique", "m2", "Démolition d'une cloison en brique plâtrière de 5 cm"),
      work("chape_depose", "m2", "Démolition d'une chape en mortier de 5 à 8 cm d'épaisseur"),
      work("fenetre_depose", "u", "Dépose et évacuation d'une fenêtre, cadre compris"),
      work("lavabo_depose", "u", "Dépose d'un lavabo, d'une vasque ou d'un évier"),
      work("gravats", "m3", "Évacuation de gravats propres, chargement et transport"),
      work("chape", "m2", "Chape traditionnelle de 5 cm au mortier de ciment"),
      work("chape_isolee", "m2", "Chape de 6 cm sur isolant polyuréthane de 100 mm"),
      work("mur", "m2", "Mur en blocs béton creux de 20 cm, monté au mortier"),
      work("pignon", "m2", "Élévation d'un pignon en blocs béton de 20 cm, coupes en pente"),
      work("point", "u", "Création d'un point lumineux dans un plafond en plaques de plâtre"),
      work("hydro", "m2", "Supplément pour une plaque hydrofugée à la place d'une standard"),
      work("clim", "u", "Climatiseur mural réversible 3,5 kW, fourni et posé"),
      work("clim_seule", "u", "Pose d'un climatiseur mural mono-split fourni par le client"),
      work("monobloc", "u", "Climatiseur monobloc réversible sans groupe extérieur, posé", "unité"),
      work("tube", "ml", "Alimentation en tube multicouche 16 mm, pose apparente"),
      work("circuit", "u", "Circuit pour chauffe-eau électrique, avec contacteur"),
      work("gaz", "forfait", "Création d'une alimentation de gaz pour chauffe-eau"),
      work("seche_mixte", "u", "Sèche-serviettes mixte, eau chaude et résistance électrique"),
      work("vasque", "u", "Vasque à poser en céramique sur un plan existant, avec mitigeur"),
      work("toiture", "m2", "Réfection de toiture en tuiles grand moule : dépose et liteaux"),
      work("toiture_petite", "m2", "Réfection partielle d'une toiture en tuiles à emboîtement"),
      work("romanes", "m2", "Couverture neuve en tuiles romanes : écran, liteaux et tuiles"),
      work("echafaudage", "m2", "Échafaudage de façade, montage, location d'un mois et démontage"),
    ]),
  );
  const found = (designation: string, unit: string) => find({ designation, unit })?.code ?? null;

  it("lit les déposes d'un lot de démolition", () => {
    expect(found("Dépose de sol souple collé", "m2")).toBe("sol_depose");
    expect(found("Démolition de cloisons légères, évacuation en décharge", "m2")).toBe(
      "cloison_depose",
    );
    expect(found("Ragréage sous sol souple", "m2")).toBe("ragreage");
    expect(found("Démolition de chape ciment ép. 5 cm", "m2")).toBe("chape_depose");
    expect(found("Démolition de dallage béton", "m2")).toBe("dallage_depose");
    expect(found("Dépose de menuiseries extérieures", "u")).toBe("fenetre_depose");
    expect(found("Dépose d'appareils sanitaires et mise en décharge", "u")).toBe("lavabo_depose");
    expect(found("Évacuation des gravois à la décharge publique", "m3")).toBe("gravats");
  });

  it("dit l'ouvrage courant sous son autre nom", () => {
    expect(found("Point lumineux en plafond sur simple allumage", "u")).toBe("point");
    expect(found("Plaques hydrofuges en pièces humides, plus-value", "m2")).toBe("hydro");
    expect(found("Mono-split 3,5 kW", "u")).toBe("clim");
    expect(found("Distribution multicouche Ø 16", "ml")).toBe("tube");
    expect(found("Alimentation électrique du chauffe-eau", "u")).toBe("circuit");
    expect(found("Vasque sur plan avec robinetterie", "u")).toBe("vasque");
    expect(found("Échafaudage de pied", "m2")).toBe("echafaudage");
    // Une tuile est en terre cuite : le dire n'en fait pas un autre ouvrage.
    expect(found("Couverture en tuiles de terre cuite", "m2")).toBe("romanes");
    expect(found("Réfection de la toiture en tuiles terre cuite", "m2")).toBe("toiture");
    expect(found("Terrassement en rigoles pour semelles", "m3")).toBe("rigole");
    expect(found("Enrobé à chaud 0/10 ép. 5 cm", "m2")).toBe("enrobe");
    expect(found("Étanchéité EPDM sur toiture-terrasse", "m2")).toBe("epdm");
    expect(found("Étanchéité bicouche élastomère sur isolant PIR de 120 mm", "m2")).toBe(
      "bicouche_isolee",
    );
    expect(found("Isolation PUR 100 mm sous étanchéité", "m2")).toBe("isolant");
    expect(found("Réfection complète de couverture en tuiles mécaniques", "m2")).toBe("toiture");
  });

  it("ne prend pas un ouvrage plus cher que le poste ne demande pas", () => {
    expect(found("Chape ciment ép. 6 cm", "m2")).toBe("chape");
    expect(found("Élévation en blocs béton creux 20 x 20 x 50", "m2")).toBe("mur");
    expect(found("Sèche-serviettes électrique 750 W", "u")).toBeNull();
    expect(found("Unité extérieure multisplit", "u")).toBeNull();
    expect(found("Enduit de façade traditionnel 3 couches", "m2")).toBeNull();
    expect(found("Bardage bois", "m2")).toBeNull();
    expect(found("Rebouchages et raccords", "forfait")).toBeNull();
    // Dans un métier voisin, une énergie que le poste ne dit pas écarte l'ouvrage.
    const nearby = workFinder(
      indexWorks([
        work("gaz", "u", "Création d'une alimentation de gaz pour chauffe-eau, jusqu'à 10 m"),
      ]),
      { named: true },
    );
    expect(nearby({ designation: "Alimentation chauffe-eau", unit: "u" })).toBeNull();
    expect(nearby({ designation: "Alimentation gaz du chauffe-eau", unit: "u" })?.code).toBe("gaz");
  });
});

describe("workFinder : les autres noms des mêmes ouvrages (F-409)", () => {
  const find = workFinder(
    indexWorks([
      work("thermo", "u", "Chauffe-eau thermodynamique de 200 L, gaines d'air comprises"),
      work("cumulus", "u", "Chauffe-eau électrique vertical de 200 L, blindé"),
      work("bac", "m2", "Bac acier laqué 63/100, simple peau, sur pannes ou chevrons"),
      work("lessivage", "m2", "Lessivage et rinçage de murs et de plafonds avant peinture"),
      work("plots", "m2", "Dalles de grès de 2 cm, 60 x 60 cm, posées sur plots réglables"),
      work("caisson", "ml", "Caisson bas de plafond pour gaine de ventilation"),
      work("extraction", "u", "Caisson d'extraction basse consommation 1 000 m³/h", "caisson vmc"),
      work(
        "coffrage",
        "ml",
        "Coffrage vertical d'angle à deux faces pour gaine",
        "descente, plaques de plâtre",
      ),
      work("coffrage_h", "ml", "Coffrage horizontal de tuyaux en pied de mur", "plaques de plâtre"),
      work("couche_15", "m2", "Couche de réglage de 15 cm en grave concassée avant enrobé"),
      work("couche_20", "m2", "Couche de forme de 20 cm en grave concassée 0/31,5, compactée"),
      work("flottant_depose", "m2", "Dépose d'un sol flottant et de sa sous-couche"),
      work("contrecolle", "m2", "Parquet contrecollé chêne de 13 à 15 mm, pose flottante"),
      work("stratifie", "m2", "Sol stratifié de 8 mm clipsé, pose flottante sur sous-couche"),
      work("tablette", "ml", "Tablette murale en mélaminé 19 mm sur équerres ou supports"),
      work("canal", "ml", "Canalisation d'évacuation PVC de 160 mm, posée en tranchée ouverte"),
      work("longrine", "ml", "Longrine en béton armé pour portail coulissant, scellement compris"),
      work("semelle", "ml", "Semelle filante en béton armé de 50 x 25 cm, fouille non comprise"),
      work("dalle", "m2", "Dalle en béton armé de 12 cm sur support prêt, finition talochée"),
      work("dalle_garage", "m2", "Dalle de garage de 15 cm sur hérisson, surface lissée"),
      work("desactive", "m2", "Allée d'accès en béton désactivé de 15 cm, fondation comprise"),
      work("double", "m2", "Cloison 98/48 à double peau, deux plaques BA13 par face"),
      work("simple", "m2", "Cloison 72/48 en plaques BA13, une plaque par face"),
      work("raccord", "ml", "Raccord d'enduit au mur après la dépose d'une cloison, au mètre"),
      work("chemin", "ml", "Chemin de câbles en treillis d'acier, largeur 200 mm, posé"),
    ]),
  );
  const found = (designation: string, unit: string) => find({ designation, unit })?.code ?? null;

  it("retrouve l'ouvrage quand l'architecte le nomme autrement", () => {
    expect(found("Ballon thermodynamique 200 L", "u")).toBe("thermo");
    expect(found("Couverture en bac acier simple peau", "m2")).toBe("bac");
    expect(found("Lessivage des anciens fonds", "m2")).toBe("lessivage");
    expect(found("Carrelage extérieur sur plots", "m2")).toBe("plots");
    expect(found("Soffite BA13", "ml")).toBe("caisson");
    expect(found("Coffre pour gaine VMC", "ml")).toBe("caisson");
    expect(found("Coffre d'habillage en plaque de plâtre pour descentes, deux faces", "ml")).toBe(
      "coffrage",
    );
    expect(found("Caisson horizontal en plaques de plâtre", "ml")).toBe("coffrage_h");
    expect(found("Couche de forme GNT 0/31.5 ép. 20 cm", "m2")).toBe("couche_20");
    expect(found("Dépose de parquet flottant", "m2")).toBe("flottant_depose");
    expect(found("Étagères en mélaminé", "ml")).toBe("tablette");
    expect(found("Fourniture et pose de tuyau PVC CR8 DN 160", "ml")).toBe("canal");
    expect(found("Dallage béton désactivé allée carrossable", "m2")).toBe("desactive");
    expect(found("Raccords d'enduit après dépose de cloison", "ml")).toBe("raccord");
    expect(found("Chemin de câbles dalle marine 200 mm", "ml")).toBe("chemin");
    expect(found("Cloison séparative de 100 mm, doubles plaques BA13 de chaque côté", "m2")).toBe(
      "double",
    );
  });

  it("lit « BA » suivi d'une section, sans prendre la plaque BA13 pour du béton", () => {
    expect(found("Semelle filante BA 50 x 30", "ml")).toBe("semelle");
    expect(found("Dalle BA ép. 12 cm sur hérisson", "m2")).toBe("dalle");
    expect(found("Cloison BA 13", "m2")).toBe("simple");
  });

  it("ne change pas d'ouvrage au passage", () => {
    expect(found("Parquet flottant", "m2")).toBe("contrecolle");
    expect(found("Caisson VMC", "u")).toBe("extraction");
    // Celle d'un portail comprend le scellement du rail.
    expect(found("Longrine BA 30 x 40", "ml")).toBeNull();
  });
});
