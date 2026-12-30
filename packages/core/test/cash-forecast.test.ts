/* eslint-disable @typescript-eslint/no-non-null-assertion */
import { describe, expect, it } from "vitest";
import {
  type CashFacts,
  cashCostDates,
  cashDrafts,
  cashForecast,
  cashInputError,
  cashMonthlyCents,
  cashNowCents,
  newCashDraft,
  parseCashBalance,
  parseCashFacts,
  readCashDrafts,
} from "../src/cash-forecast";

const today = "2027-01-04";
const facts = (over: Partial<CashFacts> = {}): CashFacts => ({
  included: true,
  balance: { cents: 500_000, on: today },
  costs: [],
  receivedCents: 0,
  paidCents: 0,
  due: [],
  signed: [],
  bills: [],
  quotes: [],
  ...over,
});
const due = (over = {}) => ({
  chantierId: "c1",
  title: "Salle de bain",
  client: "Camille",
  tranche: "solde" as const,
  cents: 120_000,
  since: "2027-01-02",
  dueOn: null,
  ...over,
});

describe("cashForecast", () => {
  it("ne devine rien sans solde", () => {
    expect(cashForecast(facts({ balance: null }), today)).toBeNull();
  });

  it("retire les charges tombées depuis le jour du solde", () => {
    const f = facts({
      balance: { cents: 1_000_000, on: "2026-12-20" },
      costs: [
        { label: "Salaires", cents: 600_000, rhythm: "mois", on: "2026-12-28" },
        { label: "Loyer", cents: 80_000, rhythm: "mois", on: "2027-01-05" },
      ],
    });
    expect(cashNowCents(f, "2026-12-27")).toBe(1_000_000);
    expect(cashNowCents(f, "2026-12-28")).toBe(400_000);
    expect(cashForecast(f, "2026-12-29")!.startCents).toBe(400_000);
    // Le jour où les salaires partent ne repousse pas l'alerte.
    expect(cashForecast(f, "2026-12-27")!.shortOn).toBe("2027-01-28");
    expect(cashForecast(f, "2026-12-29")!.shortOn).toBe("2027-01-28");
    expect(cashDrafts(f, "2026-12-29").balance).toBe("4000");
  });

  it("met de côté une vieille facture fournisseur jamais marquée payée", () => {
    const f = cashForecast(
      facts({
        bills: [
          { id: "a", supplier: "Point P", cents: 90_000, dueOn: null, issuedOn: "2026-08-01" },
          { id: "b", supplier: "Rexel", cents: 20_000, dueOn: null, issuedOn: "2026-12-20" },
        ],
      }),
      today,
    )!;
    expect(f.oldBillsCents).toBe(90_000);
    expect(f.moves.map((m) => [m.label, m.on])).toEqual([["Rexel", "2027-01-19"]]);
  });

  it("reprend ce qui a bougé depuis le jour du solde", () => {
    const f = cashForecast(facts({ receivedCents: 100_000, paidCents: 30_000 }), today)!;
    expect(f.startCents).toBe(570_000);
    expect(f.days).toHaveLength(91);
    expect(f.until).toBe("2027-04-04");
    expect(f.endCents).toBe(570_000);
    expect(f.tone).toBe("bon");
  });

  it("compte les charges chaque mois et trouve le premier jour sous zéro", () => {
    const f = cashForecast(
      facts({ costs: [{ label: "Salaires", cents: 300_000, rhythm: "mois", on: "2027-01-31" }] }),
      today,
    )!;
    expect(f.moves.map((m) => m.on)).toEqual(["2027-01-31", "2027-02-28", "2027-03-31"]);
    expect(f.shortOn).toBe("2027-02-28");
    expect(f.tone).toBe("manque");
    expect(f.low).toEqual({ on: "2027-03-31", cents: -400_000 });
    expect(f.outCents).toBe(900_000);
  });

  it("dit que c'est tendu sous un mois de charges", () => {
    const f = cashForecast(
      facts({ costs: [{ label: "Loyer", cents: 150_000, rhythm: "mois", on: "2027-01-10" }] }),
      today,
    )!;
    expect(f.low.cents).toBe(50_000);
    expect(f.tone).toBe("tendu");
  });

  it("compte un paiement avec dix jours, un retard une semaine plus tard", () => {
    const f = cashForecast(
      facts({ due: [due(), due({ client: "Nicolas", since: "2026-12-10", cents: 80_000 })] }),
      today,
    )!;
    expect(f.moves.map((m) => [m.on, m.late])).toEqual([
      ["2027-01-11", true],
      ["2027-01-12", false],
    ]);
    expect(f.advice[0]).toMatchObject({ kind: "relancer", chantierId: "c1", cents: 80_000 });
    expect(f.advice[0]!.text).toMatch(/Nicolas.*en retard de 15 jours/);
  });

  it("ne compte ni un vieil impayé, ni un chantier sans date, ni un devis en attente", () => {
    const f = cashForecast(
      facts({
        due: [due({ since: "2026-08-01" })],
        signed: [
          {
            chantierId: "c2",
            title: "Cuisine",
            client: "Inès",
            startOn: null,
            endOn: null,
            startCents: 100_000,
            balanceCents: 200_000,
            finished: false,
          },
        ],
        quotes: [{ chantierId: "c3", title: "Façade", client: null, cents: 900_000 }],
      }),
      today,
    )!;
    expect(f.moves).toEqual([]);
    expect([f.oldCents, f.undatedCents, f.waitingCents]).toEqual([120_000, 300_000, 900_000]);
    expect(f.advice.map((a) => a.kind)).toEqual(["vieux", "dater"]);
  });

  it("étale le démarrage et le solde d'un chantier daté", () => {
    const chantier = {
      chantierId: "c2",
      title: "Cuisine",
      client: "Inès",
      startOn: "2027-01-18",
      endOn: "2027-01-22",
      startCents: 100_000,
      balanceCents: 200_000,
      finished: false,
    };
    const f = cashForecast(facts({ signed: [chantier] }), today)!;
    expect(f.moves.map((m) => [m.on, m.cents, m.label])).toEqual([
      ["2027-01-28", 100_000, "Paiement au démarrage, Inès"],
      ["2027-02-01", 200_000, "Solde, Inès"],
    ]);
    // Fini sans réception : le solde attend un geste.
    const done = cashForecast(
      facts({ signed: [{ ...chantier, startCents: 0, finished: true }] }),
      today,
    )!;
    expect(done.advice[0]?.kind).toBe("receptionner");
    expect(done.moves[0]?.on).toBe("2027-01-21");
  });

  it("paie demain une facture en retard et propose de l'étaler si ça coince", () => {
    const f = cashForecast(
      facts({
        balance: { cents: 100_000, on: "2026-11-20" },
        bills: [
          { id: "a", supplier: "Point P", cents: 180_000, dueOn: "2026-12-31", issuedOn: null },
          { id: "b", supplier: "Rexel", cents: 20_000, dueOn: null, issuedOn: today },
        ],
      }),
      today,
    )!;
    expect(f.moves.map((m) => [m.on, m.late])).toEqual([
      ["2027-01-05", true],
      ["2027-02-03", false],
    ]);
    expect(f.shortOn).toBe("2027-01-05");
    expect(f.stale).toBe(true);
    expect(f.advice[0]).toMatchObject({ kind: "etaler", cents: 180_000 });
  });

  it("fait sortir l'argent avant de le faire rentrer le même jour", () => {
    const f = cashForecast(
      facts({
        due: [due({ dueOn: "2027-01-20" })],
        costs: [{ label: "TVA", cents: 90_000, rhythm: "une_fois", on: "2027-01-20" }],
      }),
      today,
    )!;
    expect(f.moves.map((m) => m.cents)).toEqual([-90_000, 120_000]);
  });
});

