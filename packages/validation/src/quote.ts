import {
  DOCUMENT_COLOR_KEYS,
  DOCUMENT_TEMPLATES,
  QUOTE_DURATION_MAX_DAYS,
  QUOTE_LIMITS,
  QUOTE_LINE_TYPES,
  QUOTE_NOTE_MAX_LENGTH,
  QUOTE_OWN_NOTE_MAX_LENGTH,
  QUOTE_SECTION_MAX_LENGTH,
  QUOTE_TEMPLATE_NAME_MAX_LENGTH,
  QUOTE_UNIT_LABEL_MAX_LENGTH,
  QUOTE_DISCOUNT_LIMITS,
  QUOTE_REFUSAL_REASONS,
  QUOTE_REVISION_MESSAGE_LIMITS,
  QUOTE_UNITS,
  RETENTION_MAX_PERCENT,
  RETENTION_MIN_PERCENT,
  VAT_EXEMPT_BP,
  VAT_RATES_BP,
  lineTotalHtCents,
  parseEuros,
  parseQuantity,
} from "@menao/core";
import { z } from "zod";
import { messages } from "./messages";

const VAT_RATES = [VAT_EXEMPT_BP, ...VAT_RATES_BP] as const;

const vatRate = z
  .number()
  .int()
  .refine((v) => (VAT_RATES as readonly number[]).includes(v), { error: messages.vatRateInvalid });

/** Texte facultatif : espaces retirés, vide = absent. */
function optionalText(max: number) {
  return z
    .string()
    .trim()
    .max(max, { error: messages.tooLong })
    .nullish()
    .transform((v) => (v ? v : undefined))
    .optional();
}

const lineText = {
  type: z.enum(QUOTE_LINE_TYPES, { error: messages.required }),
  designation: z
    .string()
    .trim()
    .min(1, { error: messages.required })
    .max(QUOTE_LIMITS.designationMaxLength, { error: messages.tooLong }),
  description: z
    .string()
    .trim()
    .max(QUOTE_LIMITS.descriptionMaxLength, { error: messages.tooLong }),
  unit: z.enum(QUOTE_UNITS, { error: messages.required }),
  vatRateBp: vatRate,
  // Lot 111 (F-284) : facultatifs, absents = comme avant.
  /** Partie du devis (« Préparation ») : les lignes qui se suivent avec le même nom. */
  section: optionalText(QUOTE_SECTION_MAX_LENGTH),
  /** Ligne en option : montrée au client, hors du total. */
  isOption: z.boolean().optional(),
  /** Unité libre (« le lot »), affichée à la place de l'unité de la liste. */
  unitLabel: optionalText(QUOTE_UNIT_LABEL_MAX_LENGTH),
};

function amountLimit(
  line: { quantityMilli: number; unitPriceHtCents: number },
  ctx: z.RefinementCtx,
) {
  if (
    lineTotalHtCents(line.quantityMilli, line.unitPriceHtCents) > QUOTE_LIMITS.maxLineTotalCents
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["unitPriceHtCents"],
      message: messages.lineAmountTooHigh,
    });
  }
}

/** Ligne de devis (F-19), en centimes et millièmes : envoi à la base. */
export const quoteLineSchema = z
  .object({
    ...lineText,
    quantityMilli: z
      .number()
      .int()
      .positive({ error: messages.quantityInvalid })
      .max(QUOTE_LIMITS.maxQuantityMilli, { error: messages.quantityTooHigh }),
    unitPriceHtCents: z
      .number()
      .int()
      .min(0, { error: messages.priceInvalid })
      .max(QUOTE_LIMITS.maxUnitPriceCents, { error: messages.priceTooHigh }),
  })
  .superRefine(amountLimit);
export type QuoteLineInput = z.infer<typeof quoteLineSchema>;

export const quoteLinesSchema = z
  .array(quoteLineSchema)
  .max(QUOTE_LIMITS.maxLines, { error: messages.tooManyLines });

/** Ligne gardée dans un modèle ou reprise d'un ancien devis, avec son coût privé (ADR 0294). */
export type ReusableQuoteLine = QuoteLineInput & {
  unitCostCents: number | null;
  workId: string | null;
};

