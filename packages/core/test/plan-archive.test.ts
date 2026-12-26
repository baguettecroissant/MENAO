import { describe, expect, it } from "vitest";
import {
  archiveLot,
  cctpForDpgf,
  projectNameFromZip,
  sortArchive,
  zipEntryName,
} from "../src/plan-archive";

describe("zipEntryName", () => {
  it("garde un nom déjà lisible", () => {
    expect(zipEntryName("Plans/Façade été.pdf")).toBe("Plans/Façade été.pdf");
  });

  it("retrouve les accents d'un ZIP fait sous Windows", () => {
    expect(zipEntryName("Fa\u0087ade \u0082tage.pdf")).toBe("Façade étage.pdf");
    expect(zipEntryName("D\u0082tail toiture \u0085 lire.pdf")).toBe("Détail toiture à lire.pdf");
  });

  it("retrouve les accents écrits en UTF-8 sans le dire", () => {
    expect(zipEntryName("Fa\u00c3\u00a7ade.pdf")).toBe("Façade.pdf");
  });
});

describe("sortArchive", () => {
  it("sépare les plans du reste d'un dossier de consultation", () => {
    const sorted = sortArchive([
      "DCE/",
      "DCE/00 - RC.pdf",
      "DCE/01 - CCAP.pdf",
      "DCE/02 - CCTP lot 07.docx",
      "DCE/03 - DPGF lot 07.xlsx",
      "DCE/04 - Plans/A02 - RDC.pdf",
      "DCE/04 - Plans/A10 - R+1.pdf",
      "DCE/04 - Plans/A03 - Coupes AA BB.pdf",
      "DCE/05 - Etude de sol G2.pdf",
      "DCE/06 - Planning.pdf",
      "__MACOSX/DCE/04 - Plans/._A02 - RDC.pdf",
      "DCE/.DS_Store",
    ]);
    expect(sorted.plans).toEqual([
      "DCE/04 - Plans/A02 - RDC.pdf",
      "DCE/04 - Plans/A03 - Coupes AA BB.pdf",
      "DCE/04 - Plans/A10 - R+1.pdf",
    ]);
    expect(sorted.dpgf).toEqual(["DCE/03 - DPGF lot 07.xlsx"]);
    expect(sorted.cctp).toEqual(["DCE/02 - CCTP lot 07.docx"]);
    expect(sorted.others).toHaveLength(4);
  });

  it("reconnaît un DPGF et un CCTP en PDF, même rangés avec les plans", () => {
    const sorted = sortArchive(["Plans/DPGF_lot_3.pdf", "Plans/CCTP.pdf", "Plans/niveau 1.pdf"]);
    expect(sorted.dpgf).toEqual(["Plans/DPGF_lot_3.pdf"]);
    expect(sorted.cctp).toEqual(["Plans/CCTP.pdf"]);
    expect(sorted.plans).toEqual(["Plans/niveau 1.pdf"]);
  });

  it("préfère le dessin AutoCAD à son PDF : ses mesures sont exactes", () => {
    const sorted = sortArchive(["RDC.pdf", "RDC.dwg", "Coupe.pdf"]);
    expect(sorted.plans).toEqual(["Coupe.pdf", "RDC.dwg"]);
    expect(sorted.twins).toEqual(["RDC.pdf"]);
  });

  it("garde un PDF au nom neutre, laisse les photos du site", () => {
    const sorted = sortArchive(["2614-A-101.pdf", "IMG_2041.jpg", "plan existant.jpg"]);
    expect(sorted.plans).toEqual(["2614-A-101.pdf", "plan existant.jpg"]);
    expect(sorted.others).toEqual(["IMG_2041.jpg"]);
  });

  it("ne prend pas « architecte » pour un règlement ni « Marc » pour un RC", () => {
    const sorted = sortArchive([
      "Projet architecte Marc.pdf",
      "Plan de détail notice coupe-feu.pdf",
    ]);
    expect(sorted.plans).toHaveLength(2);
  });
});

describe("archiveLot", () => {
  it.each([
    ["DCE/CCTP Lot 07 - Plomberie.pdf", 7],
    ["DPGF_LOT_N°12.xlsx", 12],
    ["CCTP-lot3-menuiseries.docx", 3],
    ["CCTP Lot 5a.pdf", 5],
    ["CCTP Lots 01 à 12.pdf", null],
    ["CCTP commun.pdf", null],
    ["Lot 04/CCTP.pdf", 4],
    ["Lot 04 - Gros œuvre/CCTP commun.pdf", null],
  ])("%s → %s", (path, lot) => {
    expect(archiveLot(path)).toBe(lot);
  });
});

describe("cctpForDpgf", () => {
  const cctp = ["CCTP Lot 00 - Commun.pdf", "CCTP Lot 06.pdf", "CCTP Lot 07.pdf", "CCTP TCE.pdf"];

  it("garde le lot du DPGF et ce qui vaut pour tous", () => {
    expect(cctpForDpgf(cctp, "DPGF Lot 07 - Plomberie.xlsx")).toEqual([
      "CCTP Lot 00 - Commun.pdf",
      "CCTP Lot 07.pdf",
      "CCTP TCE.pdf",
    ]);
  });

  it("garde tout quand le DPGF ne dit pas son lot", () => {
    expect(cctpForDpgf(cctp, "DPGF.xlsx")).toEqual(cctp);
  });
});

describe("projectNameFromZip", () => {
  it.each([
    ["DCE - Résidence Les Cigales.zip", "Résidence Les Cigales"],
    ["DCE_Maison_de_la_Plage_v2.zip", "Maison de la Plage"],
    [
      "2026-11-04 Dossier de consultation - École Jean-Moulin (lot 7).zip",
      "École Jean-Moulin (lot 7)",
    ],
    ["AO Villa 3.zip", "Villa 3"],
    ["DCE.zip", ""],
    ["20261104.zip", ""],
    ["Plans.zip", ""],
  ])("%s → « %s »", (file, name) => {
    expect(projectNameFromZip(file)).toBe(name);
  });
});
