import { describe, expect, it } from "vitest";
import { z } from "zod";
import { messages } from "../src/messages";
import {
  paymentDefaultsSchema,
  quoteLineFormSchema,
  quoteLineSchema,
  quoteLinesSchema,
  quoteRevisionSchema,
  refuseQuoteSchema,
  sendQuoteSchema,
  signatureConsentsSchema,
  voiceDraftLines,
  retentionSchema,
  reusableQuoteLines,
} from "../src/quote";

const base = {
  type: "materiel",
  designation: " Prise Céliane ",
  description: "",
  unit: "u",
  vatRateBp: 1000,
};

describe("lignes de devis (F-19)", () => {
  it("formulaire : quantité et prix saisis en texte, convertis en millièmes et centimes", () => {
    expect(quoteLineFormSchema.parse({ ...base, quantity: "2,5", unitPrice: "22,50" })).toEqual({
      type: "materiel",
      designation: "Prise Céliane",
      description: "",
      unit: "u",
      vatRateBp: 1000,
      quantityMilli: 2500,
      unitPriceHtCents: 2250,
    });
  });

  it("formulaire : erreurs claires sur chaque champ", () => {
    const r = quoteLineFormSchema.safeParse({
      ...base,
      designation: "",
      quantity: "0",
      unitPrice: "22,505",
      vatRateBp: 700,
    });
    expect(r.success).toBe(false);
    const byField = Object.fromEntries((r.error?.issues ?? []).map((i) => [i.path[0], i.message]));
    expect(byField).toEqual({
      designation: messages.required,
      quantity: messages.quantityInvalid,
      unitPrice: messages.priceInvalid,
      vatRateBp: messages.vatRateInvalid,
    });
  });

  it("montant d'une ligne plafonné à 10 000 000 € HT", () => {
    const r = quoteLineFormSchema.safeParse({ ...base, quantity: "100", unitPrice: "100000,01" });
    expect(r.error?.issues[0]?.message).toBe(messages.lineAmountTooHigh);
  });

  it("envoi à la base : nombres entiers, 500 lignes au plus", () => {
    const line = { ...base, designation: "Prise", quantityMilli: 4000, unitPriceHtCents: 2250 };
    expect(quoteLineSchema.safeParse(line).success).toBe(true);
    expect(quoteLineSchema.safeParse({ ...line, quantityMilli: 2.5 }).success).toBe(false);
    expect(quoteLineSchema.safeParse({ ...line, unitPriceHtCents: -1 }).success).toBe(false);
    expect(quoteLinesSchema.safeParse(Array(501).fill(line)).error?.issues[0]?.message).toBe(
      messages.tooManyLines,
    );
  });
});

describe("envoi du devis et réponse du client (F-21)", () => {
  it("modalités d'envoi : acompte, date de début, durée", () => {
    expect(
      sendQuoteSchema.parse({
        depositPercent: " 30 ",
        saveDefault: false,
        startDate: "2026-10-20",
        durationDays: "2",
        verified: true,
      }),
    ).toEqual({
      depositPercent: 30,
      startPercent: 0,
      saveDefault: false,
      startDate: "2026-10-20",
      durationDays: 2,
      verified: true,
    });
    const r = sendQuoteSchema.safeParse({
      depositPercent: "100",
      saveDefault: true,
      startDate: "20/10/2026",
      durationDays: "1,5",
      verified: true,
    });
    expect(r.success).toBe(false);
    if (!r.success) {
      const errors = z.flattenError(r.error).fieldErrors;
      expect(errors.depositPercent).toEqual(["Indiquez un acompte entier entre 0 et 99 %."]);
      expect(errors.startDate).toEqual(["Choisissez la date de début prévisionnelle."]);
      expect(errors.durationDays).toEqual(["Indiquez une durée entière entre 1 et 365 jours."]);
    }
  });

  it("case du contrat à cocher avant chaque envoi (F-382)", () => {
    const quote = {
      depositPercent: "30",
      saveDefault: false,
      startDate: "2026-10-20",
      durationDays: "2",
    };
    for (const verified of [false, undefined]) {
      const r = sendQuoteSchema.safeParse({ ...quote, verified });
      expect(r.success).toBe(false);
      if (!r.success) {
        expect(z.flattenError(r.error).fieldErrors).toEqual({
          verified: ["Cochez la case pour envoyer le devis."],
        });
      }
    }
  });

  it("échéancier : sans acompte, démarrage, au moins 1 % à la réception (F-146)", () => {
    const base = {
      saveDefault: false,
      startDate: "2026-10-20",
      durationDays: "2",
      verified: true,
    };
    expect(sendQuoteSchema.parse({ ...base, depositPercent: "0" }).depositPercent).toBe(0);
    expect(
      sendQuoteSchema.parse({ ...base, depositPercent: "30", startPercent: "40" }).startPercent,
    ).toBe(40);
    const r = sendQuoteSchema.safeParse({ ...base, depositPercent: "60", startPercent: "40" });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(z.flattenError(r.error).fieldErrors.startPercent).toEqual([
        "Gardez au moins 1 % à payer à la réception des travaux.",
      ]);
    }
    expect(paymentDefaultsSchema.parse({ depositPercent: "30", startPercent: "40" })).toEqual({
      depositPercent: 30,
      startPercent: 40,
    });
    expect(
      paymentDefaultsSchema.safeParse({ depositPercent: "30", startPercent: "x" }).success,
    ).toBe(false);
  });

  it("refus : motif de la liste, commentaire de 500 caractères au plus", () => {
    expect(refuseQuoteSchema.parse({ reason: "trop_cher", comment: "  Budget dépassé. " })).toEqual(
      {
        reason: "trop_cher",
        comment: "Budget dépassé.",
      },
    );
    expect(refuseQuoteSchema.safeParse({ reason: "", comment: "" }).success).toBe(false);
    expect(refuseQuoteSchema.safeParse({ reason: "autre", comment: "x".repeat(501) }).success).toBe(
      false,
    );
  });

  it("demande de modification : 10 à 1 000 caractères", () => {
    expect(quoteRevisionSchema.safeParse({ message: "Trop court" }).success).toBe(true);
    expect(quoteRevisionSchema.safeParse({ message: "   court   " }).success).toBe(false);
    expect(quoteRevisionSchema.safeParse({ message: "x".repeat(1001) }).success).toBe(false);
  });
});

