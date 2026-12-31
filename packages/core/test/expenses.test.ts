import { describe, expect, it } from "vitest";
import {
  EXPENSE_LINE_UNITS,
  EXPENSE_READING_MAX_UNION_FIELDS,
  expenseReadingJsonSchema,
  normalizeExpenseReading,
  parseExpenseChantierHint,
  type RawExpenseReading,
} from "../src/expense-reading";
import {
  defaultExpenseChantier,
  expenseChantierLabel,
  expenseChantierOption,
  expenseFormOrigin,
  expensePrefillValues,
  keepTypedValues,
  expenseStatus,
  expensesSummary,
  proposeExpenseChantier,
  shortChantierTitle,
  matchesExpenseFilter,
  matchesExpenseQuery,
  parseExpenseFilter,
} from "../src/expenses";
import { QUOTE_UNITS, formatEurosInput, parseEuros } from "../src/quote";

const today = "2026-10-25";

describe("statut d'une dépense", () => {
  it("payée dès qu'une date de paiement est indiquée, même après l'échéance", () => {
    expect(expenseStatus({ paid_on: "2026-10-30", due_on: "2026-10-01" }, today)).toBe("paye");
  });

  it("en retard le lendemain de l'échéance, à payer le jour même", () => {
    expect(expenseStatus({ paid_on: null, due_on: "2026-10-24" }, today)).toBe("en_retard");
    expect(expenseStatus({ paid_on: null, due_on: today }, today)).toBe("a_payer");
  });

  it("à payer sans échéance", () => {
    expect(expenseStatus({ paid_on: null, due_on: null }, today)).toBe("a_payer");
  });
});

describe("liste des dépenses", () => {
  const late = { paid_on: null, due_on: "2026-10-01" };
  const open = { paid_on: null, due_on: null };
  const paid = { paid_on: "2026-10-02", due_on: null };

  it("onglet inconnu : toutes", () => {
    expect(parseExpenseFilter("en_retard")).toBe("en_retard");
    expect(parseExpenseFilter("n'importe quoi")).toBe("toutes");
    expect(parseExpenseFilter(undefined)).toBe("toutes");
  });

  it("« À payer » montre aussi les dépenses en retard", () => {
    expect([late, open, paid].filter((e) => matchesExpenseFilter(e, "a_payer", today))).toEqual([
      late,
      open,
    ]);
    expect([late, open, paid].filter((e) => matchesExpenseFilter(e, "en_retard", today))).toEqual([
      late,
    ]);
    expect([late, open, paid].filter((e) => matchesExpenseFilter(e, "paye", today))).toEqual([
      paid,
    ]);
    expect([late, open, paid].filter((e) => matchesExpenseFilter(e, "toutes", today))).toHaveLength(
      3,
    );
  });

  it("recherche sans accents ni majuscules dans le titre, le fournisseur et le numéro", () => {
    const expense = {
      title: "Fournitures électriques",
      supplier_name: "Négoce Exemple",
      reference: "FA-2026-118",
    };
    expect(matchesExpenseQuery(expense, "ELECTRIQUES")).toBe(true);
    expect(matchesExpenseQuery(expense, "negoce fa-2026")).toBe(true);
    expect(matchesExpenseQuery(expense, "plomberie")).toBe(false);
    expect(matchesExpenseQuery(expense, "   ")).toBe(true);
    expect(
      matchesExpenseQuery({ ...expense, supplier_name: null, reference: null }, "négoce"),
    ).toBe(false);
  });

  it("reste à payer en TTC, dont la part en retard", () => {
    expect(
      expensesSummary(
        [
          { ...late, total_ttc_cents: 21_175 },
          { ...open, total_ttc_cents: 8_470 },
          { ...paid, total_ttc_cents: 52_635 },
        ],
        today,
      ),
    ).toEqual({ toPayCents: 29_645, toPayCount: 2, overdueCents: 21_175, overdueCount: 1 });
  });
});

const raw = (overrides: Partial<RawExpenseReading> = {}): RawExpenseReading => ({
  lisible: true,
  type_document: "facture",
  fournisseur: "  Négoce   Exemple ",
  numero: "FA-2026-118",
  date: "2026-10-12",
  echeance: "2026-11-11",
  total_ht: 435,
  total_tva: 91.35,
  total_ttc: 526.35,
  categorie: "materiaux",
  titre: "Tableau électrique et disjoncteurs",
  lignes: [
    {
      designation: "Tableau électrique 3 rangées",
      reference: "TAB-3R",
      quantite: 1,
      unite: "u",
      prix_unitaire_ht: 189.9,
      total_ht: 189.9,
    },
    {
      designation: " Disjoncteur 16 A ",
      reference: null,
      quantite: 12,
      unite: "u",
      prix_unitaire_ht: 20.425,
      total_ht: 245.1,
    },
  ],
  ...overrides,
});

