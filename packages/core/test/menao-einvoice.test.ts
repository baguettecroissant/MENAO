import { describe, expect, it } from "vitest";
import { enInvoiceOf } from "../src/einvoice-emission";
import { frenchVatNumber } from "../src/siret";
import {
  exportMonth,
  menaoEmissionDocument,
  menaoExportCsv,
  menaoExternalId,
  menaoInvoiceSkipped,
  menaoInvoiceSnapshot,
  parisDateOfUnix,
  vatRateFromAmounts,
} from "../src/menao-einvoice";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- JSON EN 16931 lu librement.
type Inv = any;

// 1er octobre 2027, 08:00 à Paris.
/** Image attendue (échoue le test si la facture est écartée). */
function snap(input: Parameters<typeof menaoInvoiceSnapshot>[0]) {
  const s = menaoInvoiceSnapshot(input);
  if (!s) throw new Error("image attendue");
  return s;
}

const OCT1 = Date.UTC(2027, 9, 1, 6, 0, 0) / 1000;

function stripeInvoice(over: Record<string, unknown> = {}) {
  return {
    id: "in_123",
    object: "invoice",
    number: "MENAO-2027-0412",
    status: "paid",
    customer: "cus_abc",
    created: OCT1,
    status_transitions: { finalized_at: OCT1, paid_at: OCT1 + 60 },
    total: 42000,
    total_excluding_tax: 35000,
    invoice_pdf: "https://pay.stripe.com/invoice/acct/x/pdf",
    lines: {
      data: [
        {
          description: "Premium · octobre 2027",
          amount: 35000,
          quantity: 1,
          taxes: [{ amount: 7000, taxable_amount: 35000, type: "tax_rate_details" }],
        },
      ],
    },
    ...over,
  };
}

const seller = {
  siren: "000000002",
  raison_sociale: "Menao France",
  siret: "00000000200012",
  tva_intracom: "FR00000000002",
  adresse_ligne: "470 promenade des Anglais",
  code_postal: "06200",
  commune: "Nice",
};
const buyer = {
  company: "Ferri Rénovation",
  siren: "000000001",
  adresse: "1 rue des Lilas",
  code_postal: "06000",
  ville_nom: "Nice",
};
const addresses = { seller: "0225:315143296_143951", buyer: "0225:315143296_143950" };

