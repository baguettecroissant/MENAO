import {
  helpStepKey,
  isGuideStepKey,
  type GuideStepKey,
  type HelpCalendar,
  type HelpFacts,
  type HelpRequest,
} from "@menao/core";
import { z } from "zod";

/**
 * « Besoin d'aide ? » et « À appeler » (F-338, ADR 0521) : réponses de la base (my_help,
 * request_help, team_call_list), relues avant l'affichage.
 */
const nullableText = z
  .string()
  .nullish()
  .transform((v) => v || null);

const calendarSchema = z
  .object({
    aujourdhui_jusqua: nullableText,
    prochaine_ouverture: nullableText,
    creneaux: z.array(z.string()).catch([]),
    creneaux_visio: z.array(z.string()).catch([]),
  })
  .transform((c): HelpCalendar => ({
    todayUntil: c.aujourdhui_jusqua,
    nextOpening: c.prochaine_ouverture,
    slots: c.creneaux,
    visioSlots: c.creneaux_visio,
  }));

const requestSchema = z
  .object({
    moyen: z.enum(["telephone", "visio"]),
    etape: z.unknown(),
    telephone: nullableText,
    heure: nullableText,
    attendue: z.string(),
    sans_reponse: z.boolean(),
    lien: nullableText,
  })
  .transform((r): HelpRequest => ({
    channel: r.moyen,
    step: helpStepKey(r.etape),
    phone: r.telephone,
    at: r.heure,
    dueAt: r.attendue,
    missed: r.sans_reponse,
    meetUrl: r.lien,
  }));

export type HelpState = {
  calendar: HelpCalendar;
  /** La visio est proposée (lien de la salle enregistré par l'équipe). */
  visio: boolean;
  phone: string | null;
  request: HelpRequest | null;
};

export const helpStateSchema = z.unknown().transform((value, ctx): HelpState => {
  const calendar = calendarSchema.safeParse(value);
  const rest = z
    .object({ visio: z.boolean(), telephone: nullableText, demande: requestSchema.nullish() })
    .safeParse(value);
  if (!calendar.success || !rest.success) {
    ctx.addIssue({ code: "custom", message: "Aide indisponible" });
    return z.NEVER;
  }
  return {
    calendar: calendar.data,
    visio: rest.data.visio,
    phone: rest.data.telephone,
    request: rest.data.demande ?? null,
  };
});

const noteSchema = z
  .object({ le: z.string(), texte: z.string(), auteur: nullableText })
  .transform((n) => ({ at: n.le, text: n.texte, author: n.auteur }));
export type HelpNote = z.infer<typeof noteSchema>;

const card = {
  artisan_id: z.string(),
  nom: z.string().nullish(),
  personne: nullableText,
  metier: nullableText,
  commune: nullableText,
  telephone: nullableText,
  etapes: z.array(z.object({ key: z.string(), done: z.boolean() })),
  contrat: nullableText,
  attestations: z.array(z.string()),
  stripe: z.boolean(),
  refuses: z.array(z.string()),
  commercial: nullableText,
  notes: z.array(noteSchema),
};
type RawCard = z.infer<z.ZodObject<typeof card>>;
/**
 * Étapes de la base, avec « Les formules » (F-503) à sa place, juste avant la charte : « Étape 4 sur
 * 7 » est le même numéro que sur l'écran de l'artisan. Rien à faire avec lui : elle compte faite.
 */
const guideStepsOf = (etapes: RawCard["etapes"]): HelpFacts["steps"] => {
  const steps = etapes.filter((s): s is { key: GuideStepKey; done: boolean } =>
    isGuideStepKey(s.key),
  );
  const charter = steps.findIndex((s) => s.key === "charte");
  if (charter < 0 || !steps.some((s) => s.key === "formule")) return steps;
  return [...steps.slice(0, charter), { key: "tarifs", done: true }, ...steps.slice(charter)];
};
const facts = (c: RawCard): HelpFacts => ({
  steps: guideStepsOf(c.etapes),
  contract: c.contrat,
  attestations: c.attestations,
  stripeStarted: c.stripe,
  refused: c.refuses,
});
const identity = (c: RawCard) => ({
  artisanId: c.artisan_id,
  name: c.nom ?? "",
  person: c.personne,
  trade: c.metier,
  city: c.commune,
  phone: c.telephone,
  commercial: c.commercial,
  notes: c.notes,
  facts: facts(c),
});

const handler = {
  responsable_nom: nullableText,
  a_moi: z.boolean().nullish(),
  responsable: nullableText,
};

const helpLineSchema = z
  .object({
    ...card,
    ...handler,
    id: z.string(),
    moyen: z.enum(["telephone", "visio"]),
    etape: z.unknown(),
    heure: nullableText,
    attendue: z.string(),
    demande_le: z.string(),
    origine: z.enum(["artisan", "equipe"]),
    essais: z.number(),
  })
  .transform((l) => ({
    ...identity(l),
    kind: "demande" as const,
    id: l.id,
    channel: l.moyen,
    step: helpStepKey(l.etape),
    at: l.heure,
    dueAt: l.attendue,
    askedAt: l.demande_le,
    byTeam: l.origine === "equipe",
    attempts: l.essais,
    handled: l.responsable !== null,
    handler: l.responsable_nom,
    mine: l.a_moi === true,
  }));

const callbackSchema = z
  .object({
    ...handler,
    ticket_id: z.string(),
    nom: z.string().nullish(),
    metier: nullableText,
    commune: nullableText,
    motif: nullableText,
    par_telephone: z.boolean(),
    telephone: nullableText,
    email: nullableText,
    demande_le: z.string(),
    attendue: z.string(),
    notes: z.array(noteSchema),
  })
  .transform((l) => ({
    kind: "rappel" as const,
    id: l.ticket_id,
    name: l.nom ?? "",
    trade: l.metier,
    city: l.commune,
    reason: l.motif,
    byPhone: l.par_telephone,
    phone: l.telephone,
    email: l.email,
    askedAt: l.demande_le,
    dueAt: l.attendue,
    notes: l.notes,
    handled: l.responsable !== null,
    handler: l.responsable_nom,
    mine: l.a_moi === true,
  }));

const stalledSchema = z
  .object({ ...card, depuis: z.string(), relances: z.number() })
  .transform((l) => ({
    ...identity(l),
    kind: "bloque" as const,
    id: l.artisan_id,
    since: l.depuis,
    reminders: l.relances,
  }));

export type HelpLine = z.infer<typeof helpLineSchema>;
export type CallbackLine = z.infer<typeof callbackSchema>;
export type StalledLine = z.infer<typeof stalledSchema>;
export type CallLine = HelpLine | CallbackLine | StalledLine;

export const callListSchema = z
  .object({
    visio: nullableText,
    calendrier: calendarSchema,
    demandes: z.array(helpLineSchema),
    rappels: z.array(callbackSchema),
    bloques: z.array(stalledSchema),
    regles: z.number(),
  })
  .transform((l) => ({
    meetUrl: l.visio,
    calendar: l.calendrier,
    requests: l.demandes,
    callbacks: l.rappels,
    stalled: l.bloques,
    solvedToday: l.regles,
  }));
export type CallList = z.infer<typeof callListSchema>;
