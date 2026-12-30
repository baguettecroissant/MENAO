import {
  LOGEMENT_CHAUFFAGES,
  LOGEMENT_KINDS,
  LOGEMENT_STATUTS,
  LOGEMENT_TYPES,
  LOGEMENT_USAGES,
  type LogementSnapshot,
} from "@menao/core";
import { z } from "zod";
import { messages } from "./messages";

/** Champ facultatif : vide ou absent → null. */
const blank = (v: unknown) => (v === "" || v === undefined ? null : v);
const text = (max: number) =>
  z.preprocess(
    (v) => blank(typeof v === "string" ? v.trim() : v),
    z.string().max(max, { error: messages.tooLong }).nullable(),
  );
const int = (min: number, max: number, error: string) =>
  z.preprocess((v) => {
    const b = blank(typeof v === "string" ? v.trim().replace(/\s/g, "") : v);
    return b === null ? null : Number(b);
  }, z.number({ error }).int({ error }).min(min, { error }).max(max, { error }).nullable());
const choice = <T extends readonly [string, ...string[]]>(values: T) =>
  z.preprocess(blank, z.enum(values).nullable());

/**
 * « Mon logement » (F-237, ADR 0435) : tout est facultatif, l'avancement se lit avec
 * `logementProgress`. Accepte les valeurs d'un formulaire (chaînes) ou de l'application.
 */
export const clientLogementSchema = z.object({
  kind: z.enum(LOGEMENT_KINDS).default("principale"),
  adresse: text(200),
  code_postal: z.preprocess(
    (v) => blank(typeof v === "string" ? v.trim() : v),
    z
      .string()
      .regex(/^[0-9]{5}$/, { error: messages.postalCodeInvalid })
      .nullable(),
  ),
  ville_nom: text(100),
  type: choice(LOGEMENT_TYPES),
  etage: int(0, 60, messages.floorInvalid),
  ascenseur: z.preprocess(
    (v) => (v === "true" || v === "on" ? true : v === "false" ? false : blank(v)),
    z.boolean().nullable(),
  ),
  surface_m2: int(5, 5000, messages.surfaceInvalid),
  pieces: int(1, 50, messages.roomsInvalid),
  annee_construction: int(1000, 2100, messages.yearInvalid),
  chauffage: choice(LOGEMENT_CHAUFFAGES),
  statut: choice(LOGEMENT_STATUTS),
});
/** « Mes logements » (F-477) : le même logement, avec son usage et son nom. */
export const clientHomeSchema = clientLogementSchema
  .omit({ kind: true })
  .extend({ usage: z.enum(LOGEMENT_USAGES), nom: text(80) })
  .refine((home) => home.usage !== "client" || home.nom, {
    path: ["nom"],
    error: messages.homeNameRequired,
  });
export type ClientHomeInput = z.output<typeof clientHomeSchema>;
export type ClientLogementInput = z.output<typeof clientLogementSchema>;

/** Copie du logement jointe à la demande (`projects.logement`), lue côté artisan. */
export const logementSnapshotSchema: z.ZodType<LogementSnapshot> = z.object({
  type: z.string().nullable().optional(),
  etage: z.number().nullable().optional(),
  ascenseur: z.boolean().nullable().optional(),
  surface_m2: z.number().nullable().optional(),
  pieces: z.number().nullable().optional(),
  annee_construction: z.number().nullable().optional(),
  chauffage: z.string().nullable().optional(),
  statut: z.string().nullable().optional(),
});