describe("charges", () => {
  it("garde le dernier jour des mois courts et saute ce qui est passé", () => {
    const cost = { label: "TVA", cents: 1, rhythm: "trimestre" as const, on: "2026-08-31" };
    expect(cashCostDates(cost, today, "2027-06-30")).toEqual(["2027-02-28", "2027-05-31"]);
    expect(cashCostDates({ ...cost, rhythm: "une_fois" }, today, "2027-06-30")).toEqual([]);
  });

  it("ramène au mois sans les dépenses uniques", () => {
    expect(
      cashMonthlyCents([
        { label: "a", cents: 10_000, rhythm: "mois", on: today },
        { label: "b", cents: 30_000, rhythm: "trimestre", on: today },
        { label: "c", cents: 120_000, rhythm: "an", on: today },
        { label: "d", cents: 99_000, rhythm: "une_fois", on: today },
      ]),
    ).toBe(30_000);
  });

  it("refuse une saisie fausse", () => {
    const cost = { label: "Loyer", cents: 100, rhythm: "mois" as const, on: today };
    expect(cashInputError(-20_000, [cost])).toBeNull();
    expect(cashInputError(1.5, [])).toBe("solde");
    expect(cashInputError(0, [{ ...cost, label: " " }])).toBe("libelle");
    expect(cashInputError(0, [{ ...cost, cents: 0 }])).toBe("montant");
    expect(cashInputError(0, [{ ...cost, on: "demain" }])).toBe("date");
  });
});

