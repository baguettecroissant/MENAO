import { describe, expect, it } from "vitest";
import {
  agentAnswer,
  agentCompanyText,
  agentPriceText,
  agentProfitText,
  agentRefs,
  agentTenderLine,
  agentTenderList,
  agentTenderText,
  agentToolsFor,
  isAgentRead,
  withoutAgentRefs,
  type AgentCompany,
  type AgentTender,
  type AgentTenderLine,
} from "../src";

// Dimanche 27 décembre 2026, 8 h 05 à Paris.
const now = new Date("2026-12-27T07:05:00Z");
const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");

const tender = (over: Partial<AgentTender> = {}): AgentTender => ({
  id: "00000000-0000-4000-8000-0000000000a4",
  name: "École Jean Moulin",
  client: "Atelier Riva",
  dueOn: "2026-12-30",
  status: "en_cours",
  vatRateBp: 2000,
  ...over,
});
const post = (over: Partial<AgentTenderLine> = {}): AgentTenderLine => ({
  kind: "poste",
  lot: "1",
  code: "1.1",
  designation: "Dépose de cloison",
  unit: "m2",
  quantityMilli: 10_000,
  architectQuantityMilli: 10_000,
  unitPriceHtCents: 2_000,
  ...over,
});
const lines: AgentTenderLine[] = [
  post({ kind: "titre", code: "1", designation: "Démolition", quantityMilli: null }),
  post(),
  post({ code: "1.2", designation: "Évacuation", unit: "forfait", unitPriceHtCents: null }),
  post({ kind: "titre", lot: "2", code: "2", designation: "Carrelage", quantityMilli: null }),
  post({
    lot: "2",
    code: "2.1",
    designation: "Carrelage sol",
    quantityMilli: 40_500,
    unitPriceHtCents: 6_000,
  }),
  post({ kind: "titre", lot: "2", code: "2.2", designation: "Option : plinthes" }),
  post({ lot: "2", code: "2.2.1", designation: "Plinthes", unit: "ml", unitPriceHtCents: 1_500 }),
];

describe("appels d'offres dits à l'artisan (F-429)", () => {
  it("dit le suivi et les jours qui restent", () => {
    const refs = agentRefs();
    expect(agentTenderLine(tender(), refs, now)).toBe(
      "- [O-00a4] École Jean Moulin | Atelier Riva | à rendre | remise mercredi 30 décembre (dans 3 jours)",
    );
    expect(agentTenderLine(tender({ dueOn: "2026-12-27" }), refs, now)).toContain("(aujourd'hui)");
    expect(agentTenderLine(tender({ dueOn: "2026-12-20" }), refs, now)).toContain("(date passée)");
    expect(agentTenderLine(tender({ dueOn: null }), refs, now)).toContain("sans date de remise");
    expect(agentTenderLine(tender({ status: "envoye", dueOn: null }), refs, now)).toBe(
      "- [O-00a4] École Jean Moulin | Atelier Riva | envoyé, réponse attendue",
    );
  });

  it("range la remise la plus proche d'abord", () => {
    const list = agentTenderList(
      [
        tender({ id: "00000000-0000-4000-8000-0000000000b1", name: "Loin", dueOn: "2027-02-01" }),
        tender({ id: "00000000-0000-4000-8000-0000000000b2", name: "Perdu", status: "perdu" }),
        tender({ name: "Proche" }),
      ],
      agentRefs(),
      now,
    );
    expect(list.map((l) => /\] (\p{L}+)/u.exec(l)?.[1])).toEqual(["Proche", "Loin", "Perdu"]);
  });

  it("un dossier : totaux de l'écran, options à part, postes sans prix", () => {
    const text = plain(
      agentTenderText({
        tender: tender(),
        lines,
        documents: ["CCTP.pdf"],
        found: null,
        refs: agentRefs(),
        now,
      }),
    );
    expect(text).toContain("3 postes chiffrés sur 4. Offre de base : 2 630 € HT, 3 156 € TTC.");
    expect(text).toContain("Options et variantes, hors du total : 1 poste, 150 € HT.");
    expect(text).toContain("Pièces du dossier : CCTP.pdf.");
    expect(text).toContain("- 1 Démolition : 1 sur 2 chiffrés, 200 € HT");
    expect(text).toContain("- 2 Carrelage : 2 sur 2 chiffrés, 2 430 € HT");
    expect(text).toContain("Postes sans prix ou sans quantité\n- 1.2 Évacuation | lot 1 |");
    expect(text).toContain(
      "Postes les plus lourds\n- 2.1 Carrelage sol | lot 2 | 40,5 m² | 60 € HT par m² | 2 430 € HT en tout",
    );
  });

  it("retrouve un poste, et dit quand il n'y en a pas", () => {
    const of = (found: AgentTenderLine[]) =>
      plain(
        agentTenderText({ tender: tender(), lines, documents: [], found, refs: agentRefs(), now }),
      );
    const said = of(lines.slice(-1));
    expect(said).toContain("Postes trouvés\n- 2.2.1 Plinthes | lot 2 | 10 ml | 15 € HT par ml");
    expect(said).toContain("| en option");
    expect(said).not.toContain("Postes les plus lourds");
    expect(of([])).toContain("Aucun poste avec ces mots.");
    expect(
      agentTenderText({
        tender: tender(),
        lines: [],
        documents: [],
        found: null,
        refs: agentRefs(),
        now,
      }),
    ).toContain("Aucun poste : le bordereau n'est pas encore importé.");
  });
});

