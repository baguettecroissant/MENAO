import { z } from "zod";
import { normalizePhone } from "./auth";
import { messages } from "./messages";

/**
 * Carnet de clients de l'artisan (F-285, ADR 0480) : fiche d'un client venu hors de MENAO,
 * particulier ou professionnel (formules Premium et Ultimate). Mêmes règles que
 * public.artisan_save_client ; partagé par le site et l'application.
 */
export const CLIENT_KINDS = ["particulier", "pro"] as const;
export type ClientKind = (typeof CLIENT_KINDS)[number];
export const CLIENT_NOTES_MAX_LENGTH = 1000;
export const CLIENT_CHANTIER_TITLE_MAX_LENGTH = 300;
export const QUOTE_REMINDER_DAYS_MAX = 30;
export const QUOTE_REMINDER_MESSAGE_MAX_LENGTH = 500;
/** Relances des devis sans sa ligne de réglages : défauts de la base (artisan_pricing_settings). */
export const QUOTE_REMINDER_DEFAULTS = { days: 3, beforeEnd: true, message: "" } as const;

function text(max: number) {
  return z
    .string()
    .trim()
    .max(max, { error: messages.tooLong })
    .optional()
    .transform((v) => (v ? v : null));
}

const email = z
  .string()
  .trim()
  .toLowerCase()
  .optional()
  .transform((v, ctx) => {
    if (!v) return null;
    if (!z.email().safeParse(v).success) {
      ctx.addIssue({ code: "custom", message: messages.emailInvalid });
      return z.NEVER;
    }
    return v;
  });

const phone = z
  .string()
  .optional()
  .transform((v, ctx) => {
    if (!v || v.trim() === "") return null;
    const normalized = normalizePhone(v);
    if (normalized === null) {
      ctx.addIssue({ code: "custom", message: messages.phoneInvalid });
      return z.NEVER;
    }
    return normalized;
  });

const codePostal = z
  .string()
  .trim()
  .optional()
  .transform((v, ctx) => {
    if (!v) return null;
    if (!/^\d{5}$/.test(v)) {
      ctx.addIssue({ code: "custom", message: messages.postalCodeInvalid });
      return z.NEVER;
    }
    return v;
  });

export const clientFormSchema = z
  .object({
    kind: z.enum(CLIENT_KINDS),
    firstName: text(100),
    lastName: text(100),
    companyName: text(200),
    siren: z
      .string()
      .optional()
      .transform((v) => (v ? v.replace(/\s/g, "") : null)),
    vatNumber: z
      .string()
      .optional()
      .transform((v) => (v ? v.replace(/\s/g, "").toUpperCase() : null)),
    email,
    phone,
    adresse: text(300),
    codePostal,
    villeNom: text(100),
    notes: text(CLIENT_NOTES_MAX_LENGTH),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "particulier" && !v.firstName && !v.lastName) {
      ctx.addIssue({ code: "custom", path: ["lastName"], message: messages.clientNameRequired });
    }
    if (v.kind === "pro" && !v.companyName) {
      ctx.addIssue({
        code: "custom",
        path: ["companyName"],
        message: messages.clientCompanyRequired,
      });
    }
    // Lot 118 (ADR 0502) : SIREN obligatoire pour un professionnel (facture électronique).
    if (v.kind === "pro" && !v.siren) {
      ctx.addIssue({ code: "custom", path: ["siren"], message: messages.sirenRequired });
    } else if (v.kind === "pro" && v.siren && !/^\d{9}$/.test(v.siren)) {
      ctx.addIssue({ code: "custom", path: ["siren"], message: messages.sirenInvalid });
    }
    if (v.vatNumber && v.vatNumber.length > 20) {
      ctx.addIssue({ code: "custom", path: ["vatNumber"], message: messages.tooLong });
    }
  });
export type ClientFormInput = z.input<typeof clientFormSchema>;
export type ClientForm = z.output<typeof clientFormSchema>;