describe("parseCashFacts", () => {
  it("lit la base et écarte ce qui ne va pas", () => {
    expect(parseCashFacts({})).toBeNull();
    const f = parseCashFacts({
      inclus: true,
      solde_cents: "420000",
      solde_le: "2027-01-02",
      charges: [
        { libelle: "Loyer", montant_cents: 80000, rythme: "mois", le: "2027-01-05" },
        { libelle: "Vide", montant_cents: 0, rythme: "mois", le: "2027-01-05" },
      ],
      a_encaisser: [
        {
          chantier_id: "c1",
          chantier: "Bain",
          tranche: "acompte",
          montant_cents: 5000,
          depuis: "2027-01-01T10:00:00Z",
        },
        { tranche: "inconnue", montant_cents: 5000 },
      ],
      signes: [{ chantier_id: "c2", chantier: "Cuisine", solde_cents: -40, termine: false }],
      fournisseurs: [{ id: "e", fournisseur: null, montant_cents: 100, echeance: null }],
      devis: null,
    })!;
    expect(f.balance).toEqual({ cents: 420_000, on: "2027-01-02" });
    expect(f.costs).toHaveLength(1);
    expect(f.due).toEqual([
      {
        chantierId: "c1",
        title: "Bain",
        client: null,
        tranche: "acompte",
        cents: 5000,
        since: "2027-01-01",
        dueOn: null,
      },
    ]);
    expect(f.signed[0]?.balanceCents).toBe(0);
    expect(f.bills[0]?.supplier).toBe("Fournisseur");
  });
});

describe("saisie du solde et des charges", () => {
  it("lit un compte à découvert, avec un tiret ou un vrai moins", () => {
    expect(parseCashBalance("4 200")).toBe(420_000);
    expect(parseCashBalance("-350,50")).toBe(-35_050);
    expect(parseCashBalance(" − 350 ")).toBe(-35_000);
    expect(parseCashBalance("beaucoup")).toBeNull();
    expect(parseCashBalance("")).toBeNull();
  });

  it("propose le solde connu, corrigé de ce qui a bougé depuis", () => {
    const { balance, costs } = cashDrafts(
      facts({
        receivedCents: 100_000,
        paidCents: 40_050,
        costs: [{ label: "Loyer", cents: 85_000, rhythm: "mois", on: "2027-01-05" }],
      }),
      today,
    );
    expect(parseCashBalance(balance)).toBe(559_950);
    expect(costs).toEqual([
      { key: 0, label: "Loyer", amount: "850", rhythm: "mois", on: "2027-01-05" },
    ]);
    expect(cashDrafts(facts({ balance: null }), today).balance).toBe("");
  });

  it("ajoute une charge au 5 du mois suivant, avec un numéro jamais pris", () => {
    const first = newCashDraft([], "2026-12-30", "Loyer");
    expect(first).toEqual({ key: 0, label: "Loyer", amount: "", rhythm: "mois", on: "2027-01-05" });
    expect(newCashDraft([{ ...first, key: 4 }], today).key).toBe(5);
  });

  it("oublie une charge laissée sans montant et refuse une saisie illisible", () => {
    const draft = newCashDraft([], today, "Loyer");
    expect(readCashDrafts("4 200", [draft])).toEqual({ balanceCents: 420_000, costs: [] });
    expect(readCashDrafts("", [draft])).toEqual({ error: "solde" });
    expect(readCashDrafts("4 200", [{ ...draft, amount: "abc" }])).toEqual({ error: "montant" });
    expect(readCashDrafts("4 200", [{ ...draft, amount: "850", label: " " }])).toEqual({
      error: "libelle",
    });
    expect(readCashDrafts("4 200", [{ ...draft, amount: "850", on: "" }])).toEqual({
      error: "date",
    });
    expect(readCashDrafts("-50", [{ ...draft, amount: "850,5" }])).toEqual({
      balanceCents: -5_000,
      costs: [{ label: "Loyer", cents: 85_050, rhythm: "mois", on: "2027-02-05" }],
    });
  });
});