describe("prix dits à l'artisan (F-429)", () => {
  const price = {
    designation: "Pose de carrelage sol",
    unit: "m2",
    unitPriceCents: 5_850,
    hours: 0.8,
    origin: "bibliothèque de l'artisan",
  };

  it("calcule le montant et le temps pour la quantité donnée", () => {
    const text = plain(
      agentPriceText({ prices: [price], supplies: [], quantityMilli: 25_000, noHourPrice: false }),
    );
    expect(text).toBe(
      "Prix de vente HT\n- Pose de carrelage sol | 58,50 € HT par m² | 0,8 h de travail par m² | pour 25 m² : 1 462,50 € HT et 20 h | bibliothèque de l'artisan",
    );
  });

  it("un forfait ne se multiplie pas", () => {
    const text = agentPriceText({
      prices: [{ ...price, unit: "forfait" }],
      supplies: [],
      quantityMilli: 25_000,
      noHourPrice: false,
    });
    expect(text).not.toContain("pour 25");
  });

  it("dit ce qui manque plutôt que d'inventer", () => {
    const text = agentPriceText({
      prices: [{ ...price, unitPriceCents: null, hours: null }],
      supplies: [
        { designation: "Colle C2", unit: "kg", priceCents: null, origin: "prix public constaté" },
      ],
      quantityMilli: 25_000,
      noHourPrice: true,
    });
    expect(text).toContain("sans prix de vente | bibliothèque de l'artisan");
    expect(text).toContain("Colle C2 | prix inconnu");
    expect(text).toContain("n'a pas donné son prix de l'heure");
    expect(
      agentPriceText({ prices: [], supplies: [], quantityMilli: null, noHourPrice: false }),
    ).toBe("Aucun ouvrage trouvé avec ces mots.");
  });
});

describe("rentabilité dite à l'artisan (F-429)", () => {
  const row = {
    signedHtCents: 1_000_000,
    expensesHtCents: 350_000,
    expenseCount: 4,
    plannedPurchasesCents: 300_000,
  };
  it("marge avant ses heures, et écart avec les achats prévus", () => {
    expect(plain(agentProfitText(row) ?? "")).toBe(
      "10 000 € HT signés, 3 500 € HT de dépenses, marge 6 500 € HT (65 %), avant ses heures de travail ; achats au-dessus du prévu de 500 €",
    );
    expect(agentProfitText({ ...row, expenseCount: 0 })).toBeNull();
  });
});

