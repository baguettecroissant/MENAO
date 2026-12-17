import { describe, expect, it } from "vitest";
import {
  EXPENSE_BULK_MAX_FILES,
  EXPENSE_PIECE_SOURCES,
  bulkValidatablePieces,
  expenseInboxCounts,
  expensePieceAlert,
  expensePieceChantier,
  expensePieceComplete,
  expensePieceDuplicate,
  expensePiecePrefill,
  expensePieceSourceLabel,
  expensePieceTitle,
  expensePieceTtcCents,
  parseExpensePieces,
  type ExpensePiece,
  type RecordedExpense,
} from "../src/expense-inbox";
import { expensePieceColumns } from "../src/expense-reading";

const piece = (over: Partial<ExpensePiece> = {}): ExpensePiece => ({
  id: "p1",
  source: "depot_groupe",
  sender_first_name: null,
  note: null,
  chantier_id: null,
  chantier_hint: null,
  is_read: true,
  title: "Six spots LED et transformateurs",
  supplier_name: "Rexel",
  reference: "4471-B",
  kind: "facture",
  category: "materiaux",
  issued_on: "2027-01-19",
  due_on: null,
  paid: false,
  total_ht_cents: 18_067,
  total_tva_cents: 3_613,
  lines: [],
  document_mime: "application/pdf",
  created_at: "2027-01-21T09:00:00Z",
  ...over,
});

const recorded = (over: Partial<RecordedExpense> = {}): RecordedExpense => ({
  supplier_name: "Rexel",
  reference: "4471-B",
  issued_on: "2027-01-19",
  total_ttc_cents: 21_680,
  created_at: "2027-01-20T10:30:00Z",
  ...over,
});

describe("doublons d'une pièce « À vérifier » (F-302)", () => {
  it("même fournisseur et même numéro qu'une dépense enregistrée, sans accents ni casse", () => {
    const found = expensePieceDuplicate(
      piece({ supplier_name: "RÉXEL ", reference: "4471 b" }),
      [recorded({ issued_on: "2027-01-02", total_ttc_cents: 1 })],
      [],
    );
    expect(found).toEqual({ of: "depense", recordedOn: "2027-01-20" });
  });

  it("même fournisseur, même date et même montant TTC, sans numéro", () => {
    const found = expensePieceDuplicate(
      piece({ reference: null }),
      [recorded({ reference: null })],
      [],
    );
    expect(found).toEqual({ of: "depense", recordedOn: "2027-01-20" });
  });

  it("le jour d'enregistrement est celui de Paris", () => {
    const found = expensePieceDuplicate(
      piece(),
      [recorded({ created_at: "2027-01-20T23:30:00Z" })],
      [],
    );
    expect(found).toEqual({ of: "depense", recordedOn: "2027-01-21" });
  });

  it("fournisseur différent, ou fournisseur inconnu : pas de doublon", () => {
    expect(expensePieceDuplicate(piece(), [recorded({ supplier_name: "Point P" })], [])).toBeNull();
    expect(expensePieceDuplicate(piece({ supplier_name: null }), [recorded()], [])).toBeNull();
    expect(expensePieceDuplicate(piece(), [recorded({ supplier_name: null })], [])).toBeNull();
    expect(expensePieceDuplicate(piece({ supplier_name: " - " }), [recorded()], [])).toBeNull();
  });

  it("même fournisseur seulement : ni le numéro, ni la date et le montant ne suffisent seuls", () => {
    const other = { reference: "9999" };
    expect(
      expensePieceDuplicate(piece(), [recorded({ ...other, issued_on: "2027-01-18" })], []),
    ).toBeNull();
    expect(
      expensePieceDuplicate(piece(), [recorded({ ...other, total_ttc_cents: 21_681 })], []),
    ).toBeNull();
    // Montant de la pièce incomplet : la règle « date et montant » ne s'applique pas.
    expect(
      expensePieceDuplicate(piece({ reference: null, total_tva_cents: null }), [recorded()], []),
    ).toBeNull();
    // Deux numéros différents écartent la règle « date et montant » ? Non : même jour, même
    // montant, même fournisseur reste un doublon possible.
    expect(expensePieceDuplicate(piece(), [recorded(other)], [])).toEqual({
      of: "depense",
      recordedOn: "2027-01-20",
    });
  });

  it("une autre pièce en attente : doublon des deux côtés, jamais d'elle-même", () => {
    const a = piece({ id: "a" });
    const b = piece({ id: "b", reference: "4471B" });
    expect(expensePieceDuplicate(a, [], [a, b])).toEqual({ of: "piece" });
    expect(expensePieceDuplicate(b, [], [a, b])).toEqual({ of: "piece" });
    expect(expensePieceDuplicate(a, [], [a])).toBeNull();
  });

  it("la dépense enregistrée passe avant la pièce en attente", () => {
    const a = piece({ id: "a" });
    const b = piece({ id: "b" });
    expect(expensePieceDuplicate(a, [recorded()], [a, b])).toEqual({
      of: "depense",
      recordedOn: "2027-01-20",
    });
  });
});