describe("montant d'un champ", () => {
  it("centimes → « 435,00 », relu à l'identique", () => {
    expect(formatEurosInput(43_500)).toBe("435,00");
    expect(formatEurosInput(9_135)).toBe("91,35");
    expect(formatEurosInput(5)).toBe("0,05");
    for (const cents of [0, 1, 99, 116_160, 999_999_99]) {
      expect(parseEuros(formatEurosInput(cents))).toBe(cents);
    }
  });
});

describe("lecture d'une facture fournisseur", () => {
  it("schéma : tous les champs requis, unités des devis", () => {
    const schema = expenseReadingJsonSchema();
    expect(schema.required).toEqual(Object.keys(schema.properties));
    expect(schema.additionalProperties).toBe(false);
    expect([...EXPENSE_LINE_UNITS]).toEqual([...QUOTE_UNITS]);
  });

  it("champs pré-remplis en centimes, textes nettoyés", () => {
    const reading = normalizeExpenseReading(raw());
    expect(reading.warnings).toEqual([]);
    expect(reading.fields).toEqual({
      kind: "facture",
      supplierName: "Négoce Exemple",
      reference: "FA-2026-118",
      issuedOn: "2026-10-12",
      dueOn: "2026-11-11",
      totalHtCents: 43_500,
      totalTvaCents: 9_135,
      category: "materiaux",
      title: "Tableau électrique et disjoncteurs",
    });
    expect(reading.lines).toEqual([
      {
        designation: "Tableau électrique 3 rangées",
        reference: "TAB-3R",
        quantityMilli: 1000,
        unit: "u",
        unitPriceHtCents: 18_990,
        totalHtCents: 18_990,
      },
      {
        designation: "Disjoncteur 16 A",
        reference: null,
        quantityMilli: 12_000,
        unit: "u",
        unitPriceHtCents: 2_043,
        totalHtCents: 24_510,
      },
    ]);
  });

  it("ticket réglé (CB, espèces…) : « Déjà payée » cochée, payée le jour du ticket", () => {
    const ticket = normalizeExpenseReading(raw({ type_document: "ticket", paye: true }));
    expect(ticket.fields.paid).toBe(true);
    expect(ticket.fields.paidOn).toBe("2026-10-12");
    const undated = normalizeExpenseReading(raw({ paye: true, date: null }));
    expect(undated.fields.paid).toBe(true);
    expect(undated.fields.paidOn).toBeUndefined();
    for (const paye of [false, null, undefined]) {
      const reading = normalizeExpenseReading(raw({ paye }));
      expect(reading.fields.paid).toBeUndefined();
      expect(reading.fields.paidOn).toBeUndefined();
    }
  });

  it("pièce illisible ou autre document : rien n'est pré-rempli", () => {
    expect(normalizeExpenseReading(raw({ lisible: false }))).toEqual({
      fields: {},
      lines: [],
      warnings: ["illisible"],
    });
    expect(normalizeExpenseReading(raw({ type_document: "autre" }))).toEqual({
      fields: {},
      lines: [],
      warnings: ["autre_document"],
    });
  });

  it("montant manquant déduit des deux autres, jamais inventé", () => {
    const noTva = normalizeExpenseReading(raw({ total_tva: null }));
    expect(noTva.fields.totalTvaCents).toBe(9_135);
    expect(noTva.warnings).toEqual([]);
    const noHt = normalizeExpenseReading(raw({ total_ht: null }));
    expect(noHt.fields.totalHtCents).toBe(43_500);
    const ttcOnly = normalizeExpenseReading(raw({ total_ht: null, total_tva: null }));
    expect(ttcOnly.fields.totalHtCents).toBeUndefined();
    expect(ttcOnly.fields.totalTvaCents).toBeUndefined();
    expect(ttcOnly.warnings).toEqual(["montants_incomplets"]);
  });

  it("totaux qui ne tombent pas juste : alerte, valeurs lues gardées", () => {
    const reading = normalizeExpenseReading(raw({ total_ttc: 530 }));
    expect(reading.warnings).toEqual(["totaux_incoherents"]);
    expect(reading.fields.totalHtCents).toBe(43_500);
    // Un centime d'écart (arrondis du ticket) est accepté.
    expect(normalizeExpenseReading(raw({ total_ttc: 526.36 })).warnings).toEqual([]);
  });

  it("dates impossibles, échéance avant la facture et montants négatifs écartés", () => {
    const reading = normalizeExpenseReading(
      raw({ date: "2026-02-30", echeance: "2026-10-01", total_ht: -10, total_tva: null }),
    );
    expect(reading.fields.issuedOn).toBeUndefined();
    expect(reading.fields.dueOn).toBe("2026-10-01");
    expect(reading.fields.totalHtCents).toBeUndefined();
    const early = normalizeExpenseReading(raw({ echeance: "2026-10-01" }));
    expect(early.fields.dueOn).toBeUndefined();
  });

  it("ticket de caisse, catégorie et unité inconnues ignorées, lignes sans désignation retirées", () => {
    const reading = normalizeExpenseReading(
      raw({
        type_document: "ticket",
        categorie: "bureautique",
        lignes: [
          {
            designation: "  ",
            reference: null,
            quantite: 1,
            unite: "u",
            prix_unitaire_ht: 5,
            total_ht: 5,
          },
          {
            designation: "Gaine ICTA 20 mm",
            reference: null,
            quantite: 0,
            unite: "rouleau",
            prix_unitaire_ht: null,
            total_ht: 32.5,
          },
        ],
      }),
    );
    expect(reading.fields.kind).toBe("ticket");
    expect(reading.fields.category).toBeUndefined();
    expect(reading.lines).toEqual([
      {
        designation: "Gaine ICTA 20 mm",
        reference: null,
        quantityMilli: null,
        unit: null,
        unitPriceHtCents: null,
        totalHtCents: 3_250,
      },
    ]);
  });
});