describe("dossier de l'entreprise (F-429)", () => {
  const company: AgentCompany = {
    name: "Ferrand Climatisation",
    legalName: "SARL FERRAND",
    siret: "12345678900011",
    address: "11 chemin des Artisans, 13400 Aubagne",
    vatNumber: null,
    experienceYears: 14,
    trades: ["Climaticien", "Plaquiste"],
    zone: { mode: "rayon", base: "Aubagne", radiusKm: 35, communes: [], territories: [] },
    jobRange: { minCents: 0, maxCents: null },
    depositPercent: 30,
    pricing: { hourPriceCents: 5_800, hourCostCents: null, supplyCoefBp: 13_000 },
    setup: { logo: false, presentation: true, photos: 1, onlinePayments: true },
    documents: [
      {
        type: "decennale",
        status: "valide",
        endsOn: "2027-01-10",
        insurer: "Mutuelle Azur",
        number: "D-42",
        refusal: null,
      },
      {
        type: "rc_pro",
        status: "valide",
        endsOn: "2026-12-01",
        insurer: null,
        number: null,
        refusal: null,
      },
      {
        type: "kbis",
        status: "refuse",
        endsOn: null,
        insurer: null,
        number: null,
        refusal: "document trop ancien",
      },
    ],
    team: {
      seats: 3,
      used: 2,
      members: [{ name: "Léa Roux", role: "chef", pending: true, suspended: false }],
    },
    usage: { requests: 4, requestLimit: 15, trades: 2, tradeLimit: null },
  };

  it("papiers, échéances, zone, tarifs et équipe", () => {
    const text = plain(agentCompanyText(company, now));
    expect(text).toContain(
      "Entreprise : Ferrand Climatisation, raison sociale SARL FERRAND, SIRET 12345678900011",
    );
    expect(text).toContain(
      "- Assurance décennale | en règle | Mutuelle Azur | contrat n° D-42 | valable jusqu'au dimanche 10 janvier (dans 14 jours)",
    );
    expect(text).toContain(
      "- Assurance RC professionnelle | à renouveler | échéance passée depuis le mardi 1er décembre",
    );
    expect(text).toContain("- Kbis | refus, à redéposer | motif : document trop ancien");
    expect(text).toContain("Zone d'intervention : rayon de 35 km depuis Aubagne.");
    expect(text).toContain(
      "Tarifs : heure vendue 58 € HT, coefficient sur les fournitures 1,3, acompte habituel 30 %.",
    );
    expect(text).toContain("Demandes reçues ce mois-ci : 4 sur 15.");
    expect(text).toContain(
      "Équipe : 2 comptes utilisés sur 3, le patron compris\n- Léa Roux | chef d'équipe | invitation envoyée",
    );
    expect(text).toContain("Réglages : AUCUN LOGO");
    expect(text).toContain("paiement en ligne activé ; présentation écrite sur sa fiche ; 1 photo");
    expect(text).not.toContain("Travaux acceptés");
  });

  it("zone par territoire, et ce qui n'est pas réglé", () => {
    const zone = (over: Partial<AgentCompany["zone"]>) =>
      agentCompanyText({ ...company, zone: { ...company.zone, ...over } }, now);
    expect(zone({ mode: "france" })).toContain("intervention : toute la France.");
    expect(zone({ mode: "departements", territories: ["06", "83"] })).toContain(
      "intervention : Alpes-Maritimes",
    );
    expect(zone({ mode: null })).toContain("intervention : non réglée.");
  });
});

describe("droits et écrans (F-429)", () => {
  it("les prix, les appels d'offres et le dossier restent au patron", () => {
    const names = (place: "patron" | "chef" | "ouvrier") =>
      agentToolsFor(place).map((t) => t.name as string);
    for (const name of ["voir_appels_offres", "trouver_prix", "voir_entreprise"] as const) {
      expect(names("patron")).toContain(name);
      expect(names("chef")).not.toContain(name);
      expect(names("ouvrier")).not.toContain(name);
      expect(isAgentRead(name)).toBe(true);
    }
  });

  it("ouvre le dossier cité et ne montre jamais son repère", () => {
    const refs = agentRefs();
    const ref = refs.ref("appel_offres", tender().id);
    expect(withoutAgentRefs(`École Jean Moulin (${ref}) est à rendre.`)).toBe(
      "École Jean Moulin est à rendre.",
    );
    const answer = agentAnswer(
      { texte: "Il reste un poste.", ouvrir: [{ ecran: "appel_offres", repere: ref }] },
      refs,
      () => "École Jean Moulin",
    );
    expect(answer).toMatchObject({
      ok: true,
      result: {
        ouvrir: [{ ecran: "appel_offres", id: tender().id, titre: "École Jean Moulin" }],
      },
    });
  });
});
