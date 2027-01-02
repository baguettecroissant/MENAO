import { describe, expect, it } from "vitest";
import {
  editedLines,
  joinQuoteParts,
  keepEveryPage,
  mergeSorted,
  normalizeQuote,
  normalizeSheet,
  normalizeSort,
  pagesToReread,
  quoteBlocker,
  quoteGapCents,
  quoteState,
  readDate,
} from "../src/data-import-documents";

const sorted = (more: object) => ({
  type: "facture",
  page_debut: 1,
  page_fin: 1,
  suite: false,
  numero: "F-1",
  date: "2026-12-19",
  client: "Yves Lambert",
  objet: "Mitigeur",
  total_ttc: 385,
  ...more,
});

describe("tri des documents d'un fichier", () => {
  it("recale les pages et relit les montants en centimes", () => {
    expect(
      normalizeSort(
        { documents: [sorted({ type: "avoir", page_debut: 3, total_ttc: -38.5 })] },
        20,
        20,
      ),
    ).toEqual([
      {
        type: "avoir",
        suite: false,
        from: 23,
        to: 23,
        numero: "F-1",
        issuedOn: "2026-12-19",
        clientName: "Yves Lambert",
        title: "Mitigeur",
        totalTtcCents: 3850,
      },
    ]);
    expect(normalizeSort({ documents: [{ type: "inconnu" }] }, 0, 1)).toEqual([]);
    expect(normalizeSort(null, 0, 1)).toEqual([]);
  });

  it("recolle une facture coupée entre deux lectures, sans coller deux factures", () => {
    const parts = [
      ...normalizeSort(
        {
          documents: [
            sorted({}),
            sorted({ numero: "F-2", page_debut: 20, page_fin: 20, total_ttc: null }),
          ],
        },
        0,
        20,
      ),
      ...normalizeSort(
        {
          documents: [
            sorted({ numero: null, suite: true, client: null, total_ttc: 90 }),
            sorted({ numero: "F-3", page_debut: 2, page_fin: 2 }),
          ],
        },
        20,
        20,
      ),
    ];
    expect(mergeSorted(parts).map((d) => [d.numero, d.from, d.to, d.totalTtcCents])).toEqual([
      ["F-1", 1, 1, 38500],
      ["F-2", 20, 21, 9000],
      ["F-3", 22, 22, 38500],
    ]);
  });

  it("ne perd aucune page d'un grand PDF", () => {
    const read = (docs: object[]) =>
      mergeSorted(normalizeSort({ documents: docs.map((d) => sorted(d)) }, 0, 30));
    const docs = read([
      { numero: "F-1", page_debut: 2, page_fin: 3 },
      { numero: "F-3", page_debut: 6, page_fin: 6 },
      { type: "autre", numero: null, page_debut: 7, page_fin: 7 },
    ]);
    // La page de garde, la facture oubliée (4 et 5), puis l'annexe.
    expect(pagesToReread(docs, 8, 20)).toEqual([
      { from: 1, to: 1 },
      { from: 4, to: 5 },
      { from: 7, to: 8 },
    ]);
    expect(pagesToReread(docs, 50, 20).slice(2)).toEqual([
      { from: 7, to: 26 },
      { from: 27, to: 46 },
      { from: 47, to: 50 },
    ]);
    expect(keepEveryPage(docs, 8).map((d) => [d.numero, d.from, d.to])).toEqual([
      ["F-1", 1, 5],
      ["F-3", 6, 8],
    ]);
    expect(pagesToReread(read([{ type: "autre" }]), 9, 20)).toEqual([]);
    expect(pagesToReread(read([{ page_fin: 9 }]), 9, 20)).toEqual([]);
  });

  it("refuse une date qui n'existe pas", () => {
    expect(readDate("2026-02-30", "2027-01-02")).toBeNull();
    expect(readDate("1926-02-03", "2027-01-02")).toBeNull();
    expect(readDate("2026-02-28", "2027-01-02")).toBe("2026-02-28");
  });
});

const line = (more: object) => ({
  partie: null,
  designation: "Main-d'œuvre",
  detail: null,
  quantite: 24,
  unite: "h",
  unite_ecrite: null,
  prix_unitaire_ht: 52,
  tva: 10,
  total_ht: 1248,
  option: false,
  douteux: null,
  ...more,
});
const quote = (more: object) => ({
  lisible: true,
  numero: "D-2026-121",
  date: "2026-12-22",
  objet: "Colonne d'évacuation",
  client: { societe: "SCI Les Tilleuls", siren: "123 456 789 00012", email: "Gestion@Exemple.fr" },
  chantier: {},
  lignes: [line({})],
  remise_ht: null,
  total_ht: 1248,
  total_tva: 124.8,
  total_ttc: 1372.8,
  signe: false,
  signe_le: null,
  acompte_recu: null,
  acompte_reference: null,
  ...more,
});

