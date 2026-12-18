import { describe, expect, it } from "vitest";
import {
  emissionValidationCode,
  clientSiren,
  einvoiceRecipient,
  electronicAddress,
  emissionNote,
  emissionReasonCode,
  emissionStateOf,
  emissionTone,
  enAmount,
  enBusinessProcess,
  enInvoiceOf,
  enRate,
  enTypeCode,
  encaisseeEvent,
  nextEmissionState,
  type EmissionDocument,
} from "../src/einvoice-emission";
import { invoiceElectronicMention } from "../src/einvoice-view";
import { parseInvoiceEReporting } from "../src/einvoice-ereporting";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- JSON EN 16931 lu librement.
type Inv = any;

const addresses = { seller: "0225:315143296_143950", buyer: "0225:315143296_143951" };

function doc(
  over: Partial<EmissionDocument["invoice"]> = {},
  extra: Partial<EmissionDocument> = {},
) {
  const d: EmissionDocument = {
    invoice: {
      numero: "FAC-2027-0142",
      kind: "situation",
      issued_on: "2027-10-02",
      due_on: "2027-11-11",
      paid_on: null,
      total_ht_cents: 820000,
      total_tva_cents: 82000,
      total_ttc_cents: 902000,
      vat_breakdown: [{ rateBp: 1000, baseHtCents: 820000, tvaCents: 82000 }],
      ...over,
    },
    quote: { numero: "D-2027-0031" },
    situation: { number: 2 },
    chantier: { title: "Doublage", adresse: "12 avenue des Arènes 06000 Nice" },
    issuer: {
      raison_sociale: "LB PLATRERIE",
      nom_commercial: "LB Plâtrerie",
      siret: "00000000100015",
      tva_intracom: "FR15000000001",
      assujetti_tva: true,
      adresse_ligne: "1 rue de l'Essai",
      code_postal: "06000",
      commune: "Nice",
    },
    client: { company: "SCI Les Oliviers", siren: "000 000 002", code_postal: "06000" },
    ...extra,
  };
  return d;
}

describe("montants et adresses", () => {
  it("écrit les montants et les taux au format EN 16931", () => {
    expect(enAmount(123456)).toBe("1234.56");
    expect(enAmount(-5)).toBe("-0.05");
    expect(enAmount(0)).toBe("0.00");
    expect(enRate(2000)).toBe("20.0");
    expect(enRate(550)).toBe("5.5");
    expect(enRate(0)).toBe("0.0");
  });

  it("lit une adresse électronique, avec ou sans schéma", () => {
    expect(electronicAddress("0225:123456789")).toEqual({ scheme: "0225", value: "123456789" });
    expect(electronicAddress("123456789")).toEqual({ scheme: "0225", value: "123456789" });
    expect(electronicAddress("  ")).toBeNull();
  });

  it("reconnaît un SIREN de client", () => {
    expect(clientSiren("823 456 781")).toBe("823456781");
    expect(clientSiren("82345678")).toBeNull();
    expect(clientSiren(null)).toBeNull();
  });

  it("trouve l'adresse du client dans l'annuaire, ou les entreprises fictives au bac à sable", () => {
    expect(einvoiceRecipient("sandbox", "000000002", [])).toBe("0225:315143296_143951");
    expect(einvoiceRecipient("sandbox", "823456781", [])).toBeNull();
    expect(
      einvoiceRecipient("production", "823456781", [
        { identifier: "0225:823456781_old", is_active: false },
        { identifier: "0225:823456781", is_active: true },
      ]),
    ).toBe("0225:823456781");
    expect(einvoiceRecipient("production", "823456781", [])).toBeNull();
  });
});

describe("statuts", () => {
  it("traduit les statuts officiels", () => {
    expect(emissionStateOf("fr:200")).toBe("deposee");
    expect(emissionStateOf("fr:203")).toBe("recue");
    expect(emissionStateOf("fr:204")).toBe("prise_en_charge");
    expect(emissionStateOf("fr:210")).toBe("refusee");
    expect(emissionStateOf("fr:212")).toBe("encaissee");
    expect(emissionStateOf("ppf:flow-1")).toBeNull();
  });

  it("suit l'ordre des événements, sans revenir en arrière après un refus", () => {
    let s = nextEmissionState("deposee", "fr:202");
    expect(s).toBe("recue");
    s = nextEmissionState(s, "fr:204");
    expect(s).toBe("prise_en_charge");
    s = nextEmissionState(s, "fr:210");
    expect(s).toBe("refusee");
    expect(nextEmissionState(s, "fr:204")).toBe("refusee");
    expect(nextEmissionState(s, "fr:212")).toBe("encaissee");
    expect(nextEmissionState("encaissee", "fr:203")).toBe("encaissee");
    expect(nextEmissionState("recue", "ppf:flow-1")).toBe("recue");
  });

  it("donne un ton à chaque état", () => {
    expect(emissionTone("prise_en_charge")).toBe("ok");
    expect(emissionTone("deposee")).toBe("attente");
    expect(emissionTone("refusee")).toBe("erreur");
    expect(emissionTone("en_correction")).toBe("alerte");
    expect(emissionTone("sans_plateforme")).toBe("neutre");
  });

  it("lit le motif et le message d'un refus", () => {
    expect(emissionReasonCode("DEST_ERR")).toBe("DEST_ERR");
    expect(emissionReasonCode("<script>")).toBeNull();
    expect(
      emissionNote([
        { reason: "AUTRE", notes: [{ contents: [{ content: "  Bon de\n commande manquant " }] }] },
      ]),
    ).toBe("Bon de commande manquant");
    expect(emissionNote(null)).toBeNull();
  });
});

