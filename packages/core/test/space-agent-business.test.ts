import { describe, expect, it } from "vitest";
import {
  agentAskedFor,
  agentCashCosts,
  agentCashText,
  agentFillText,
  agentReviewText,
  agentSuppliersText,
  agentToolsFor,
  cashForecast,
  compareSuppliers,
  paidPrices,
  parseCashFacts,
  parseReviewFacts,
  parseSupplierLines,
  supplierFor,
  type CashFacts,
  type PlanningFill,
} from "../src";

const TODAY = "2027-01-12";
const ref = (id: string) => `chantier:${id}`;
/** Espaces insécables ramenées à des espaces : on lit comme l'artisan. */
const read = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");

const facts = (more: Record<string, unknown> = {}): CashFacts => {
  const parsed = parseCashFacts({
    inclus: true,
    solde_cents: 300_000,
    solde_le: TODAY,
    recu_cents: 0,
    paye_cents: 0,
    charges: [{ libelle: "Loyer", montant_cents: 90_000, rythme: "mois", le: "2027-02-05" }],
    a_encaisser: [],
    signes: [],
    fournisseurs: [],
    devis: [],
    ...more,
  });
  if (!parsed) throw new Error("données illisibles");
  return parsed;
};

describe("la trésorerie dite par l'assistante", () => {
  it("demande le solde, puis les charges, tant qu'ils manquent", () => {
    const empty = facts({ solde_cents: null, solde_le: null, charges: [] });
    const text = agentCashText(empty, cashForecast(empty, TODAY));
    expect(text).toContain("Solde du compte inconnu");
    expect(text).toContain("Aucune charge connue");
    expect(text).toContain("MENAO ne voit pas sa banque");
  });

  it("donne le point bas, les mouvements et ce qui n'est pas compté", () => {
    const f = facts({
      devis: [{ chantier_id: "q", chantier: "Cuisine", client: "Roux", montant_cents: 186_120 }],
    });
    const text = read(agentCashText(f, cashForecast(f, TODAY)));
    expect(text).toContain("3 000 €");
    expect(text).toContain("Loyer");
    expect(text).toContain("Pas compté, devis sans réponse : 1 861,20 €");
    expect(text).toContain("dates probables");
  });

  it("s'arrête à la formule quand la trésorerie n'est pas comprise", () => {
    const base = facts({ inclus: false });
    expect(agentCashText(base, null)).toContain("Premium");
    expect(agentCashText(base, null)).not.toContain("Loyer");
  });
});

describe("les charges dictées", () => {
  const known = facts().costs;
  it("ajoute, remplace par le même nom et retire à zéro", () => {
    expect(
      agentCashCosts(known, [
        { libelle: "URSSAF", montant: 1300, rythme: "mois", le: "2027-02-05" },
      ]),
    ).toMatchObject({ costs: [{ label: "Loyer" }, { label: "URSSAF", cents: 130_000 }] });
    expect(agentCashCosts(known, [{ libelle: "loyer", montant: 950 }])).toEqual({
      costs: [{ label: "loyer", cents: 95_000, rhythm: "mois", on: "2027-02-05" }],
    });
    expect(agentCashCosts(known, [{ libelle: "LOYER", montant: 0 }])).toEqual({ costs: [] });
  });
  it("demande la date qui manque et refuse un montant illisible", () => {
    expect(agentCashCosts(known, [{ libelle: "TVA", montant: 800 }])).toHaveProperty("error");
    expect(agentCashCosts(known, [{ libelle: "TVA", montant: "beaucoup" }])).toHaveProperty(
      "error",
    );
    expect(agentCashCosts(known, [{ montant: 20, le: "2027-02-05" }])).toHaveProperty("error");
    expect(agentCashCosts(known, null)).toEqual({ costs: known });
  });
});

describe("la rentabilité", () => {
  const chantier = (id: string, more: Record<string, unknown> = {}) => ({
    chantier_id: id,
    titre: `Chantier ${id}`,
    client: null,
    metier: "plombier",
    signe_le: "2026-10-01T08:00:00Z",
    fini_le: "2026-11-20T08:00:00Z",
    signe_ht_cents: 600_000,
    depenses_ht_cents: 200_000,
    depenses: 3,
    achats_prevus_cents: 150_000,
    jours_prevus: 5,
    jours_travailles: 8,
    ...more,
  });
  const review = (list: unknown[], inclus = true) => {
    const parsed = parseReviewFacts({
      inclus,
      chantiers: list,
      devis: { repondus: 12, signes: 9 },
    });
    if (!parsed) throw new Error("données illisibles");
    return parsed;
  };
  it("dit la leçon d'un chantier fini, jamais celle d'un chantier en cours", () => {
    expect(agentReviewText(review([chantier("a")]), ref, true)).toContain("Leçon");
    const running = agentReviewText(review([chantier("a", { fini_le: null })]), ref, true);
    expect(running).toContain("Chantier en cours");
    expect(running).not.toContain("Leçon");
  });
  it("liste les chantiers avec leur repère et reste prudente avec peu de données", () => {
    const text = read(agentReviewText(review([chantier("a"), chantier("b")]), ref, false));
    expect(text).toContain("pas assez pour conseiller");
    expect(text).toContain("[chantier:a]");
    expect(text).toContain("4 000 € de marge sur 6 000 €");
    expect(text).toContain("9 sur 12");
  });
  it("se tait sur les chiffres hors formule, et sans devis signé", () => {
    expect(agentReviewText(review([chantier("a")], false), ref, true)).toContain("Premium");
    expect(agentReviewText(review([]), ref, true)).toContain("pas encore de marge");
  });
});

