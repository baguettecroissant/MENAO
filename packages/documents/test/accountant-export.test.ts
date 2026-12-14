import { unzipSync, strFromU8 } from "fflate";
import { describe, expect, it } from "vitest";
import {
  accountantArchive,
  accountantSummaryCsv,
  expensePieceName,
  fileSlug,
  type AccountantExpense,
} from "../src/accountant-export.ts";

const expense = (overrides: Partial<AccountantExpense> = {}): AccountantExpense => ({
  issuedOn: "2026-09-12",
  supplier: "Négoce Exemple",
  reference: "FA-2026/118",
  title: "Tableau électrique",
  kind: "facture",
  category: "materiaux",
  chantier: "Mise aux normes",
  totalHtCents: 43_500,
  totalTvaCents: 9_135,
  totalTtcCents: 52_635,
  dueOn: null,
  paidOn: "2026-09-20",
  piece: { bytes: new Uint8Array([37, 80, 68, 70]), extension: "pdf" },
  ...overrides,
});

describe("archive envoyée au comptable (F-63)", () => {
  it("noms de fichiers sans accents ni caractères spéciaux, sans doublon", () => {
    expect(fileSlug("Négoce Exemple & Fils")).toBe("negoce-exemple-fils");
    const used = new Set<string>();
    expect(expensePieceName(expense(), "pdf", used)).toBe(
      "2026-09-12_negoce-exemple_fa-2026-118.pdf",
    );
    expect(expensePieceName(expense(), "pdf", used)).toBe(
      "2026-09-12_negoce-exemple_fa-2026-118-2.pdf",
    );
    expect(
      expensePieceName(
        expense({ supplier: null, reference: null, title: "Carburant" }),
        "jpg",
        used,
      ),
    ).toBe("2026-09-12_carburant.jpg");
  });

  it("factures et dépenses : tableaux, pièces et note", () => {
    const zip = accountantArchive({
      company: "Entreprise Exemple",
      period: "septembre 2026",
      invoices: [
        {
          numero: "FAC-2026-0001",
          issuedOn: "2026-09-05",
          kind: "acompte",
          document: {
            client: { first_name: "Client", last_name: "Test" },
            chantier: { title: "Salle d'eau" },
            quote: { numero: "DEVIS-2026-0003" },
            invoice: { paid_on: "2026-09-06" },
          },
          totalHtCents: 100_000,
          totalTvaCents: 10_000,
          totalTtcCents: 110_000,
          pdf: new Uint8Array([37, 80, 68, 70]),
        },
      ],
      expenses: [expense(), expense({ piece: null, title: "Sans pièce" })],
    });
    const files = unzipSync(zip);
    expect(Object.keys(files).sort()).toEqual([
      "LISEZ-MOI.txt",
      "depenses.csv",
      "depenses/2026-09-12_negoce-exemple_fa-2026-118.pdf",
      "factures.csv",
      "factures/FAC-2026-0001.pdf",
    ]);
    const invoicesCsv = strFromU8(files["factures.csv"] as Uint8Array);
    // Date et mode d'encaissement (F-267), lus dans l'instantané de la facture.
    expect(invoicesCsv).toContain(
      '"FAC-2026-0001";"2026-09-05";"Acompte";"Client Test";"Salle d\'eau";"DEVIS-2026-0003";"1000,00";"100,00";"1100,00";"2026-09-06";"Paiement en ligne (Stripe)"',
    );
    const expensesCsv = strFromU8(files["depenses.csv"] as Uint8Array);
    expect(expensesCsv).toContain(
      '"Matériaux";"Mise aux normes";"435,00";"91,35";"526,35";"";"2026-09-20"',
    );
    expect(expensesCsv).toContain('"Sans pièce"');
    const readme = strFromU8(files["LISEZ-MOI.txt"] as Uint8Array);
    expect(readme).toContain("Factures émises : 1 (factures.csv");
    expect(readme).toContain("1 PDF dans le dossier « factures »");
    expect(readme).toContain(
      "Dépenses : 2 (depenses.csv, et 1 pièce dans le dossier « depenses »)",
    );
    // Pièce manquante signalée au comptable (F-267).
    expect(readme).toContain("Pièce manquante (1), à demander à l'entreprise :");
    expect(readme).toContain("- 2026-09-12 · Négoce Exemple · FA-2026/118 · 526,35 € TTC");
  });

  it("note fidèle au contenu : aucun dossier annoncé sans pièce (F-267)", () => {
    const files = unzipSync(
      accountantArchive({
        company: "Entreprise Exemple",
        period: "novembre 2026",
        invoices: [
          {
            numero: "FAC-2026-0002",
            issuedOn: "2026-11-05",
            kind: "solde",
            document: {},
            totalHtCents: 1_000,
            totalTvaCents: 200,
            totalTtcCents: 1_200,
            pdf: null,
          },
        ],
        expenses: [
          expense({ piece: null, title: "Carburant", supplier: null, reference: null }),
          expense({ piece: null, pieceLeftOut: true }),
        ],
      }),
    );
    expect(Object.keys(files).sort()).toEqual(["LISEZ-MOI.txt", "depenses.csv", "factures.csv"]);
    const readme = strFromU8(files["LISEZ-MOI.txt"] as Uint8Array);
    expect(readme).not.toContain("dossier « depenses »");
    expect(readme).not.toContain("dossier « factures »");
    expect(readme).toContain("Dépenses : 2 (depenses.csv ; aucune pièce jointe).");
    expect(readme).toContain("Facture sans PDF dans l'archive : FAC-2026-0002");
    expect(readme).toContain("Pièces manquantes (2)");
    expect(readme).toContain("- 2026-09-12 · Carburant · 526,35 € TTC");
    expect(readme).toContain("non jointe (trop volumineuse)");
  });

  it("partie non demandée : ni tableau ni dossier", () => {
    const files = unzipSync(
      accountantArchive({
        company: "Entreprise Exemple",
        period: "3e trimestre 2026",
        invoices: null,
        expenses: [],
      }),
    );
    expect(Object.keys(files).sort()).toEqual(["LISEZ-MOI.txt", "depenses.csv"]);
    const readme = strFromU8(files["LISEZ-MOI.txt"] as Uint8Array);
    expect(readme).not.toContain("Factures");
    expect(readme).toContain("Dépenses : aucune sur la période");
  });

  it("synthèse de la période (agent comptable avancé, ADR 0237)", () => {
    const csv = accountantSummaryCsv(null, [expense(), expense()]);
    expect(csv).toContain('"Pièces";"Nombre";"Total HT";"TVA";"Total TTC"');
    expect(csv).toContain('"Dépenses";"2";"870,00";"182,70";"1052,70"');
    expect(csv).not.toContain("Factures émises");
    const files = unzipSync(
      accountantArchive({
        company: "Entreprise Exemple",
        period: "septembre 2026",
        invoices: null,
        expenses: [expense({ piece: null })],
        summary: true,
      }),
    );
    expect(Object.keys(files).sort()).toEqual(["LISEZ-MOI.txt", "depenses.csv", "synthese.csv"]);
    expect(strFromU8(files["LISEZ-MOI.txt"] as Uint8Array)).toContain("synthese.csv");
  });

  it("avoirs : montants négatifs dans le tableau, ligne à part dans la synthèse (lot 111 C2a)", () => {
    const invoice = (kind: string, numero: string, ht: number, tva: number) => ({
      numero,
      issuedOn: "2026-12-10",
      kind,
      document: { client: { company: "SCI LES OLIVIERS" } },
      totalHtCents: ht,
      totalTvaCents: tva,
      totalTtcCents: ht + tva,
      pdf: null,
    });
    const invoices = [
      invoice("libre", "FAC-2026-0007", 11_500, 1_400),
      invoice("avoir", "AV-2026-0001", 1_000, 100),
    ];
    const summary = accountantSummaryCsv(invoices, null);
    expect(summary).toContain('"Factures émises";"1";"115,00";"14,00";"129,00"');
    expect(summary).toContain('"Avoirs émis";"1";"-10,00";"-1,00";"-11,00"');
    const files = unzipSync(
      accountantArchive({ company: "E", period: "décembre 2026", invoices, expenses: null }),
    );
    const csv = strFromU8(files["factures.csv"] as Uint8Array);
    expect(csv).toContain('"AV-2026-0001";"2026-12-10";"Avoir";"SCI LES OLIVIERS"');
    expect(csv).toContain('"-10,00";"-1,00";"-11,00"');
    expect(csv).toContain('"Facture libre"');
  });
});