describe("pièce validable (F-302)", () => {
  it("complète : un titre ou un fournisseur, une date, les montants HT et TVA", () => {
    expect(expensePieceComplete(piece())).toBe(true);
    expect(expensePieceComplete(piece({ title: null }))).toBe(true);
    expect(expensePieceComplete(piece({ title: null, supplier_name: null }))).toBe(false);
    expect(expensePieceComplete(piece({ issued_on: null }))).toBe(false);
    expect(expensePieceComplete(piece({ total_ht_cents: null }))).toBe(false);
    expect(expensePieceComplete(piece({ total_tva_cents: null }))).toBe(false);
    expect(expensePieceComplete(piece({ total_ht_cents: 0, total_tva_cents: 0 }))).toBe(true);
  });

  it("titre de la dépense : celui lu, sinon le fournisseur", () => {
    expect(expensePieceTitle(piece())).toBe("Six spots LED et transformateurs");
    expect(expensePieceTitle(piece({ title: " " }))).toBe("Rexel");
    expect(expensePieceTitle(piece({ title: null, supplier_name: null }))).toBeNull();
  });

  it("TTC calculé, null quand un montant manque", () => {
    expect(expensePieceTtcCents(piece())).toBe(21_680);
    expect(expensePieceTtcCents(piece({ total_tva_cents: null }))).toBeNull();
  });

  it("alerte : doublon et pièce à compléter", () => {
    expect(expensePieceAlert(piece(), [], [])).toEqual({ duplicate: null, incomplete: false });
    expect(expensePieceAlert(piece({ issued_on: null }), [], [])).toEqual({
      duplicate: null,
      incomplete: true,
    });
    expect(expensePieceAlert(piece(), [recorded()], []).duplicate).toEqual({
      of: "depense",
      recordedOn: "2027-01-20",
    });
  });

  it("« Tout valider » : seulement les pièces sans alerte", () => {
    const pieces = [
      piece({ id: "ok", supplier_name: "Point P", reference: "FA-88213" }),
      piece({ id: "doublon" }),
      piece({ id: "incomplete", supplier_name: "Kiloutou", reference: null, issued_on: null }),
      piece({ id: "ticket", source: "ticket", supplier_name: "Leroy Merlin", reference: null }),
    ];
    expect(bulkValidatablePieces(pieces, [recorded()]).map((p) => p.id)).toEqual(["ok", "ticket"]);
    expect(expenseInboxCounts(pieces, [recorded()])).toEqual({ pending: 4, validatable: 2 });
  });

  it("deux pièces en attente identiques : aucune des deux n'est validée d'un coup", () => {
    const pieces = [piece({ id: "a" }), piece({ id: "b" })];
    expect(bulkValidatablePieces(pieces, [])).toEqual([]);
    expect(expenseInboxCounts(pieces, [])).toEqual({ pending: 2, validatable: 0 });
    expect(expenseInboxCounts([], [])).toEqual({ pending: 0, validatable: 0 });
  });
});

describe("source d'une pièce (F-302)", () => {
  const labels = {
    depot_groupe: "Dépôt groupé",
    email: "Reçue par e-mail",
    facture_electronique: "Facture électronique",
    ticket: (firstName: string) => `Envoyée par ${firstName}`,
    ticketAnonymous: "Envoyée par l'équipe",
  };

  it("valeurs de l'énumération de la base", () => {
    expect(EXPENSE_PIECE_SOURCES).toEqual([
      "depot_groupe",
      "ticket",
      "email",
      "facture_electronique",
    ]);
    expect(EXPENSE_BULK_MAX_FILES).toBe(20);
  });

  it("libellés", () => {
    expect(expensePieceSourceLabel(piece(), labels)).toBe("Dépôt groupé");
    expect(expensePieceSourceLabel(piece({ source: "email" }), labels)).toBe("Reçue par e-mail");
    expect(
      expensePieceSourceLabel(piece({ source: "ticket", sender_first_name: " Karim " }), labels),
    ).toBe("Envoyée par Karim");
    expect(expensePieceSourceLabel(piece({ source: "ticket" }), labels)).toBe(
      "Envoyée par l'équipe",
    );
  });
});

describe("chantier proposé d'une pièce (F-302)", () => {
  const chantiers = [
    { id: "c1", title: "Rénovation du séjour", client_last_name: "Martin", status: "en_cours" },
    { id: "c2", title: "Salle de bain", client_last_name: "Durand", status: "en_cours" },
  ];

  it("ticket : le chantier indiqué par l'ouvrier, s'il est encore proposé", () => {
    expect(expensePieceChantier(piece({ source: "ticket", chantier_id: "c2" }), chantiers)).toEqual(
      { chantierId: "c2", hint: null },
    );
    expect(
      expensePieceChantier(piece({ source: "ticket", chantier_id: "inconnu" }), chantiers),
    ).toEqual({ chantierId: null, hint: null });
  });

  it("sinon ce qui est écrit sur la pièce (proposeExpenseChantier), ou « À classer »", () => {
    const hint = { reference: "Chantier Martin" };
    expect(expensePieceChantier(piece({ chantier_hint: hint }), chantiers)).toEqual({
      chantierId: "c1",
      hint,
    });
    expect(expensePieceChantier(piece(), chantiers)).toEqual({ chantierId: null, hint: null });
  });
});