describe("formulaire de dépense pré-rempli (F-269)", () => {
  it("champs lus en texte, « Déjà payée » cochée pour un ticket réglé", () => {
    const reading = normalizeExpenseReading(raw({ type_document: "ticket", paye: true }));
    expect(expensePrefillValues(reading.fields)).toEqual({
      title: "Tableau électrique et disjoncteurs",
      supplierName: "Négoce Exemple",
      reference: "FA-2026-118",
      kind: "ticket",
      category: "materiaux",
      issuedOn: "2026-10-12",
      dueOn: "2026-11-11",
      totalHt: "435,00",
      totalTva: "91,35",
      paid: true,
      paidOn: "2026-10-12",
    });
    const unpaid = expensePrefillValues(normalizeExpenseReading(raw()).fields);
    expect(unpaid.paid).toBeUndefined();
    expect(unpaid.paidOn).toBeUndefined();
  });

  it("origine : lue par l'IA quand la pièce a pré-rempli le formulaire", () => {
    expect(expenseFormOrigin(true)).toBe("lecture_ia");
    expect(expenseFormOrigin(false)).toBe("manuelle");
  });

  it("titre court : première phrase, coupée au mot avec « … »", () => {
    expect(shortChantierTitle("Cloison avec porte vitrée")).toBe("Cloison avec porte vitrée");
    expect(
      shortChantierTitle(
        "Création d'une chambre par une cloison en placo dans le séjour. Il faut aussi une porte.",
      ),
    ).toBe("Création d'une chambre par une cloison en…");
    expect(shortChantierTitle("Faux plafond : couloir et entrée, environ 10 m²")).toBe(
      "Faux plafond : couloir et entrée, environ…",
    );
    expect(shortChantierTitle("  Peinture\n du   salon. ")).toBe("Peinture du salon");
  });

  it("chantier proposé : titre court, client et ville", () => {
    expect(
      expenseChantierLabel({
        title: "Création d'une chambre par une cloison en placo dans le séjour",
        client_first_name: "Camille",
        client_last_name: "durand",
        ville_nom: "Nice",
      }),
    ).toBe("Création d'une chambre par une cloison en… · Camille D. · Nice");
    expect(expenseChantierLabel({ title: "Cloison", client_first_name: null, ville_nom: "" })).toBe(
      "Cloison",
    );
  });

  it("chantier d'office : celui demandé, sinon le chantier du jour, sinon à classer", () => {
    const options = [{ id: "a" }, { id: "b" }];
    expect(defaultExpenseChantier(options, "a", "b")).toBe("a");
    expect(defaultExpenseChantier(options, null, "b")).toBe("b");
    expect(defaultExpenseChantier(options, "inconnu", "b")).toBe("b");
    expect(defaultExpenseChantier(options, undefined, "z")).toBe("");
    expect(defaultExpenseChantier([], null, null)).toBe("");
  });
});

