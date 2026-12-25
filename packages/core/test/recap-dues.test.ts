import { describe, expect, it } from "vitest";
import {
  RECAP_DUES_LONG,
  RECAP_DUES_SHORT,
  readRecapDues,
  recapDuesSentence,
  recapDuesToday,
  recapEuros,
  splitRecapDues,
  type RecapDue,
} from "../src/recap-dues";

/** Les espaces insécables du format monétaire français, ramenées à des espaces simples. */
const plain = (value: string | null) => (value ?? "").replace(/[\u00a0\u202f]/g, " ");

// Mercredi 16 décembre 2026.
const TODAY = "2026-12-16";
const due = (supplier: string, amountCents: number, dueOn: string): RecapDue => ({
  supplier,
  amountCents,
  dueOn,
});

describe("échéances fournisseurs du récapitulatif du soir (F-303, ADR 0496)", () => {
  it("jour de référence : à l'heure de Paris", () => {
    // 23 h 30 à Paris le 16 décembre (22 h 30 UTC) : encore le 16.
    expect(recapDuesToday(new Date("2026-12-16T22:30:00Z"))).toBe("2026-12-16");
    // 0 h 30 à Paris le 17 décembre (23 h 30 UTC le 16) : déjà le 17.
    expect(recapDuesToday(new Date("2026-12-16T23:30:00Z"))).toBe("2026-12-17");
    // Heure d'été : 0 h 30 à Paris le 1er juillet (22 h 30 UTC le 30 juin).
    expect(recapDuesToday(new Date("2027-06-30T22:30:00Z"))).toBe("2027-07-01");
  });

  it("tri : en retard avant aujourd'hui, à payer d'aujourd'hui à dans 7 jours, rien au-delà", () => {
    const split = splitRecapDues(
      [
        due("Dans 8 jours", 100, "2026-12-24"),
        due("Dans 7 jours", 100, "2026-12-23"),
        due("Aujourd'hui", 100, "2026-12-16"),
        due("Hier", 100, "2026-12-15"),
        due("Il y a un mois", 100, "2026-11-16"),
        due("Vendredi", 100, "2026-12-18"),
      ],
      TODAY,
    );
    expect(split.week.map((d) => d.supplier)).toEqual(["Aujourd'hui", "Vendredi", "Dans 7 jours"]);
    // En retard : la plus ancienne d'abord.
    expect(split.late.map((d) => d.supplier)).toEqual(["Il y a un mois", "Hier"]);
  });

  it("tri : la fenêtre passe les fins de mois et d'année", () => {
    const split = splitRecapDues(
      [due("Janvier", 100, "2027-01-04"), due("Trop loin", 100, "2027-01-05")],
      "2026-12-28",
    );
    expect(split.week.map((d) => d.supplier)).toEqual(["Janvier"]);
    expect(split.late).toEqual([]);
  });

  it("tri : une ligne incomplète ou fausse est ignorée", () => {
    const split = splitRecapDues(
      [
        due("", 100, "2026-12-18"),
        due("Montant à virgule", 10.5, "2026-12-18"),
        due("Montant négatif", -1, "2026-12-18"),
        due("Date fausse", 100, "18/12/2026"),
        due("Bonne", 100, "2026-12-18"),
      ],
      TODAY,
    );
    expect(split.week.map((d) => d.supplier)).toEqual(["Bonne"]);
  });

  it("montants : des centimes entiers aux euros", () => {
    expect(plain(recapEuros(128460))).toBe("1 284,60 €");
    expect(plain(recapEuros(18600))).toBe("186,00 €");
    expect(plain(recapEuros(5))).toBe("0,05 €");
  });

  it("lecture de la notification : le jour de référence est la veille du jour visé", () => {
    const dues = readRecapDues({
      jour: "2026-12-17",
      echeances: [
        { fournisseur: "Point P", montant_cents: 128460, echeance: "2026-12-18" },
        { fournisseur: "Kiloutou", montant_cents: 18600, echeance: "2026-12-10" },
        { fournisseur: "Sans montant", echeance: "2026-12-18" },
        "n'importe quoi",
      ],
      a_verifier: 2,
    });
    expect(dues).toEqual({
      today: TODAY,
      week: [due("Point P", 128460, "2026-12-18")],
      late: [due("Kiloutou", 18600, "2026-12-10")],
      weekTotal: 1,
      lateTotal: 1,
      toCheck: 2,
    });
  });

  it("lecture : les totaux de la base l'emportent quand la liste est coupée", () => {
    const dues = readRecapDues({
      jour: "2026-12-17",
      echeances: [{ fournisseur: "Point P", montant_cents: 100, echeance: "2026-12-18" }],
      echeances_semaine: 14,
      echeances_retard: 3,
    });
    expect(dues?.weekTotal).toBe(14);
    // Aucune ligne en retard reçue : le total seul ne suffit pas à écrire une phrase.
    expect(dues?.lateTotal).toBe(0);
  });

  it("cas vide : rien à dire, le récapitulatif reste celui d'avant", () => {
    expect(readRecapDues({})).toBeNull();
    expect(readRecapDues({ jour: "2026-12-17", evenements: [] })).toBeNull();
    expect(readRecapDues({ jour: "2026-12-17", echeances: [], a_verifier: 0 })).toBeNull();
    expect(readRecapDues({ jour: "2026-12-17", echeances: "non", a_verifier: "2" })).toBeNull();
    // Une échéance au-delà de la fenêtre ne compte pas.
    expect(
      readRecapDues({
        jour: "2026-12-17",
        echeances: [{ fournisseur: "Loin", montant_cents: 100, echeance: "2027-02-01" }],
      }),
    ).toBeNull();
    expect(recapDuesSentence(null)).toBeNull();
  });

  it("phrase : le texte de la maquette", () => {
    const dues = readRecapDues({
      jour: "2026-12-17",
      echeances: [
        { fournisseur: "Point P", montant_cents: 128460, echeance: "2026-12-18" },
        { fournisseur: "Kiloutou", montant_cents: 18600, echeance: "2026-12-10" },
      ],
    });
    expect(plain(recapDuesSentence(dues))).toBe(
      "À payer cette semaine : Point P, 1 284,60 €, vendredi. En retard : Kiloutou, 186,00 €.",
    );
  });

  it("phrase : aujourd'hui, demain, jour de la semaine, date entière à 7 jours", () => {
    const dues = readRecapDues({
      jour: "2026-12-17",
      echeances: [
        { fournisseur: "A", montant_cents: 100, echeance: "2026-12-16" },
        { fournisseur: "B", montant_cents: 100, echeance: "2026-12-17" },
        { fournisseur: "C", montant_cents: 100, echeance: "2026-12-22" },
        { fournisseur: "D", montant_cents: 100, echeance: "2026-12-23" },
      ],
    });
    expect(plain(recapDuesSentence(dues, 4))).toBe(
      "À payer cette semaine : A, 1,00 €, aujourd'hui ; B, 1,00 €, demain ; C, 1,00 €, mardi ; D, 1,00 €, mercredi 23 décembre.",
    );
    // Premier du mois : « 1er », pas « 1 » (F-377).
    const january = readRecapDues({
      jour: "2026-12-26",
      echeances: [{ fournisseur: "D", montant_cents: 100, echeance: "2027-01-01" }],
    });
    expect(plain(recapDuesSentence(january, 4))).toBe(
      "À payer cette semaine : D, 1,00 €, vendredi 1er janvier.",
    );
  });

  it("phrase : plafond des fournisseurs cités, puis « et n autres »", () => {
    const echeances = [
      ...["A", "B", "C", "D"].map((fournisseur) => ({
        fournisseur,
        montant_cents: 1000,
        echeance: "2026-12-18",
      })),
      ...["X", "Y", "Z"].map((fournisseur) => ({
        fournisseur,
        montant_cents: 2000,
        echeance: "2026-12-01",
      })),
    ];
    const dues = readRecapDues({ jour: "2026-12-17", echeances });
    expect(RECAP_DUES_SHORT).toBe(2);
    expect(plain(recapDuesSentence(dues))).toBe(
      "À payer cette semaine : A, 10,00 €, vendredi ; B, 10,00 €, vendredi et 2 autres. En retard : X, 20,00 € ; Y, 20,00 € et 1 autre.",
    );
    // Dans l'e-mail, la place ne manque pas : tout est cité.
    expect(plain(recapDuesSentence(dues, RECAP_DUES_LONG))).toBe(
      "À payer cette semaine : A, 10,00 €, vendredi ; B, 10,00 €, vendredi ; C, 10,00 €, vendredi ; D, 10,00 €, vendredi. En retard : X, 20,00 € ; Y, 20,00 € ; Z, 20,00 €.",
    );
    // Liste coupée par la base : le reste est compté d'après les totaux.
    const cut = readRecapDues({
      jour: "2026-12-17",
      echeances: echeances.slice(0, 2),
      echeances_semaine: 9,
    });
    expect(plain(recapDuesSentence(cut))).toBe(
      "À payer cette semaine : A, 10,00 €, vendredi ; B, 10,00 €, vendredi et 7 autres.",
    );
  });

  it("phrase : pièces à vérifier, au singulier et au pluriel, seules ou à la suite", () => {
    expect(recapDuesSentence(readRecapDues({ jour: "2026-12-17", a_verifier: 1 }))).toBe(
      "1 pièce à vérifier.",
    );
    expect(recapDuesSentence(readRecapDues({ jour: "2026-12-17", a_verifier: 3 }))).toBe(
      "3 pièces à vérifier.",
    );
    const dues = readRecapDues({
      jour: "2026-12-17",
      echeances: [{ fournisseur: "Kiloutou", montant_cents: 18600, echeance: "2026-12-10" }],
      a_verifier: 2,
    });
    expect(plain(recapDuesSentence(dues))).toBe(
      "En retard : Kiloutou, 186,00 €. 2 pièces à vérifier.",
    );
  });
});