describe("facture EN 16931", () => {
  it("fait une situation en une ligne par taux, totaux exacts", () => {
    const r = enInvoiceOf(doc(), addresses);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const inv = r.invoice as Inv;
    expect(inv.type_code).toBe(380);
    expect(inv.payment_due_date).toBe("2027-11-11");
    expect(inv.seller.legal_registration_identifier).toEqual({
      value: "000000001",
      scheme: "0002",
    });
    expect(inv.seller.electronic_address).toEqual({ scheme: "0225", value: "315143296_143950" });
    expect(inv.buyer.legal_registration_identifier).toEqual({ value: "000000002", scheme: "0002" });
    expect(inv.lines).toHaveLength(1);
    expect(inv.lines[0].item_information.name).toBe(
      "Situation de travaux n° 2 du devis D-2027-0031",
    );
    expect(inv.totals).toMatchObject({
      sum_invoice_lines_amount: "8200.00",
      total_with_vat: "9020.00",
      amount_due_for_payment: "9020.00",
    });
    expect(inv.vat_break_down[0]).toMatchObject({
      vat_category_code: "S",
      vat_category_rate: "10.0",
    });
    expect(inv.deliver_to_address.address_line1).toContain("Arènes");
  });

  it("garde le détail d'un solde et porte les acomptes sur une ligne « déjà facturé »", () => {
    const d = doc(
      {
        kind: "solde",
        total_ht_cents: 60000,
        total_tva_cents: 6000,
        total_ttc_cents: 66000,
        vat_breakdown: [{ rateBp: 1000, baseHtCents: 60000, tvaCents: 6000 }],
      },
      {
        deposits: [{ numero: "FAC-2027-0100" }],
        lines: [
          {
            designation: "Cloison",
            quantity_milli: 10000,
            unit: "m2",
            unit_price_ht_cents: 5000,
            total_ht_cents: 50000,
            vat_rate_bp: 1000,
          },
          {
            designation: "Porte",
            quantity_milli: 1000,
            unit: "u",
            unit_price_ht_cents: 30000,
            total_ht_cents: 30000,
            vat_rate_bp: 1000,
          },
        ],
      },
    );
    const r = enInvoiceOf(d, addresses);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const lines = (r.invoice as Inv).lines;
    expect(lines).toHaveLength(3);
    expect(lines[0]).toMatchObject({ invoiced_quantity: "10.000", invoiced_quantity_code: "MTK" });
    expect(lines[2]).toMatchObject({
      net_amount: "-200.00",
      invoiced_quantity: "-1.000",
      price_details: { item_net_price: "200.00" },
    });
    expect(lines[2].item_information.name).toBe("Déjà facturé (FAC-2027-0100)");
    const sum = lines.reduce((s: number, l: Inv) => s + Math.round(Number(l.net_amount) * 100), 0);
    expect(sum).toBe(60000);
    expect(enBusinessProcess(d)).toBe("S4");
  });

  it("fait un avoir (381) qui cite la facture annulée", () => {
    const r = enInvoiceOf(
      doc({
        kind: "avoir",
        reason: "Refus du client",
        credited: { numero: "FAC-2027-0139", issued_on: "2027-10-01" },
      }),
      addresses,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const inv = r.invoice as Inv;
    expect(inv.type_code).toBe(381);
    expect(inv.preceding_invoice_references).toEqual([
      { reference: "FAC-2027-0139", issue_date: "2027-10-01" },
    ]);
    expect(inv.lines[0].item_information.name).toBe(
      "Avoir sur la facture FAC-2027-0139 : Refus du client",
    );
  });

  it("marque une facture d'acompte déjà payée (386, cadre 2, échéance = paiement)", () => {
    const d = doc({ kind: "acompte", paid_on: "2027-10-02", due_on: null });
    const r = enInvoiceOf(d, addresses);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const inv = r.invoice as Inv;
    expect(enTypeCode("acompte")).toBe(386);
    expect(inv.process_control.business_process_type).toBe("S2");
    expect(inv.payment_due_date).toBe("2027-10-02");
    expect(inv.totals).toMatchObject({ paid_amount: "9020.00", amount_due_for_payment: "0.00" });
  });

  it("applique la franchise en base (catégorie E, motif d'exonération)", () => {
    const d = doc(
      {
        total_tva_cents: 0,
        total_ttc_cents: 820000,
        vat_breakdown: [{ rateBp: 0, baseHtCents: 820000, tvaCents: 0 }],
      },
      { issuer: { ...doc().issuer, assujetti_tva: false } },
    );
    const r = enInvoiceOf(d, addresses);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const inv = r.invoice as Inv;
    expect(inv.vat_break_down[0]).toMatchObject({
      vat_category_code: "E",
      vat_exemption_reason_code: "VATEX-FR-FRANCHISE",
    });
    expect(inv.seller.vat_identifier).toBeUndefined();
  });

  it("refuse une facture incohérente plutôt que d'envoyer des totaux faux", () => {
    expect(enInvoiceOf(doc({ total_ht_cents: 1 }), addresses)).toEqual({
      ok: false,
      reason: "totaux",
    });
    expect(enInvoiceOf(doc({}, { client: { company: "X", siren: null } }), addresses)).toEqual({
      ok: false,
      reason: "siren_client",
    });
    expect(enInvoiceOf(doc(), { seller: "", buyer: "0225:1" })).toEqual({
      ok: false,
      reason: "adresse",
    });
  });
});

describe("encaissée", () => {
  it("prépare le statut fr:212 avec le net encaissé par taux", () => {
    expect(
      encaisseeEvent({
        platformInvoiceId: "3196044",
        paidOn: "2027-10-28",
        vatBreakdown: [{ rateBp: 1000, baseHtCents: 820000, tvaCents: 82000 }],
      }),
    ).toEqual({
      invoice_id: 3196044,
      status_code: "fr:212",
      details: [
        {
          reported_data: [
            {
              type_code: "MEN",
              amount: "9020.00",
              currency_code: "EUR",
              date: "2027-10-28",
              value_percent: "10.0",
            },
          ],
        },
      ],
    });
    expect(
      encaisseeEvent({ platformInvoiceId: "x", paidOn: "2027-10-28", vatBreakdown: [] }),
    ).toBeNull();
  });
});

describe("mention sous la facture", () => {
  const data = parseInvoiceEReporting({
    declarant: "menao",
    since: "2027-09-01",
    invoices: { a: { pro: true, status: null }, b: { pro: false, status: "sent" } },
    emissions: { a: { state: "refusee", note: "Commande manquante" }, z: { state: "inconnu" } },
  });

  it("montre l'envoi pour un client pro, la déclaration pour un particulier", () => {
    expect(
      invoiceElectronicMention(data, { id: "a", issued_on: "2027-10-02" }, "2027-10-10"),
    ).toEqual({
      source: "emission",
      state: "refusee",
      note: "Commande manquante",
    });
    expect(
      invoiceElectronicMention(data, { id: "b", issued_on: "2027-10-02" }, "2027-10-10"),
    ).toEqual({
      source: "ereporting",
      state: "declaree",
    });
    // État d'envoi inconnu : ignoré, on retombe sur la déclaration.
    expect(
      invoiceElectronicMention(data, { id: "z", issued_on: "2027-10-02" }, "2027-10-10"),
    ).toEqual({
      source: "ereporting",
      state: "a_transmettre",
    });
    expect(
      invoiceElectronicMention(null, { id: "a", issued_on: "2027-10-02" }, "2027-10-10"),
    ).toBeNull();
  });
});

describe("emissionValidationCode", () => {
  it("garde la règle de contrôle", () => {
    expect(emissionValidationCode("[BR-FR-CO-09] date d'échéance requise")).toBe("BR-FR-CO-09");
  });
  it("reconnaît le vendeur qui n'est pas l'entreprise reliée", () => {
    expect(
      emissionValidationCode(
        "L’entreprise (000000002) liée à cette session ne correspond pas au vendeur de la facture (861340206).",
      ),
    ).toBe("vendeur");
  });
  it("sinon « validation », sans recopier le message", () => {
    expect(emissionValidationCode("Facture invalide pour SOCIETE X")).toBe("validation");
    expect(emissionValidationCode(null)).toBe("validation");
  });
});