const reusableRows = z.array(
  z.looseObject({
    unitCostCents: z.number().int().min(0).max(100_000_000).nullable().catch(null),
    workId: z.uuid().nullable().catch(null),
  }),
);

/** Lignes d'un modèle relues : une ligne invalide est écartée, jamais d'erreur à l'ouverture. */
export function reusableQuoteLines(value: unknown): ReusableQuoteLine[] {
  const rows = reusableRows.safeParse(value);
  if (!rows.success) return [];
  return rows.data.flatMap((row) => {
    const line = quoteLineSchema.safeParse(row);
    return line.success
      ? [{ ...line.data, unitCostCents: row.unitCostCents, workId: row.workId }]
      : [];
  });
}

/** Formulaire « Ajout d'une ligne » : quantité et prix saisis en texte (« 2,5 », « 22,50 »). */
export const quoteLineFormSchema = z
  .object({
    ...lineText,
    quantity: z.string().transform((value, ctx) => {
      const milli = parseQuantity(value);
      if (milli === null) {
        ctx.addIssue({ code: "custom", message: messages.quantityInvalid });
        return z.NEVER;
      }
      if (milli > QUOTE_LIMITS.maxQuantityMilli) {
        ctx.addIssue({ code: "custom", message: messages.quantityTooHigh });
        return z.NEVER;
      }
      return milli;
    }),
    unitPrice: z.string().transform((value, ctx) => {
      const cents = parseEuros(value);
      if (cents === null) {
        ctx.addIssue({ code: "custom", message: messages.priceInvalid });
        return z.NEVER;
      }
      if (cents > QUOTE_LIMITS.maxUnitPriceCents) {
        ctx.addIssue({ code: "custom", message: messages.priceTooHigh });
        return z.NEVER;
      }
      return cents;
    }),
  })
  .transform(({ quantity, unitPrice, ...rest }) => ({
    ...rest,
    quantityMilli: quantity,
    unitPriceHtCents: unitPrice,
  }))
  .superRefine((line, ctx) => {
    if (
      lineTotalHtCents(line.quantityMilli, line.unitPriceHtCents) > QUOTE_LIMITS.maxLineTotalCents
    ) {
      ctx.addIssue({ code: "custom", path: ["unitPrice"], message: messages.lineAmountTooHigh });
    }
  });

const integerField = (min: number, max: number, error: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{1,4}$/, { error })
    .transform(Number)
    .pipe(z.number().int().min(min, { error }).max(max, { error }));

/** Au moins 1 % reste à payer à la réception (F-146), comme en base. */
const keepsBalance = (v: { depositPercent: number; startPercent: number }) =>
  v.depositPercent + v.startPercent <= 99;

/**
 * F-21 « Envoyer le devis » : acompte (0 % : sans acompte), paiement facultatif au démarrage des
 * travaux (F-146), le solde va à la réception ; date de début (AAAA-MM-JJ, à venir : contrôlée
 * par @menao/core) et durée estimée en jours.
 */
export const sendQuoteSchema = z
  .object({
    depositPercent: integerField(0, 99, messages.depositInvalid),
    startPercent: integerField(0, 99, messages.startPercentInvalid)
      .optional()
      .transform((v) => v ?? 0),
    saveDefault: z.boolean(),
    startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, { error: messages.startDateRequired }),
    durationDays: integerField(1, QUOTE_DURATION_MAX_DAYS, messages.durationInvalid),
    /** Fin de validité choisie à l'envoi (F-236) ; absente = validité des réglages. */
    validUntil: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, { error: messages.validUntilInvalid })
      .optional(),
    /** Case de l'article 12.3 du contrat (F-382), cochée avant chaque envoi. */
    verified: z.literal(true, { error: messages.quoteNotVerified }),
  })
  .refine(keepsBalance, { error: messages.scheduleNoBalance, path: ["startPercent"] });