/** Corps envoyé à public.artisan_save_client (les champs d'entreprise seulement pour un pro). */
export function clientRpcPayload(v: ClientForm): Record<string, string | null> {
  const pro = v.kind === "pro";
  return {
    kind: v.kind,
    first_name: v.firstName,
    last_name: v.lastName,
    company_name: pro ? v.companyName : null,
    siren: pro ? v.siren : null,
    vat_number: pro ? v.vatNumber : null,
    email: v.email,
    phone: v.phone,
    adresse: v.adresse,
    code_postal: v.codePostal,
    ville_nom: v.villeNom,
    notes: v.notes,
  };
}

/** Ligne de public.artisan_clients() : carnet de l'artisan et clients venus par MENAO. */
export const carnetClientSchema = z.object({
  client_id: z.string(),
  origin: z.enum(["client", "menao"]),
  kind: z.enum(CLIENT_KINDS),
  display_name: z.string(),
  first_name: z.string().nullable(),
  last_name: z.string().nullable(),
  company_name: z.string().nullable(),
  siren: z.string().nullable(),
  vat_number: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  adresse: z.string().nullable(),
  code_postal: z.string().nullable(),
  ville_nom: z.string().nullable(),
  notes: z.string().nullable(),
  archived: z.boolean(),
  chantiers: z.number(),
  signed_ttc_cents: z.number(),
  last_chantier_id: z.string().nullable(),
  last_activity_at: z.string().nullable(),
});
export type CarnetClient = z.infer<typeof carnetClientSchema>;

export function parseCarnetClients(data: unknown): CarnetClient[] {
  if (!Array.isArray(data)) return [];
  return data.flatMap((row) => {
    const parsed = carnetClientSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}

const fold = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

/**
 * Chiffres d'un téléphone, comme on le dicte : « +33 6 12… » et « 06 12… » se rejoignent. Sans « + »
 * ni « 00 », 33 n'est l'indicatif que d'un numéro entier : « 33 44 » cherche la fin de 06 11 22 33 44.
 */
const phoneDigits = (value: string) => {
  const digits = value.replace(/\D/g, "");
  if (/^\s*\+\s*33/.test(value) || digits.startsWith("0033"))
    return digits.replace(/^(00)?33/, "0");
  return digits.length === 11 ? digits.replace(/^33/, "0") : digits;
};

/**
 * Clients dont le nom, l'entreprise, la ville, l'e-mail ou le téléphone contient la recherche, sans
 * accents ni majuscules. Les clients rangés n'y sont que sur demande.
 */
export function matchClients(
  clients: readonly CarnetClient[],
  query: string,
  { archived = false }: { archived?: boolean } = {},
): CarnetClient[] {
  const q = fold(query.trim());
  const digits = /^[\d\s.+()-]{3,}$/.test(q) ? phoneDigits(q) : "";
  return clients.filter(
    (c) =>
      (archived || !c.archived) &&
      (!q ||
        fold(
          [c.display_name, c.company_name, c.ville_nom, c.email].filter(Boolean).join(" "),
        ).includes(q) ||
        (digits.length >= 3 && phoneDigits(c.phone ?? "").includes(digits))),
  );
}

/** Nouveau chantier pour un client du carnet. */
export const clientChantierSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, { error: messages.clientTitleRequired })
    .max(CLIENT_CHANTIER_TITLE_MAX_LENGTH, { error: messages.tooLong }),
  adresse: text(300),
  codePostal,
  villeNom: text(100),
});
export type ClientChantierInput = z.input<typeof clientChantierSchema>;

/** Relances des devis sans réponse (réglages de l'artisan). */
export const quoteRemindersSchema = z.object({
  days: z.coerce
    .number({ error: messages.quoteReminderDaysInvalid })
    .int({ error: messages.quoteReminderDaysInvalid })
    .min(0, { error: messages.quoteReminderDaysInvalid })
    .max(QUOTE_REMINDER_DAYS_MAX, { error: messages.quoteReminderDaysInvalid }),
  beforeEnd: z.boolean(),
  message: text(QUOTE_REMINDER_MESSAGE_MAX_LENGTH),
});
export type QuoteRemindersInput = z.input<typeof quoteRemindersSchema>;
