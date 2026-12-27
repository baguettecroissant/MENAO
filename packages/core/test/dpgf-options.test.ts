import { describe, expect, it } from "vitest";
import {
  type OptionLine,
  detectedOptions,
  tenderOptionGroups,
  tenderOptions,
} from "../src/dpgf-options";

const titre = (designation: string, code: string | null = null, lot: string | null = null) =>
  ({ kind: "titre", code, designation, lot }) satisfies OptionLine;
const poste = (designation: string, code: string | null = null, lot: string | null = null) =>
  ({ kind: "poste", code, designation, lot }) satisfies OptionLine;
/** Désignations des lignes hors du total de base. */
const out = (lines: OptionLine[]) =>
  lines.filter((_, i) => tenderOptions(lines)[i]).map((l) => l.designation);

describe("options d'un DPGF", () => {
  it("un titre « Option », « Variante », « PSE » ou « Tranche optionnelle » sort ses postes du total", () => {
    for (const title of [
      "OPTION 1 : terrasse",
      "Options",
      "7.9 - Options",
      "Variante n° 1",
      "VARIANTES ET OPTIONS",
      "PSE 1 – Carrelage de la terrasse",
      "PSE n°02",
      "Prestations supplémentaires éventuelles",
      "Prestation supplémentaire éventuelle n° 3 : stores",
      "Travaux en option",
      "Tranche optionnelle 1",
      "TRANCHE CONDITIONNELLE",
      "Solution variante",
      "Terrasse (option)",
    ]) {
      expect(
        out([titre("Sols"), poste("Carrelage"), titre(title), poste("Terrasse")]),
        title,
      ).toEqual([title, "Terrasse"]);
    }
  });

  it("un isolant en PSE, une option comprise ou refusée restent dans le total", () => {
    for (const title of [
      "PSE 120 mm",
      "PSE graphité",
      "Isolation PSE 60",
      "Volet roulant avec option",
      "Sans option",
      "Plus-value grand format",
      "Prestations communes",
    ]) {
      expect(out([titre(title), poste("Pose")]), title).toEqual([]);
      expect(out([poste(title)]), title).toEqual([]);
    }
  });

  it("reconnaît le repère écrit dans la colonne du numéro", () => {
    for (const code of ["PSE 1", "PSE1", "OPT.2", "VAR 1", "Option A"]) {
      expect(
        out([poste("Séjour", "4.1"), titre("Plafond acoustique", code), poste("Dalles", "4.2")]),
      ).toEqual(["Plafond acoustique", "Dalles"]);
    }
    expect(out([poste("Séjour", "4.1"), poste("Doublage", "PSE 120")])).toEqual([]);
  });

  it("une consigne sur les variantes n'écarte rien", () => {
    for (const title of [
      "Variantes non autorisées",
      "Variantes : voir CCTP article 3",
      "Options : néant",
      "Variante interdite",
    ]) {
      expect(out([titre(title), titre("Sols"), poste("Carrelage"), poste("Plinthes")])).toEqual([]);
    }
  });

  it("tout le DPGF en option : MENAO n'en croit rien", () => {
    expect(out([titre("Options"), poste("Carrelage"), poste("Plinthes")])).toEqual([]);
  });

  it("un poste seul peut être en option", () => {
    const lines = [
      poste("Receveur extra-plat"),
      poste("Option : paroi fixe"),
      poste("WC suspendu (en option)"),
      poste("Faïence toute hauteur - variante"),
      poste("Volet roulant avec option centralisée"),
      poste("Volet selon option"),
    ];
    expect(tenderOptions(lines)).toEqual([false, true, true, true, false, false]);
  });

  it("la numérotation referme l'option : 7.4 n'est plus dans 7.3", () => {
    const lines = [
      titre("Sols", "7.2"),
      poste("Carrelage", "7.2.1"),
      titre("Option terrasse", "7.3"),
      titre("Préparation", "7.3.1"),
      poste("Ragréage", "7.3.1.1"),
      titre("Faïence", "7.4"),
      poste("Faïence murale", "7.4.1"),
    ];
    expect(out(lines)).toEqual(["Option terrasse", "Préparation", "Ragréage"]);
  });

  it("un nouveau lot referme l'option, pas une tranche", () => {
    const lots = (opening: string) => [
      titre("LOT 07 Carrelage", null, "LOT 07"),
      poste("Séjour", null, "LOT 07"),
      titre(opening, null, "LOT 07"),
      poste("Terrasse", null, "LOT 07"),
      titre("LOT 08 Peinture", null, "LOT 08"),
      poste("Murs", null, "LOT 08"),
    ];
    expect(out(lots("Option 1"))).toEqual(["Option 1", "Terrasse"]);
    expect(out(lots("Tranche optionnelle 1"))).toEqual([
      "Tranche optionnelle 1",
      "Terrasse",
      "LOT 08 Peinture",
      "Murs",
    ]);
  });

  it("« Offre de base » et « Tranche ferme » reviennent au total", () => {
    for (const title of ["Offre de base", "SOLUTION DE BASE", "Tranche ferme", "Base"]) {
      expect(
        out([titre("Tranche optionnelle 1"), poste("A"), titre(title), poste("B")]),
        title,
      ).toEqual(["Tranche optionnelle 1", "A"]);
    }
  });

  it("une remarque « Option : … » au milieu des postes n'emporte pas la suite", () => {
    const lines = [
      titre("Douches", "7.1"),
      poste("Receveur", "7.1.1"),
      titre("Option : receveur extra-plat"),
      poste("Paroi", "7.1.2"),
    ];
    expect(out(lines)).toEqual([]);
  });

  it("un poste ajouté par l'artisan reste dans le total, même sous une option", () => {
    const lines: OptionLine[] = [
      poste("Séjour"),
      titre("Option 1"),
      poste("Terrasse"),
      { ...poste("Nettoyage"), added: true },
    ];
    expect(tenderOptions(lines)).toEqual([false, true, true, false]);
  });

  it("donne chaque option avec ses postes, titres intérieurs compris", () => {
    const lines: OptionLine[] = [
      titre("Sols", "7.2"),
      poste("Carrelage", "7.2.1"),
      poste("Option : plinthes assorties", "7.2.2"),
      titre("PSE 1 – Terrasse"),
      titre("Préparation"),
      poste("Ragréage"),
      titre("Revêtement"),
      poste("Dalles"),
      titre("PSE 2 – Garage"),
      poste("Peinture de sol"),
      titre("Offre de base"),
      { ...poste("Nettoyage"), option: true },
    ];
    expect(tenderOptionGroups(lines)).toEqual([
      { name: "7.2.2 Option : plinthes assorties", title: null, posts: [2] },
      { name: "PSE 1 – Terrasse", title: 3, posts: [5, 7] },
      { name: "PSE 2 – Garage", title: 8, posts: [9] },
      { name: "Offre de base", title: 10, posts: [11] },
    ]);
  });

  it("le choix de l'artisan l'emporte, dans les deux sens", () => {
    const lines: OptionLine[] = [
      titre("Sols"),
      { ...poste("Carrelage"), option: true },
      titre("Option 1"),
      { ...poste("Terrasse"), option: false },
      titre("Option 2"),
      { ...poste("Plinthes"), option: false },
      poste("Seuils"),
    ];
    expect(tenderOptions(lines)).toEqual([true, true, false, false, false, false, true]);
    expect(detectedOptions(lines)).toEqual([false, false, true, true, true, true, true]);
  });
});
