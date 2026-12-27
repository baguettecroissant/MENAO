/**
 * Mise en route et réglages de la secrétaire (F-424, ADR 0592) : les étapes qui restent, l'état dit
 * à l'artisan, les codes à composer quand il change de ligne ou de mode, ses horaires en une phrase,
 * les consignes à cocher et le titre d'un devis repris d'un appel. Commun au site et à l'application.
 */
import { rangesOn, type HoursRange, type Weekday } from "./agenda";
import {
  forwardingCodes,
  secretaryLineState,
  type ForwardMode,
  type SecretaryLine,
} from "./secretary-forwarding";

export type SecretarySetupKey = "horaires" | "ligne" | "verifier";

/**
 * Ce qu'il reste à faire pour que la secrétaire réponde et prenne des rendez-vous, dans l'ordre.
 * `next` : l'étape à proposer, null quand tout est prêt.
 */
export function secretarySetup(input: { hours: boolean; line: SecretaryLine }): {
  steps: { key: SecretarySetupKey; done: boolean }[];
  next: SecretarySetupKey | null;
} {
  const state = secretaryLineState(input.line);
  const steps: { key: SecretarySetupKey; done: boolean }[] = [
    { key: "horaires", done: input.hours },
    { key: "ligne", done: state !== "non_branchee" },
    { key: "verifier", done: state === "verifiee" },
  ];
  return { steps, next: steps.find((step) => !step.done)?.key ?? null };
}

export type SecretaryStatus = "en_service" | "attente" | "non_branchee" | "pause";

/** État montré en tête de page : jamais « en service » tant que la ligne n'est pas vérifiée. */
export function secretaryStatus(line: SecretaryLine): SecretaryStatus {
  const state = secretaryLineState(line);
  if (state === "non_branchee") return "non_branchee";
  if (line.paused) return "pause";
  return state === "verifiee" ? "en_service" : "attente";
}

type Forward = { line: string; mode: ForwardMode };

/**
 * Codes à composer pour passer de l'ancien renvoi au nouveau. L'ancien ne s'efface pas tout seul :
 * de « tout le temps » à « quand je ne décroche pas », le téléphone continuerait de ne jamais
 * sonner ; en changeant de ligne, l'ancienne resterait renvoyée (`sameLine` : depuis quel téléphone
 * composer l'annulation). Null si le numéro MENAO est invalide.
 */
export function forwardingSteps(
  before: Forward | null,
  after: Forward,
  target: string,
): { cancel: string | null; sameLine: boolean; activation: string } | null {
  const codes = forwardingCodes(target, after.mode);
  if (!codes) return null;
  const sameLine = !before || before.line === after.line;
  const changed = before !== null && (!sameLine || before.mode !== after.mode);
  return {
    cancel: changed ? (forwardingCodes(target, before.mode)?.deactivation ?? null) : null,
    sameLine,
    activation: codes.activation,
  };
}

const DAY_NAMES = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];

/** « 08:00 » → « 8 h », « 13:30 » → « 13 h 30 ». */
function clock(time: string): string {
  const [h = "0", m = "00"] = time.split(":");
  return Number(m) ? `${Number(h)} h ${m.slice(0, 2)}` : `${Number(h)} h`;
}

/** « lundi à vendredi, 8 h à 12 h et 13 h 30 à 17 h 30 ; samedi, 9 h à 12 h » ; vide sans horaires. */
export function hoursPhrase(hours: readonly HoursRange[]): string {
  const groups: { from: number; to: number; text: string }[] = [];
  for (let day = 1; day <= 7; day += 1) {
    const text = rangesOn(hours, day as Weekday)
      .map((r) => `${clock(r.start)} à ${clock(r.end)}`)
      .join(" et ");
    if (!text) continue;
    const last = groups.at(-1);
    if (last && last.to === day - 1 && last.text === text) last.to = day;
    else groups.push({ from: day, to: day, text });
  }
  return groups
    .map(({ from, to, text }) => {
      const first = DAY_NAMES[from - 1];
      const days =
        from === to ? first : `${first} ${to === from + 1 ? "et" : "à"} ${DAY_NAMES[to - 1]}`;
      return `${days}, ${text}`;
    })
    .join(" ; ");
}

/** Consignes de la secrétaire : 600 caractères au plus (contrainte de la base). */
export const SECRETARY_INSTRUCTIONS_MAX = 600;

/**
 * Coche ou décoche une phrase toute prête dans les consignes : elle s'ajoute sur sa ligne, se retire
 * où qu'elle soit, et le reste du texte ne bouge pas. Inchangé si elle ne tient plus.
 */
export function toggleInstruction(
  text: string,
  idea: string,
  max: number = SECRETARY_INSTRUCTIONS_MAX,
): string {
  if (text.includes(idea)) {
    return text
      .replace(idea, "")
      .split("\n")
      .map((row) => row.replace(/ {2,}/g, " ").trim())
      .filter(Boolean)
      .join("\n");
  }
  const next = text.trim() ? `${text.trim()}\n${idea}` : idea;
  return next.length > max ? text : next;
}

/**
 * Titre proposé pour le chantier d'un appel : le motif du message, sinon la nature des travaux. Le
 * résumé n'est jamais repris : il peut parler de la personne, et le titre va sur le devis.
 */
export function callQuoteTitle(call: {
  reason: string | null;
  summary: string | null;
  details?: { metier?: string };
}): string {
  const raw = (call.reason ?? call.details?.metier ?? "")
    .replace(/^correction[^:]{0,40}:\s*/i, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.\s]+$/, "");
  if (!raw) return "";
  const title = raw.charAt(0).toUpperCase() + raw.slice(1);
  if (title.length <= 80) return title;
  const cut = title.slice(0, 80);
  return cut.slice(0, Math.max(cut.lastIndexOf(" "), 40)).replace(/[\s,;:]+$/, "");
}