describe("chantier lu sur la pièce (F-301)", () => {
  it("référence, client et adresse de livraison nettoyés ; rien quand rien n'est lu", () => {
    const reading = normalizeExpenseReading(
      raw({
        reference_chantier: "  GARCIA ",
        client_chantier: null,
        adresse_livraison: "12  rue  de France, 06000 Nice",
      }),
    );
    expect(reading.chantierHint).toEqual({
      reference: "GARCIA",
      deliveryAddress: "12 rue de France, 06000 Nice",
    });
    expect(
      normalizeExpenseReading(
        raw({ reference_chantier: " ", client_chantier: null, adresse_livraison: null }),
      ).chantierHint,
    ).toBeUndefined();
  });

  it("réponse sans ces champs (enregistrée avant) : toujours valide, aucune proposition", () => {
    const reading = normalizeExpenseReading(raw());
    expect(reading.chantierHint).toBeUndefined();
    expect(reading.fields.supplierName).toBe("Négoce Exemple");
  });

  it("pièce illisible ou autre document : rien n'est retenu", () => {
    expect(
      normalizeExpenseReading(raw({ lisible: false, reference_chantier: "GARCIA" })).chantierHint,
    ).toBeUndefined();
    expect(
      normalizeExpenseReading(raw({ type_document: "autre", client_chantier: "Garcia" }))
        .chantierHint,
    ).toBeUndefined();
  });

  it("réponse de la fonction relue : textes seulement, rien d'inconnu", () => {
    expect(
      parseExpenseChantierHint({
        reference: " GARCIA ",
        clientName: 3,
        autre: "x",
        deliveryAddress: "",
      }),
    ).toEqual({ reference: "GARCIA" });
    expect(parseExpenseChantierHint({})).toBeUndefined();
    expect(parseExpenseChantierHint(null)).toBeUndefined();
    expect(parseExpenseChantierHint("GARCIA")).toBeUndefined();
  });

  it("schéma : les trois champs sont demandés au modèle", () => {
    const schema = expenseReadingJsonSchema();
    for (const key of ["reference_chantier", "client_chantier", "adresse_livraison"]) {
      expect(schema.required).toContain(key);
    }
  });

  it("schéma : 16 champs à type union au plus, sinon l'API refuse l'appel", () => {
    const unions = (node: unknown): number => {
      if (!node || typeof node !== "object") return 0;
      const record = node as Record<string, unknown>;
      const self = Array.isArray(record.type) || Array.isArray(record.anyOf) ? 1 : 0;
      return self + Object.values(record).reduce<number>((sum, value) => sum + unions(value), 0);
    };
    expect(unions(expenseReadingJsonSchema())).toBeLessThanOrEqual(
      EXPENSE_READING_MAX_UNION_FIELDS,
    );
  });
});