/** F-236 « Mes réglages de devis › Présentation » : TVA proposée, validité et note. */
export const quotePresentationSchema = z.object({
  defaultVatBp: z
    .union([z.literal(""), z.enum(["1000", "550", "2000"])])
    .transform((v) => (v ? Number(v) : null)),
  validityDays: z
    .enum(["15", "30", "60", "90"], { error: messages.quoteValidityInvalid })
    .transform(Number),
  note: z.string().trim().max(QUOTE_NOTE_MAX_LENGTH, { error: messages.quoteNoteTooLong }),
});

/** Lot 116 « Mon document » : modèle et couleur des devis, factures, acomptes et avenants. */
export const documentStyleSchema = z.object({
  template: z.enum(DOCUMENT_TEMPLATES),
  color: z.enum(DOCUMENT_COLOR_KEYS),
});

/**
 * Retenue de garantie (lot 114, F-299 ; par défaut dans les réglages, F-308) : aucune (null),
 * retenue de 1 à 5 %, ou caution bancaire (simple mention).
 */
export const retentionSchema = z
  .discriminatedUnion("mode", [
    z.object({
      mode: z.literal("retenue"),
      percent: z.number().int().min(RETENTION_MIN_PERCENT).max(RETENTION_MAX_PERCENT),
    }),
    z.object({ mode: z.literal("caution") }),
  ])
  .nullable();

/** F-146 « Mes paiements » : échéancier par défaut de l'artisan. */
export const paymentDefaultsSchema = z
  .object({
    depositPercent: integerField(0, 99, messages.depositInvalid),
    startPercent: integerField(0, 99, messages.startPercentInvalid),
  })
  .refine(keepsBalance, { error: messages.scheduleNoBalance, path: ["startPercent"] });

/** F-21 : refus du devis par le client, avec un commentaire facultatif pour l'artisan. */
export const refuseQuoteSchema = z.object({
  reason: z.enum(QUOTE_REFUSAL_REASONS, { error: messages.quoteRefusalReasonRequired }),
  comment: z.string().trim().max(500, { error: messages.tooLong }),
});

/** F-21 : demande de modification du devis par le client. */
export const quoteRevisionSchema = z.object({
  message: z
    .string()
    .trim()
    .min(QUOTE_REVISION_MESSAGE_LIMITS.min, { error: messages.revisionMessageTooShort })
    .max(QUOTE_REVISION_MESSAGE_LIMITS.max, { error: messages.tooLong }),
});

const consent = z.literal(true, { error: messages.signatureConsentRequired });

/** F-13 : cases à cocher avant de signer le devis, toutes obligatoires. */
export const signatureConsentsSchema = z.object({
  document: consent,
  cgu_prestataire: consent,
  cgu_menao: consent,
  echeancier: consent,
});

/** Cases du client qui signe par un lien (ADR 0480) : sans les conditions de MENAO. */
export const linkSignatureConsentsSchema = signatureConsentsSchema.omit({ cgu_menao: true });

/**
 * Lignes d'un brouillon de Manon (devis en conversation, ADR 0234), relues avec le schéma de
 * l'éditeur : une ligne invalide est écartée, jamais corrigée en silence. Site et application.
 */
export function voiceDraftLines(raw: unknown): QuoteLineInput[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((line) => {
    const parsed = quoteLineSchema.safeParse(line);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Remise et note du devis (lot 111) : une seule remise, en % (centièmes de point) ou en euros HT. */
export const quoteTermsSchema = z
  .object({
    discountPercentBp: z.number().int().min(1).max(QUOTE_DISCOUNT_LIMITS.maxPercentBp).nullable(),
    discountAmountCents: z
      .number()
      .int()
      .min(1)
      .max(QUOTE_DISCOUNT_LIMITS.maxAmountCents)
      .nullable(),
    note: optionalText(QUOTE_OWN_NOTE_MAX_LENGTH),
  })
  .refine((v) => v.discountPercentBp === null || v.discountAmountCents === null, {
    error: messages.discountOne,
  });
export type QuoteTermsInput = z.infer<typeof quoteTermsSchema>;

/** Nom d'un modèle de devis (lot 111). */
export const quoteTemplateNameSchema = z
  .string()
  .trim()
  .min(1, { error: messages.required })
  .max(QUOTE_TEMPLATE_NAME_MAX_LENGTH, { error: messages.tooLong });
