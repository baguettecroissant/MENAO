import { CHANTIER_STATUSES, REQUEST_REPORT_REASONS, REQUEST_REPORT_STATUSES } from "@menao/core";
import { z } from "zod";
import { logementSnapshotSchema } from "./logement";

/**
 * Détail d'une demande vu par l'artisan (fonction artisan_request_detail, F-17) : coordonnées et
 * adresse exacte seulement une fois le rendez-vous fixé (décision C, ADR 0014). Partagé par le
 * site et l'application.
 */
export const requestDetailSchema = z.object({
  id: z.string(),
  status: z.enum(["envoyee", "acceptee", "refusee", "expiree", "annulee"]),
  created_at: z.string(),
  expires_at: z.string(),
  refusal_reason: z.string().nullable(),
  callback_mode: z.enum(["des_que_possible", "plage"]),
  callback_from: z.string().nullable(),
  callback_to: z.string().nullable(),
  message: z.string().nullable(),
  description: z.string(),
  summary: z.string().nullable(),
  // Demande reformulée par l'IA et budget approximatif (ADR 0163), absents des anciennes réponses.
  artisan_brief: z.string().nullable().catch(null),
  budget: z
    .enum(["moins_1000", "1000_5000", "5000_15000", "15000_50000", "plus_50000"])
    .nullable()
    .catch(null),
  trade: z.string().nullable(),
  // Demande venue de la zone élargie (ADR 0165).
  hors_zone: z.boolean().catch(false),
  // Autres métiers du même chantier (ADR 0167).
  autres_metiers: z.array(z.string()).catch([]),
  lieu_type: z.enum(["appartement", "maison", "jardin", "entreprise"]).nullable(),
  surface: z.enum(["moins_10", "10_20", "20_50", "plus_50"]).nullable(),
  rooms: z.array(z.string()),
  work_types: z.array(z.string()),
  urgence: z.boolean(),
  // Logement du particulier joint à la demande (F-237, ADR 0435), absent des anciennes réponses.
  logement: logementSnapshotSchema.nullable().catch(null),
  date_mode: z.enum(["des_que_possible", "date", "inconnue"]),
  date_souhaitee: z.string().nullable(),
  ville_nom: z.string().nullable(),
  code_postal: z.string().nullable(),
  adresse: z.string().nullable(),
  lat: z.number().nullable(),
  lon: z.number().nullable(),
  photos: z.array(z.string()),
  client: z.object({
    first_name: z.string().nullable(),
    last_name: z.string().nullable(),
    phone: z.string().nullable(),
    email: z.string().nullable(),
    // Photo de profil du particulier (ADR 0360), une fois la demande acceptée.
    avatar_path: z.string().nullable().optional(),
  }),
  chantier_id: z.string().nullable(),
  // Lot 117 (ADR 0501) : numéro vérifié par SMS, artisans contactés, signalement et essais de
  // contact tracés (demande acceptée), absents des anciennes réponses.
  phone_verified: z.boolean().catch(false),
  artisans_contactes: z.number().nullable().catch(null),
  signalement: z
    .object({
      motif: z.enum(REQUEST_REPORT_REASONS),
      statut: z.enum(REQUEST_REPORT_STATUSES),
      cree_le: z.string(),
      decide_le: z.string().nullable(),
      auto: z.boolean(),
    })
    .nullable()
    .catch(null),
  essais: z
    .object({
      messages: z.number(),
      calls: z.number(),
      first_at: z.string().nullable(),
      last_at: z.string().nullable(),
      client_replied: z.boolean(),
    })
    .nullable()
    .catch(null),
});
export type RequestDetail = z.infer<typeof requestDetailSchema>;

/** Signalement d'une demande par l'artisan (lot 117, ADR 0501). */
export const requestReportSchema = z.object({
  reason: z.enum(REQUEST_REPORT_REASONS),
  detail: z
    .string()
    .trim()
    .max(1000)
    .transform((value) => value || null),
});
export type RequestReportInput = z.infer<typeof requestReportSchema>;

/** Code reçu par SMS : 6 chiffres (espaces tolérés). */
export const phoneCodeSchema = z
  .string()
  .transform((value) => value.replace(/\s/g, ""))
  .pipe(z.string().regex(/^\d{6}$/));

/** Réponse de artisan_request_detail lue et contrôlée ; null si elle est absente ou inattendue. */
export function parseRequestDetail(data: unknown): RequestDetail | null {
  const parsed = requestDetailSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}

/**
 * Détail d'un chantier de l'artisan (fonction artisan_chantier_detail, F-18, F-22) : demande
 * d'origine, état, date de démarrage, rendez-vous et notes privées.
 */
export const artisanChantierDetailSchema = requestDetailSchema.extend({
  // Chantier venu d'une demande MENAO ou créé pour un client du carnet (F-285, ADR 0480).
  origin: z.enum(["menao", "client"]).catch("menao"),
  carnet: z
    .object({
      client_id: z.string(),
      kind: z.enum(["particulier", "pro"]),
      display_name: z.string(),
      company_name: z.string().nullable(),
      siren: z.string().nullable(),
    })
    .nullable()
    .catch(null),
  // Suivi d'ouverture du dernier devis envoyé : lien et espace du particulier (F-306, ADR 0498).
  liens: z
    .object({
      quote_id: z.string(),
      opened_at: z.string().nullable(),
      last_opened_at: z.string().nullable(),
      open_count: z.number(),
    })
    .nullable()
    .catch(null),
  chantier: z.object({
    id: z.string(),
    status: z.enum(CHANTIER_STATUSES),
    title: z.string(),
    created_at: z.string(),
    start_at: z.string().nullable(),
    cancelled_at: z.string().nullable(),
  }),
  appointment: z
    .object({
      starts_at: z.string(),
      status: z.enum(["planifie", "annule", "effectue"]),
      notes: z.string().nullable(),
    })
    .nullable(),
});
export type ArtisanChantierDetail = z.infer<typeof artisanChantierDetailSchema>;

/** Réponse de artisan_chantier_detail lue et contrôlée ; null si elle est absente ou inattendue. */
export function parseArtisanChantierDetail(data: unknown): ArtisanChantierDetail | null {
  const parsed = artisanChantierDetailSchema.safeParse(data);
  return parsed.success ? parsed.data : null;
}