describe("proposeExpenseChantier (F-301)", () => {
  const chantiers = [
    {
      id: "garcia",
      title: "Rénovation du séjour",
      client_first_name: "Hélène",
      client_last_name: "Garcia",
      adresse: "12 rue de France",
      ville_nom: "Nice",
      code_postal: "06000",
      status: "en_cours",
    },
    {
      id: "pins",
      title: "Hall d'entrée",
      client_first_name: "SCI Les Pins",
      client_last_name: null,
      adresse: "3 avenue des Chênes",
      ville_nom: "Antibes",
      code_postal: "06600",
      status: "planifie",
    },
    {
      id: "roux",
      title: "Salle de bains",
      client_first_name: "Marc",
      client_last_name: "Le Roux",
      adresse: "8 chemin des Collines",
      ville_nom: "Nice",
      code_postal: "06200",
      status: "en_cours",
    },
  ];

  it("nom du client dans la référence, sans accents ni casse", () => {
    expect(
      proposeExpenseChantier({ reference: "GARCIA", deliveryAddress: "Nice" }, chantiers),
    ).toEqual({
      chantierId: "garcia",
      hint: { reference: "GARCIA", deliveryAddress: "Nice" },
    });
    expect(proposeExpenseChantier({ clientName: "Mme GARCÍA Hélène" }, chantiers)?.chantierId).toBe(
      "garcia",
    );
  });

  it("nom d'une société : tous ses mots, hors formes juridiques et articles", () => {
    expect(proposeExpenseChantier({ clientName: "sci les pins" }, chantiers)?.chantierId).toBe(
      "pins",
    );
    expect(
      proposeExpenseChantier({ reference: "Chantier PINS / lot 2" }, chantiers)?.chantierId,
    ).toBe("pins");
    // « Le Roux » : le mot qui compte est « Roux », en mot entier.
    expect(proposeExpenseChantier({ reference: "LE ROUX" }, chantiers)?.chantierId).toBe("roux");
    expect(proposeExpenseChantier({ reference: "ROUXEL" }, chantiers)).toBeNull();
  });

  it("adresse de livraison : la rue du chantier suffit, la ville seule non", () => {
    expect(
      proposeExpenseChantier({ deliveryAddress: "12 RUE DE FRANCE 06000 NICE" }, chantiers)
        ?.chantierId,
    ).toBe("garcia");
    expect(proposeExpenseChantier({ deliveryAddress: "Livraison à Nice" }, chantiers)).toBeNull();
    expect(proposeExpenseChantier({ deliveryAddress: "06600 Antibes" }, chantiers)).toBeNull();
  });

  it("deux chantiers possibles : la ville départage, sinon rien n'est proposé", () => {
    const twins = [
      ...chantiers,
      {
        id: "garcia-2",
        title: "Cuisine",
        client_first_name: "Hélène",
        client_last_name: "Garcia",
        adresse: "40 boulevard Wilson",
        ville_nom: "Antibes",
        code_postal: "06600",
        status: "en_cours",
      },
    ];
    expect(proposeExpenseChantier({ reference: "GARCIA" }, twins)).toBeNull();
    expect(
      proposeExpenseChantier({ reference: "GARCIA", deliveryAddress: "Antibes" }, twins)
        ?.chantierId,
    ).toBe("garcia-2");
  });

  it("chantiers terminés ou annulés écartés ; rien de lu, rien de proposé", () => {
    const closed = chantiers.map((c) => ({
      ...c,
      status: c.id === "garcia" ? "cloture" : "annule",
    }));
    expect(proposeExpenseChantier({ reference: "GARCIA" }, closed)).toBeNull();
    expect(proposeExpenseChantier(undefined, chantiers)).toBeNull();
    expect(proposeExpenseChantier({}, chantiers)).toBeNull();
    expect(proposeExpenseChantier({ reference: "CMD 4471" }, chantiers)).toBeNull();
    expect(proposeExpenseChantier({ reference: "GARCIA" }, [])).toBeNull();
  });

  it("un prénom seul ne suffit pas", () => {
    expect(proposeExpenseChantier({ clientName: "Hélène" }, chantiers)).toBeNull();
  });
});

describe("expenseChantierOption (F-301)", () => {
  it("libellé du choix et champs du rapprochement", () => {
    expect(
      expenseChantierOption({
        chantier_id: "c1",
        title: "Rénovation du séjour",
        client_first_name: "Hélène",
        client_last_name: "Garcia",
        ville_nom: "Nice",
        status: "en_cours",
      }),
    ).toEqual({
      id: "c1",
      label: "Rénovation du séjour · Hélène G. · Nice",
      title: "Rénovation du séjour",
      client_first_name: "Hélène",
      client_last_name: "Garcia",
      adresse: null,
      ville_nom: "Nice",
      code_postal: null,
      status: "en_cours",
    });
  });
});

describe("lecture d'un ticket pendant la saisie (F-491)", () => {
  const read = { title: "Tuyaux", totalHt: "50,00", issuedOn: "2026-12-03", paid: true };
  it("remplit les champs vides et ceux préremplis, jamais ce que l'artisan a écrit", () => {
    const current = { title: "Mes tuyaux", totalHt: "", issuedOn: "2026-12-31", paid: false };
    expect(keepTypedValues(current, read, { issuedOn: "2026-12-31" })).toEqual({
      totalHt: "50,00",
      issuedOn: "2026-12-03",
      paid: true,
    });
    expect(keepTypedValues(current, read, {})).toEqual({ totalHt: "50,00", paid: true });
  });
});