describe("menaoInvoiceSnapshot", () => {
  it("relit une facture d'abonnement payée", () => {
    const s = menaoInvoiceSnapshot(stripeInvoice());
    expect(s).toMatchObject({
      stripe_id: "in_123",
      kind: "facture",
      numero: "MENAO-2027-0412",
      issued_on: "2027-10-01",
      paid_on: "2027-10-01",
      total_ht_cents: 35000,
      total_tva_cents: 7000,
      total_ttc_cents: 42000,
      vat_breakdown: [{ rateBp: 2000, baseHtCents: 35000, tvaCents: 7000 }],
      title: "Premium · octobre 2027",
      customer: "cus_abc",
    });
    expect(s?.lines[0]).toMatchObject({ total_ht_cents: 35000, vat_rate_bp: 2000 });
  });

  it("garde la base après remise et lit l'ancien format tax_amounts", () => {
    const s = menaoInvoiceSnapshot(
      stripeInvoice({
        total: 21000,
        total_excluding_tax: 17500,
        lines: {
          data: [
            {
              description: "Premium",
              amount: 35000,
              quantity: 1,
              tax_amounts: [{ amount: 3500, taxable_amount: 17500 }],
            },
          ],
        },
      }),
    );
    expect(s?.vat_breakdown).toEqual([{ rateBp: 2000, baseHtCents: 17500, tvaCents: 3500 }]);
  });

  it("retombe sur un seul taux quand les lignes n'ont pas de TVA détaillée", () => {
    const s = menaoInvoiceSnapshot(
      stripeInvoice({ lines: { data: [{ description: "Recharge", amount: 35000 }] } }),
    );
    expect(s?.lines).toEqual([]);
    expect(s?.vat_breakdown).toEqual([{ rateBp: 2000, baseHtCents: 35000, tvaCents: 7000 }]);
  });

  it("ne garde ni brouillon, ni facture annulée, ni facture sans numéro", () => {
    expect(menaoInvoiceSnapshot(stripeInvoice({ status: "draft" }))).toBeNull();
    expect(menaoInvoiceSnapshot(stripeInvoice({ status: "void" }))).toBeNull();
    expect(menaoInvoiceSnapshot(stripeInvoice({ number: null }))).toBeNull();
    expect(menaoInvoiceSnapshot({ object: "charge" })).toBeNull();
  });

  it("facture ouverte : pas encore payée", () => {
    expect(menaoInvoiceSnapshot(stripeInvoice({ status: "open" }))?.paid_on).toBeNull();
  });

  it("relit un avoir Stripe et sa facture d'origine", () => {
    const s = snap({
      id: "cn_1",
      object: "credit_note",
      number: "MENAO-2027-0412-CN-01",
      status: "issued",
      created: OCT1,
      customer: { id: "cus_abc" },
      invoice: "in_123",
      total: 12000,
      total_excluding_tax: 10000,
      pdf: "https://pay.stripe.com/credit_notes/x/pdf",
      lines: { data: [] },
    });
    expect(s).toMatchObject({
      kind: "avoir",
      credited_stripe_id: "in_123",
      total_ttc_cents: 12000,
      customer: "cus_abc",
      vat_breakdown: [{ rateBp: 2000, baseHtCents: 10000, tvaCents: 2000 }],
    });
  });

  it("mois offert (0 €) : une facture quand même, jamais un montant négatif", () => {
    const s = menaoInvoiceSnapshot(
      stripeInvoice({
        total: 0,
        total_excluding_tax: 0,
        lines: {
          data: [
            {
              description: "Premium",
              amount: 35000,
              quantity: 1,
              taxes: [{ amount: 0, taxable_amount: 0 }],
            },
          ],
        },
      }),
    );
    expect(s && menaoInvoiceSkipped(s)).toBe(false);
    const neg = menaoInvoiceSnapshot(stripeInvoice({ total: -100, total_excluding_tax: -83 }));
    expect(neg && menaoInvoiceSkipped(neg)).toBe(true);
  });
});

describe("menaoEmissionDocument → enInvoiceOf", () => {
  it("Menao France vend, l'artisan achète, totaux identiques à Stripe", () => {
    const s = snap(stripeInvoice());
    const built = enInvoiceOf(menaoEmissionDocument(s, seller, buyer), addresses);
    expect(built.ok).toBe(true);
    const inv = (built as { invoice: Inv }).invoice;
    expect(inv.number).toBe("MENAO-2027-0412");
    expect(inv.type_code).toBe(380);
    expect(inv.seller.legal_registration_identifier.value).toBe("000000002");
    expect(inv.seller.vat_identifier).toBe("FR00000000002");
    expect(inv.buyer.legal_registration_identifier.value).toBe("000000001");
    expect(inv.totals.total_with_vat).toBe("420.00");
    expect(inv.totals.amount_due_for_payment).toBe("0.00");
    expect(inv.process_control.business_process_type).toBe("S2");
    expect(inv.lines).toHaveLength(1);
  });

  it("avoir : type 381 et facture d'origine citée", () => {
    const s = snap({
      id: "cn_1",
      object: "credit_note",
      number: "CN-01",
      created: OCT1,
      invoice: "in_123",
      total: 12000,
      total_excluding_tax: 10000,
    });
    const built = enInvoiceOf(
      menaoEmissionDocument(s, seller, buyer, {
        numero: "MENAO-2027-0412",
        issued_on: "2027-10-01",
      }),
      addresses,
    );
    expect(built.ok).toBe(true);
    const inv = (built as { invoice: Inv }).invoice;
    expect(inv.type_code).toBe(381);
    expect(inv.preceding_invoice_references[0].reference).toBe("MENAO-2027-0412");
  });

  it("artisan sans SIREN : refusé avant l'envoi", () => {
    const s = snap(stripeInvoice());
    const built = enInvoiceOf(
      menaoEmissionDocument(s, seller, { ...buyer, siren: null }),
      addresses,
    );
    expect(built).toEqual({ ok: false, reason: "siren_client" });
  });

  it("SIRET d'une autre entreprise : seul le SIREN de la plateforme est gardé", () => {
    const s = snap(stripeInvoice());
    const doc = menaoEmissionDocument(s, { ...seller, siret: "86134020600007" }, buyer);
    expect(doc.issuer.siret).toBe("000000002");
  });
});