describe("signature du devis (F-13)", () => {
  it("toutes les cases cochées sont obligatoires", () => {
    const all = { document: true, cgu_prestataire: true, cgu_menao: true, echeancier: true };
    expect(signatureConsentsSchema.safeParse(all).success).toBe(true);
    const r = signatureConsentsSchema.safeParse({ ...all, echeancier: false });
    expect(r.success).toBe(false);
    if (!r.success) {
      expect(z.flattenError(r.error).fieldErrors.echeancier).toEqual([
        "Cochez cette case pour signer le devis.",
      ]);
    }
  });

  it("brouillon de Camille : lignes valides gardées, les autres écartées", () => {
    const ok = {
      type: "main_oeuvre",
      designation: "Pose de cloison",
      description: "",
      quantityMilli: 12000,
      unit: "m2",
      unitPriceHtCents: 3800,
      vatRateBp: 0,
    };
    expect(voiceDraftLines([ok, { ...ok, quantityMilli: 0 }, "texte"])).toEqual([ok]);
    expect(voiceDraftLines(null)).toEqual([]);
  });
});

describe("retenue de garantie (F-299, F-308)", () => {
  it("aucune, retenue de 1 à 5 %, ou caution", () => {
    expect(retentionSchema.parse(null)).toBeNull();
    expect(retentionSchema.parse({ mode: "retenue", percent: 5 })).toEqual({
      mode: "retenue",
      percent: 5,
    });
    expect(retentionSchema.parse({ mode: "caution" })).toEqual({ mode: "caution" });
    expect(retentionSchema.safeParse({ mode: "retenue", percent: 6 }).success).toBe(false);
    expect(retentionSchema.safeParse({ mode: "retenue", percent: 0 }).success).toBe(false);
    expect(retentionSchema.safeParse({ mode: "retenue", percent: 2.5 }).success).toBe(false);
    expect(retentionSchema.safeParse({ mode: "retenue" }).success).toBe(false);
    expect(retentionSchema.safeParse({ mode: "autre" }).success).toBe(false);
  });
});

describe("lignes d'un modèle ou d'un ancien devis (F-284, F-377)", () => {
  const line = {
    type: "main_oeuvre",
    designation: "Pose du carrelage",
    description: "",
    quantityMilli: 12000,
    unit: "m2",
    unitPriceHtCents: 3800,
    vatRateBp: 1000,
  };
  it("garde la ligne avec son coût privé et l'ouvrage", () => {
    const workId = "c1280000-0000-4000-8000-0000000000a4";
    expect(reusableQuoteLines([{ ...line, unitCostCents: 2100, workId }])).toEqual([
      { ...line, unitCostCents: 2100, workId },
    ]);
  });
  it("écarte une ligne invalide et ignore un coût illisible, sans jamais échouer", () => {
    expect(
      reusableQuoteLines([
        { ...line, unitCostCents: -4, workId: "autre" },
        { ...line, quantityMilli: 0 },
      ]),
    ).toEqual([{ ...line, unitCostCents: null, workId: null }]);
    expect(reusableQuoteLines("rien")).toEqual([]);
    expect(reusableQuoteLines(null)).toEqual([]);
  });
});