describe("pièce lue en base (F-302)", () => {
  it("colonnes posées par la lecture : seuls les champs lus, lignes en colonnes de la base", () => {
    expect(
      expensePieceColumns({
        fields: {
          kind: "ticket",
          supplierName: "Leroy Merlin",
          issuedOn: "2027-01-15",
          totalHtCents: 7_850,
          totalTvaCents: 1_570,
          paid: true,
          paidOn: "2027-01-15",
          title: "Bandes, enduit et visserie",
          category: "materiaux",
        },
        lines: [
          {
            designation: "Enduit 5 kg",
            reference: null,
            quantityMilli: 2000,
            unit: "u",
            unitPriceHtCents: 1_200,
            totalHtCents: 2_400,
          },
        ],
        warnings: [],
        chantierHint: { clientName: "Martin" },
      }),
    ).toEqual({
      is_read: true,
      title: "Bandes, enduit et visserie",
      supplier_name: "Leroy Merlin",
      reference: null,
      kind: "ticket",
      category: "materiaux",
      issued_on: "2027-01-15",
      due_on: null,
      paid: true,
      total_ht_cents: 7_850,
      total_tva_cents: 1_570,
      lines: [
        {
          designation: "Enduit 5 kg",
          reference: null,
          quantity_milli: 2000,
          unit: "u",
          unit_price_ht_cents: 1_200,
          total_ht_cents: 2_400,
        },
      ],
      chantier_hint: { clientName: "Martin" },
    });
  });

  it("pièce illisible ou non lue : rien n'est posé", () => {
    const empty = {
      is_read: false,
      title: null,
      supplier_name: null,
      reference: null,
      kind: null,
      category: null,
      issued_on: null,
      due_on: null,
      paid: false,
      total_ht_cents: null,
      total_tva_cents: null,
      lines: [],
      chantier_hint: null,
    };
    expect(expensePieceColumns({ fields: {}, lines: [], warnings: ["illisible"] })).toEqual(empty);
    expect(expensePieceColumns(null)).toEqual(empty);
  });

  it("lignes de la table relues : valeurs inattendues écartées", () => {
    const [read, ...rest] = parseExpensePieces([
      {
        id: "p1",
        source: "ticket",
        sender_first_name: "Karim",
        note: "Bandes et enduit, il en manquait",
        chantier_id: "c1",
        chantier_hint: { clientName: "Martin", autre: 3 },
        is_read: true,
        title: "Bandes, enduit et visserie",
        supplier_name: "Leroy Merlin",
        reference: null,
        kind: "ticket",
        category: "inconnue",
        issued_on: "2027-01-15",
        due_on: null,
        paid: true,
        total_ht_cents: 7_850,
        total_tva_cents: 1_570,
        lines: [
          {
            designation: "Enduit 5 kg",
            reference: null,
            quantity_milli: 2000,
            unit: "u",
            unit_price_ht_cents: 1_200,
            total_ht_cents: 2_400,
          },
          { designation: "" },
          "x",
        ],
        document_mime: "image/jpeg",
        created_at: "2027-01-15T13:12:00Z",
      },
      { id: 3 },
      null,
    ]);
    expect(rest).toEqual([]);
    expect(read).toMatchObject({
      id: "p1",
      source: "ticket",
      sender_first_name: "Karim",
      chantier_id: "c1",
      chantier_hint: { clientName: "Martin" },
      category: null,
      paid: true,
      lines: [
        {
          designation: "Enduit 5 kg",
          reference: null,
          quantityMilli: 2000,
          unit: "u",
          unitPriceHtCents: 1_200,
          totalHtCents: 2_400,
        },
      ],
    });
    expect(parseExpensePieces(null)).toEqual([]);
  });

  it("pré-remplissage du formulaire à l'ouverture d'une pièce", () => {
    expect(expensePiecePrefill(piece({ paid: true, due_on: "2027-02-19" }))).toEqual({
      kind: "facture",
      supplierName: "Rexel",
      reference: "4471-B",
      issuedOn: "2027-01-19",
      dueOn: "2027-02-19",
      totalHtCents: 18_067,
      totalTvaCents: 3_613,
      category: "materiaux",
      title: "Six spots LED et transformateurs",
      paid: true,
      paidOn: "2027-01-19",
    });
    expect(
      expensePiecePrefill(
        piece({
          title: null,
          supplier_name: null,
          reference: null,
          kind: null,
          category: null,
          issued_on: null,
          total_ht_cents: null,
          total_tva_cents: null,
        }),
      ),
    ).toEqual({});
  });
});
