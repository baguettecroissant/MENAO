import { apeLabel, isTourOutcome, prospectTradeCodes, type TourOutcome } from "@menao/core";
import { fr } from "@/i18n/fr";

/** Une ligne de l'agenda du conseiller (`commercial_agenda`, F-514). */
export type AgendaEntry = {
  source: "agenda" | "manon" | "tournee";
  id: string;
  kind: "rdv" | "appel" | "perso" | "tournee";
  starts_at: string;
  minutes: number;
  name: string | null;
  contact: string | null;
  trade: string | null;
  ape_code: string | null;
  city: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  note: string | null;
  lat: number | null;
  lng: number | null;
  status: "prevu" | "en_cours" | "fait";
  outcome: TourOutcome | null;
  prospect_id: string | null;
  artisan_id: string | null;
  stops: number | null;
};

export type TodoKind = "tache" | "suite" | "relance" | "fin_essai" | "bloque" | "lien";
export type TodoAction = "appeler" | "fiche" | "presentation" | "tournee" | "rdv";

/** Une ligne de « À faire » (`commercial_todo`, F-514). */
export type TodoItem = {
  /** « relance:<id> », « tache:<id> »… : ce que l'on coche. */
  subject: string;
  kind: TodoKind;
  due_on: string;
  at: string | null;
  name: string | null;
  contact: string | null;
  phone: string | null;
  title: string | null;
  detail: string | null;
  action: TodoAction | null;
  steps: string[];
  prospect_id: string | null;
  artisan_id: string | null;
  source: string | null;
};

const rows = (raw: unknown): Record<string, unknown>[] =>
  Array.isArray(raw) ? raw.filter((r) => r && typeof r === "object") : [];

export const parseAgenda = (raw: unknown): AgendaEntry[] =>
  rows(raw)
    .filter((r) => typeof r.id === "string" && typeof r.starts_at === "string")
    .map((r) => ({
      ...(r as unknown as AgendaEntry),
      outcome: isTourOutcome(r.outcome) ? r.outcome : null,
    }));

export const parseTodo = (raw: unknown): TodoItem[] =>
  rows(raw)
    .filter((r) => typeof r.subject === "string" && typeof r.due_on === "string")
    .map((r) => ({
      ...(r as unknown as TodoItem),
      steps: Array.isArray(r.steps) ? (r.steps as string[]) : [],
    }));

const HEATING = /^43\.?22B$/;
const tradeOfApe = (ape: string | null) => {
  if (ape && HEATING.test(ape)) return fr.advisor.heating;
  return fr.advisor.trade[prospectTradeCodes(ape)[0] ?? ""] ?? apeLabel(ape);
};
/** Métier lisible : celui de l'artisan, sinon celui que dit l'activité du registre. */
export const tradeOf = (x: { trade: string | null; ape_code?: string | null }): string | null =>
  (x.trade && (fr.advisor.trade[x.trade] ?? x.trade)) || tradeOfApe(x.ape_code ?? null) || null;

/** Métier pour choisir la façade du garage. */
export const facadeTrade = (x: { trade: string | null; ape_code?: string | null }) =>
  x.trade ?? prospectTradeCodes(x.ape_code ?? null)[0] ?? null;