describe("lecture d'un devis", () => {
  it("garde les lignes qui tombent juste, même si l'IA hésitait sur la quantité", () => {
    const read = normalizeQuote(quote({ lignes: [line({ douteux: "quantite" })] }), false);
    expect(read?.lines[0]).toMatchObject({
      quantityMilli: 24000,
      unitPriceHtCents: 5200,
      vatRateBp: 1000,
      doubt: null,
    });
    expect(read?.client).toMatchObject({ siren: "123456789", email: "gestion@exemple.fr" });
    expect(read?.site).toBeNull();
  });

  it("signale une ligne qui ne tombe pas juste, une quantité ou un prix absents", () => {
    const read = normalizeQuote(
      quote({
        lignes: [
          line({ quantite: 9, prix_unitaire_ht: 42, total_ht: 252 }),
          line({ prix_unitaire_ht: 90, total_ht: 1248, douteux: "prix" }),
          line({ quantite: null, total_ht: null }),
          line({ prix_unitaire_ht: null, total_ht: null }),
        ],
      }),
      false,
    );
    expect(read?.lines.map((l) => l.doubt)).toEqual(["quantite", "prix", "quantite", "prix"]);
  });

  it("forfait au seul total, prix déduit, remise écrite comme une ligne, TVA du bas de page", () => {
    const read = normalizeQuote(
      quote({
        lignes: [
          line({ quantite: null, prix_unitaire_ht: null, total_ht: 120, tva: null }),
          line({ quantite: 2, prix_unitaire_ht: null, total_ht: 64, tva: null }),
          line({ designation: "Remise", quantite: 1, prix_unitaire_ht: -20, total_ht: -20 }),
        ],
        total_ht: 164,
        total_tva: 16.4,
      }),
      false,
    );
    expect(
      read?.lines.map((l) => [l.quantityMilli, l.unitPriceHtCents, l.vatRateBp, l.doubt]),
    ).toEqual([
      [1000, 12000, 1000, null],
      [2000, 3200, 1000, null],
    ]);
    expect(read?.discountCents).toBe(2000);
  });

  it("franchise de TVA : aucune TVA reprise ; unité libre gardée", () => {
    const read = normalizeQuote(
      quote({ lignes: [line({ tva: null, unite: null, unite_ecrite: "palette" })] }),
      true,
    );
    expect(read?.lines[0]).toMatchObject({ vatRateBp: 0, unit: "u", unitLabel: "palette" });
  });

  it("rien de lisible : pas de devis", () => {
    expect(normalizeQuote(quote({ lisible: false }), false)).toBeNull();
    expect(normalizeQuote(quote({ lignes: [] }), false)).toBeNull();
    expect(normalizeQuote(null, false)).toBeNull();
  });
});

describe("relecture", () => {
  const read = normalizeQuote(
    quote({ signe: true, lignes: [line({ quantite: 9, prix_unitaire_ht: 42, total_ht: 252 })] }),
    false,
  );
  if (!read) throw new Error("devis illisible");

  it("une ligne corrigée n'est plus douteuse, même si le total imprimé était faux", () => {
    const [fixed] = editedLines(read.lines, { edits: { "0": { quantityMilli: 6000 } } });
    expect(fixed).toMatchObject({ quantityMilli: 6000, doubt: null });
    expect(read.lines[0]?.doubt).toBe("quantite");
  });

  it("propose « signé » quand une signature est sur l'original, et laisse choisir", () => {
    expect(quoteState(read, {})).toBe("signe");
    expect(quoteState(read, { state: "attente" })).toBe("attente");
  });

  it("un devis signé doit tomber sur le total de l'original ; un devis en attente se refait", () => {
    expect(quoteGapCents(137280, 137283)).toBe(0);
    expect(quoteGapCents(137280, 130000)).toBe(-7280);
    expect(quoteGapCents(null, 130000)).toBe(0);
    const ok = {
      lines: [],
      state: "signe" as const,
      gapCents: 0,
      totalTtcCents: 137280,
      depositCents: 40000,
      needsSiren: false,
      hasOriginal: true,
      hasClient: true,
    };
    expect(quoteBlocker(ok)).toBeNull();
    expect(quoteBlocker({ ...ok, lines: read.lines })).toBe("quantite");
    expect(quoteBlocker({ ...ok, gapCents: -7280 })).toBe("total");
    expect(quoteBlocker({ ...ok, gapCents: -7280, state: "attente" })).toBeNull();
    expect(quoteBlocker({ ...ok, needsSiren: true })).toBe("siren");
    expect(quoteBlocker({ ...ok, hasClient: false, state: "attente" })).toBe("client");
    expect(quoteBlocker({ ...ok, hasOriginal: false })).toBe("original");
    expect(quoteBlocker({ ...ok, depositCents: 200000 })).toBe("acompte");
  });
});

describe("devis en plusieurs paquets, tableur inconnu", () => {
  it("joint les lignes, l'en-tête du début et les totaux de la fin", () => {
    const joined = joinQuoteParts([
      quote({ total_ht: null, total_tva: null, total_ttc: null }),
      quote({ numero: "", client: {}, lignes: [line({ designation: "Aide" })], signe: true }),
    ]);
    const read = normalizeQuote(joined, false);
    expect(read?.lines.map((l) => l.designation)).toEqual(["Main-d'œuvre", "Aide"]);
    expect(read).toMatchObject({ numero: "D-2026-121", signed: true });
    expect(read?.printed.ttc).toBe(137280);
    expect(joinQuoteParts([quote({}), null])).toBeNull();
  });

  it("ne garde que des rôles utiles au type trouvé", () => {
    expect(
      normalizeSheet(
        { type: "clients", ligne_titres: 1, colonnes: ["nom", "price", "tel", "nom"] },
        5,
      ),
    ).toEqual({ type: "clients", headerRow: 1, roles: ["nom", "non", "tel", "non", "non"] });
    expect(
      normalizeSheet({ type: "ouvrages", ligne_titres: 0, colonnes: ["designation"] }, 1),
    ).toBeNull();
    expect(normalizeSheet({ type: "liste", ligne_titres: 99, colonnes: [] }, 1)?.headerRow).toBe(
      -1,
    );
    expect(normalizeSheet(null, 1)).toBeNull();
  });
});
