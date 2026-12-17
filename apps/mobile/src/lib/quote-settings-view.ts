import {
  formatCoefficient,
  formatPercentBp,
  paymentScheduleError,
  retentionPercentValid,
  type DocumentStyle,
  type QuoteRetention,
} from "@menao/core";
import { messages } from "@menao/validation";
import { fr } from "@/i18n/fr";
import { formatCents, formatCentsWhole } from "./format";

/**
 * « Mes réglages de devis » (lot 116, F-307) : résumés des trois blocs, échéanciers tout faits et
 * choix des relances, sans réseau ni composant (testés seuls). Les calculs restent dans
 * @menao/core.
 */

const t = fr.proQuoteSettings;
const s = t.summary;

/** Clé d'un échéancier tout fait, ou « custom » (« Sur mesure »). */
export type SchedulePresetKey = (typeof t.conditions.presets)[number]["key"] | "custom";

/** Prix de l'heure : « 55 € », ou au centime s'il en a (« 55,50 € »). */
export function formatHourPrice(cents: number): string {
  return cents % 100 === 0 ? formatCentsWhole(cents) : formatCents(cents);
}

/** « 55 € de l'heure · fournitures × 1,30 · brouillon automatique ». */
export function pricesSummary(input: {
  hourPriceCents: number | null;
  coefBp: number;
  autoDraft: boolean;
  /** Brouillon automatique compris dans la formule : sinon, il n'est pas cité. */
  autoDraftAllowed: boolean;
}): string {
  return [
    input.hourPriceCents === null ? s.hourMissing : s.hour(formatHourPrice(input.hourPriceCents)),
    s.coef(formatCoefficient(input.coefBp)),
    input.autoDraftAllowed ? (input.autoDraft ? s.autoOn : s.autoOff) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Validité écrite en toutes lettres : « 30 jours », « 2 mois ». */
export function validityLabel(days: number): string {
  return t.validity[days] ?? t.validityDays(days);
}

/** Taux proposé : « TVA 10 % », « TVA selon la ligne », ou « Sans TVA » en franchise. */
export function vatLabel(vatExempt: boolean, vatBp: number | null): string {
  if (vatExempt) return s.vatExempt;
  return vatBp === null ? s.vatNone : s.vat(`${formatPercentBp(vatBp)} %`);
}

/** Échéancier tout fait qui correspond aux parts, ou « custom ». */
export function schedulePreset(deposit: number, start: number): SchedulePresetKey {
  return (
    t.conditions.presets.find((p) => p.deposit === deposit && p.start === start)?.key ?? "custom"
  );
}

/**
 * Échéancier en parts : « 30 / 40 / 30 », « 30 / 70 », « Sans acompte » ; le solde est toujours
 * le reste (CLAUDE.md règle 5).
 */
export function scheduleLabel(deposit: number, start: number): string {
  const preset = t.conditions.presets.find((p) => p.deposit === deposit && p.start === start);
  if (preset) return preset.label;
  const rest = 100 - deposit - start;
  return start === 0 ? `${deposit} / ${rest}` : `${deposit} / ${start} / ${rest}`;
}

/**
 * « TVA 10 % · 30 jours · 30 / 40 / 30 · relance après 3 jours », puis la retenue de garantie par
 * défaut quand il y en a une (« retenue 5 % », « caution bancaire »).
 */
export function conditionsSummary(input: {
  vatExempt: boolean;
  defaultVatBp: number | null;
  validityDays: number;
  deposit: number;
  start: number;
  reminderDays: number;
  retention?: QuoteRetention;
}): string {
  return [
    vatLabel(input.vatExempt, input.defaultVatBp),
    validityLabel(input.validityDays),
    scheduleLabel(input.deposit, input.start),
    s.reminder(input.reminderDays),
    retentionSummary(input.retention ?? null),
  ]
    .filter(Boolean)
    .join(" · ");
}

/** Retenue de garantie par défaut (F-308) : « retenue 5 % », « caution bancaire », ou null. */
export function retentionSummary(retention: QuoteRetention): string | null {
  if (!retention) return null;
  return retention.mode === "caution" ? s.caution : s.retention(retention.percent);
}

/** Taux saisi (« 3 ») : entier de 1 à 5 (@menao/core), sinon null (le champ reste en erreur). */
export function retentionPercentInput(text: string): number | null {
  const value = text.trim();
  if (!/^\d+$/.test(value)) return null;
  const percent = Number(value);
  return retentionPercentValid(percent) ? percent : null;
}

/**
 * Colonnes des réglages pour la retenue par défaut, écrites ensemble (contrainte de la base :
 * taux seulement pour une retenue).
 */
export function retentionColumns(retention: QuoteRetention): {
  default_retention_mode: "retenue" | "caution" | null;
  default_retention_percent: number | null;
} {
  return {
    default_retention_mode: retention?.mode ?? null,
    default_retention_percent: retention?.mode === "retenue" ? retention.percent : null,
  };
}

/** « Classique · Bleu MENAO · logo ». */
export function documentSummary(style: DocumentStyle, hasLogo: boolean): string {
  const d = t.document;
  return [
    d.templates[style.template].name,
    d.colors[style.color],
    hasLogo ? s.logo : s.noLogo,
  ].join(" · ");
}

/** Délais de relance proposés (2, 3 et 7 jours), avec le délai actuel s'il est autre. */
export const REMINDER_DAY_CHOICES = [2, 3, 7] as const;
export function reminderChoices(current: number): number[] {
  const base: number[] = [...REMINDER_DAY_CHOICES];
  return current > 0 && !base.includes(current) ? [...base, current].sort((a, b) => a - b) : base;
}

/** Part saisie : champ vide = 0 % (pas de tranche), comme l'indique l'envoi du devis. */
export function percentText(text: string): string {
  return text.trim() === "" ? "0" : text.trim();
}

/** Part saisie (« 30 ») : entier (vide = 0), ou null si elle est invalide. */
export function percentInput(text: string): number | null {
  const value = percentText(text);
  return /^\d{1,2}$/.test(value) ? Number(value) : null;
}

/**
 * Parts à montrer sur l'exemple : celles saisies si l'échéancier est valable, sinon le dernier
 * échéancier valable (l'aperçu ne montre jamais un solde négatif).
 */
export function previewSchedule(
  depositText: string,
  startText: string,
  fallback: { deposit: number; start: number },
): { deposit: number; start: number } {
  const deposit = percentInput(depositText);
  const start = percentInput(startText);
  if (deposit === null || start === null || paymentScheduleError(deposit, start)) return fallback;
  return { deposit, start };
}

/**
 * Échéancier saisi : la part fautive et le message de la règle enfreinte, ou null s'il est
 * valable (un solde nul est reproché à la part du démarrage, comme sur le site).
 */
export function scheduleProblem(
  depositText: string,
  startText: string,
): { field: "deposit" | "start"; message: string } | null {
  const deposit = percentInput(depositText);
  const start = percentInput(startText);
  if (deposit === null) return { field: "deposit", message: messages.depositInvalid };
  if (start === null) return { field: "start", message: messages.startPercentInvalid };
  switch (paymentScheduleError(deposit, start)) {
    case "acompte":
      return { field: "deposit", message: messages.depositInvalid };
    case "demarrage":
      return { field: "start", message: messages.startPercentInvalid };
    case "solde":
      return { field: "start", message: messages.scheduleNoBalance };
    default:
      return null;
  }
}