describe("outils", () => {
  it("dates de Paris", () => {
    expect(parisDateOfUnix(Date.UTC(2027, 9, 31, 23, 30) / 1000)).toBe("2027-11-01");
    expect(parisDateOfUnix(null)).toBeNull();
  });

  it("taux relus depuis les montants", () => {
    expect(vatRateFromAmounts(7000, 35000)).toBe(2000);
    expect(vatRateFromAmounts(55, 1000)).toBe(550);
    expect(vatRateFromAmounts(0, 1000)).toBe(0);
    expect(vatRateFromAmounts(0, 0)).toBe(2000);
  });

  it("identifiant externe et mois d'export", () => {
    expect(menaoExternalId("in_123")).toBe("menao-in_123");
    expect(exportMonth("2027-10")).toBe("2027-10");
    expect(exportMonth("2027-13")).toBeNull();
  });

  it("export CSV : avoirs en négatif, cellules protégées", () => {
    const csv = menaoExportCsv([
      {
        direction: "envoyee",
        numero: "MENAO-2027-0412",
        issued_on: "2027-10-01",
        party: "Ferri; Rénovation",
        siren: "000000001",
        avoir: false,
        total_ht_cents: 35000,
        total_tva_cents: 7000,
        total_ttc_cents: 42000,
        state: "Encaissée",
      },
      {
        direction: "recue",
        numero: "F-1",
        issued_on: "2027-10-03",
        party: "SUPER PDP",
        siren: null,
        avoir: true,
        total_ht_cents: null,
        total_tva_cents: null,
        total_ttc_cents: 2400,
        state: "Prise en charge",
      },
    ]);
    const lines = csv.trim().split("\r\n");
    expect(lines[1]).toBe(
      'Vente;2027-10-01;MENAO-2027-0412;"Ferri; Rénovation";000000001;Facture;350,00;70,00;420,00;Encaissée',
    );
    expect(lines[2]).toBe("Achat;2027-10-03;F-1;SUPER PDP;;Avoir;;;-24,00;Prise en charge");
  });
});

describe("numéro de TVA du vendeur", () => {
  it("se calcule depuis le SIREN du compte", () => {
    const doc = menaoEmissionDocument(
      snap(stripeInvoice()),
      { ...seller, siren: "000000002", tva_intracom: null },
      buyer,
    );
    expect(doc.issuer.tva_intracom).toBe("FR18000000002");
  });

  it("est mis sur la facture quand le réglage n'en donne pas", () => {
    const doc = menaoEmissionDocument(
      snap(stripeInvoice()),
      { ...seller, tva_intracom: null },
      buyer,
    );
    expect(doc.issuer.tva_intracom).toBe(frenchVatNumber(seller.siren));
    const kept = menaoEmissionDocument(
      snap(stripeInvoice()),
      { ...seller, tva_intracom: "FR00123456789" },
      buyer,
    );
    expect(kept.issuer.tva_intracom).toBe("FR00123456789");
  });
});