describe("les prix des fournisseurs", () => {
  const line = (fournisseur: string, designation: string, prix_cents: number, le: string) => ({
    designation,
    reference: null,
    unite: "u",
    quantite_milli: 10_000,
    prix_cents,
    fournisseur,
    le,
  });
  const compared = compareSuppliers(
    parseSupplierLines([
      line("Cedeo", "Mitigeur lavabo chromé", 8900, "2026-11-12"),
      line("Point P", "Mitigeur lavabo chromé", 7450, "2026-12-03"),
      line("Cedeo", "Tube cuivre 14", 900, "2026-12-03"),
    ]),
  );
  it("trouve l'article même mal accentué, le moins cher en premier", () => {
    const text = read(agentSuppliersText(compared, "mitigeur chrome"));
    expect(text.indexOf("Point P 74,50 €")).toBeGreaterThan(0);
    expect(text.indexOf("Point P 74,50 €")).toBeLessThan(text.indexOf("Cedeo 89 €"));
  });
  it("ne compare pas ce qui vient d'un seul fournisseur", () => {
    expect(agentSuppliersText(compared, "tube cuivre")).toContain("Aucun prix à comparer");
    expect(agentSuppliersText(compareSuppliers([]), null)).toContain("Aucune facture");
  });
});

describe("où commander", () => {
  const line = (supplier: string, cents: number, on: string, reference: string | null = null) => ({
    designation: "Plaque BA13 standard",
    reference,
    unit: "u",
    quantityMilli: 1000,
    unitPriceCents: cents,
    supplier,
    on,
  });
  const asked = { designation: "plaque ba13 Standard", reference: null, unit: "u" };
  it("garde le dernier prix de chacun, le moins cher d'abord", () => {
    const paid = paidPrices([
      line("Point P", 900, "2026-10-01"),
      line("Cedeo", 850, "2026-11-01"),
      line("POINT P", 780, "2026-12-01"),
    ])(asked);
    expect(paid.map((p) => p.cents)).toEqual([780, 850]);
    expect(supplierFor({ supplier: "Autre", paid })).toBe("POINT P");
  });
  it("retrouve un article par sa référence, jamais dans une autre unité", () => {
    const find = paidPrices([line("Point P", 900, "2026-10-01", "BA13-250")]);
    expect(
      find({ designation: "Plaque de plâtre", reference: "ba13 250", unit: "u" }),
    ).toHaveLength(1);
    expect(find({ ...asked, unit: "m2" })).toEqual([]);
    expect(supplierFor({ supplier: "Cedeo", paid: [] })).toBe("Cedeo");
    expect(supplierFor({ supplier: null })).toBeNull();
  });
  it("ne compare pas deux conditionnements", () => {
    const paid = paidPrices([
      line("Point P", 900, "2026-10-01"),
      line("Cedeo", 90_000, "2026-12-01"),
    ])(asked);
    expect(paid).toHaveLength(1);
    expect(paid[0]?.supplier).toBe("Cedeo");
  });
});

describe("les trous de l'agenda", () => {
  const empty: PlanningFill = { free: [], open: 15, proposals: [], quotes: [] };
  it("dit où le chantier tient et prévient quand l'acompte manque", () => {
    const candidate = {
      chantierId: "a",
      title: "Chauffe-eau",
      client: "Fabre",
      town: "Antibes",
      postalCode: "06600",
      days: 1,
      totalCents: 148_000,
    };
    const text = agentFillText(
      {
        free: ["2027-01-18"],
        open: 15,
        proposals: [{ ...candidate, waitsDeposit: true, dates: ["2027-01-18"], near: "Antibes" }],
        quotes: [],
      },
      ref,
    );
    expect(text).toContain("[chantier:a]");
    expect(text).toContain("2027-01-18");
    expect(text).toContain("acompte pas encore reçu");
    expect(text).toContain("déjà à Antibes");
  });
  it("le dit quand tout est plein", () => {
    expect(agentFillText(empty, ref)).toContain("Aucun jour entièrement libre");
  });
});

describe("qui peut demander quoi", () => {
  const OWNER_ONLY = ["voir_tresorerie", "voir_rentabilite", "comparer_achats"];
  it("réserve l'argent de l'entreprise au patron", () => {
    const names = (position: "patron" | "chef" | "ouvrier") =>
      agentToolsFor(position).map((t) => t.name as string);
    expect(names("patron")).toEqual(expect.arrayContaining([...OWNER_ONLY, "remplir_agenda"]));
    for (const position of ["chef", "ouvrier"] as const) {
      for (const tool of OWNER_ONLY) expect(names(position)).not.toContain(tool);
    }
  });
  it("ne garde un solde que si l'artisan vient d'en parler", () => {
    expect(agentAskedFor("tresorerie", "J'ai 12 400 euros sur le compte")).toBe(true);
    expect(agentAskedFor("tresorerie", "L'URSSAF me prend 1 300 euros le 5")).toBe(true);
    expect(agentAskedFor("tresorerie", "Quel temps fera-t-il demain ?")).toBe(false);
  });
});
