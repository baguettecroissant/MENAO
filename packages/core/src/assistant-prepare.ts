/**
 * Ce que l'assistante prépare toute seule (F-483, ADR 0644) : l'avis sur une demande et ses
 * créneaux, la réponse à un client, la relance d'un devis, sa relecture. Les faits sont calculés
 * ici, jamais par le modèle ; la base décide de l'heure du départ et revérifie tout avant.
 */
import { agentEuros } from "./agent-quote";
import {
  addDays,
  type AgendaItem,
  type Absence,
  absenceOn,
  daysBetween,
  type HoursRange,
  parisDateTime,
  suggestSlots,
  weekdayOf,
} from "./agenda";
import type { ReviewFigure } from "./business-review";
import { BUDGET_RANGES_CENTS, jobRangesOverlap } from "./job-size";
import { normalizeDesignation } from "./quote-draft";
import type { PastQuote } from "./quote-suggestions";
import { agentDay, agentInstant, agentTime } from "./space-agent-values";
import { type AgentWorkSlot, shiftWorkDays } from "./space-agent-work";

// ---------------------------------------------------------------------------
// Confiance
// ---------------------------------------------------------------------------

/** Ce qu'elle peut faire seule si l'artisan le décide, dans l'ordre des réglages. */
export const TRUST_GESTURES = [
  "rappel",
  "retard",
  "reponse",
  "nouvelles",
  "relance",
  "creneaux",
] as const;
export type TrustGesture = (typeof TRUST_GESTURES)[number];

/** Temps pour annuler, en minutes. */
export const TRUST_DELAYS = [2, 10, 30] as const;
export type TrustDelay = (typeof TRUST_DELAYS)[number];

export type AgentTrust = {
  /** « Faire seule » ouvert par l'équipe MENAO ; sinon elle demande toujours, et le choix est caché. */
  ouverte: boolean;
  seule: Record<TrustGesture, boolean>;
  delai: TrustDelay;
};

/**
 * Réglages rendus par la base. Tout est sur « Me demander », sauf le rappel de la veille, que MENAO
 * envoie déjà. `null` : base pas encore à jour, les réglages ne se montrent pas.
 */
export function parseAgentTrust(raw: unknown): AgentTrust | null {
  const r = raw as
    { confiance?: unknown; delai?: unknown; seule_ouverte?: unknown } | null | undefined;
  if (!r || typeof r !== "object" || !r.confiance || typeof r.confiance !== "object") return null;
  const given = r.confiance as Record<string, unknown>;
  return {
    ouverte: r.seule_ouverte === true,
    seule: Object.fromEntries(
      TRUST_GESTURES.map((g) => [g, given[g] === true || (g === "rappel" && given[g] !== false)]),
    ) as Record<TrustGesture, boolean>,
    delai: TRUST_DELAYS.find((d) => d === r.delai) ?? 10,
  };
}

// ---------------------------------------------------------------------------
// Ce qui est prêt
// ---------------------------------------------------------------------------

export const PREPARATION_KINDS = [
  "creneaux",
  "reponse",
  "relance",
  "rappel",
  "nouvelles",
  "retard",
  "devis",
  "tresorerie",
  "marge",
  "bilan",
  "conseil",
  "trous",
  "meteo",
] as const;
export type PreparationKind = (typeof PREPARATION_KINDS)[number];

/** Ce qu'elle surveille pour l'entreprise (F-486) : ça se lit, rien ne part. */
export const WATCH_KINDS = ["tresorerie", "marge", "bilan", "conseil", "trous", "meteo"] as const;
export type WatchKind = (typeof WATCH_KINDS)[number];
export const isWatch = (geste: PreparationKind): geste is WatchKind =>
  (WATCH_KINDS as readonly string[]).includes(geste);

export type AdviceReason = { texte: string; attention?: boolean };
export type AdviceSlot = { debut: string; detail: string };
/** Un jour du mini planning : travaillé, libéré, ajouté, ou rien. */
export type PlanDay = { date: string; etat: "travail" | "libere" | "ajoute" | "vide" };
export type PlanChange = { avant: PlanDay[]; apres: PlanDay[]; fin: string };

export type PreparationView = {
  /** « Demande d'Inès ». */
  de: string;
  titre: string;
  /** Ce qu'elle en dit à l'artisan. */
  dit: string;
  /** Demande : elle conseille de la prendre, ou de la regarder de près. */
  conseil?: "prendre" | "regarder";
  raisons?: AdviceReason[];
  creneaux?: AdviceSlot[];
  /** Message au client, modifiable. */
  texte?: string;
  max?: number;
  plan?: PlanChange;
  /** Client sans compte MENAO : le message part de son téléphone. */
  sms?: string;
  /** Réponse simple, vérifiée dans le devis ou l'agenda. */
  simple?: boolean;
  /** Devis : points à voir. */
  points?: string[];
  /** Prénom du client. */
  client?: string;
  /** Surveillance : ses chiffres, ce qu'elle peut faire ensuite, et l'écran où le voir. */
  chiffres?: ReviewFigure[];
  gestes?: { texte: string; demande: string }[];
  ecran?: "argent" | "agenda" | "chantier";
};

export type Preparation = {
  id: string;
  geste: PreparationKind;
  statut: "prete" | "programmee" | "partie" | "annulee" | "echec";
  view: PreparationView;
  /** Message tel qu'il part, corrigé ou non. */
  texte: string | null;
  seule: boolean;
  /** Heure du départ, ou du départ passé. */
  le: string | null;
  /** Depuis quand le départ est décidé (compte à rebours). */
  depuis: string | null;
  demande: string | null;
  chantier: string | null;
};
export type PreparationBoard = {
  pretes: Preparation[];
  /** Vont partir : on peut encore annuler. */
  partent: Preparation[];
  /** Faites aujourd'hui, la dernière d'abord. */
  faites: Preparation[];
  /** « Je m'en occupe ? », après dix accords sans rien changer. */
  proposition: { geste: TrustGesture; nombre: number } | null;
  /** Point du matin envoyé aujourd'hui. */
  matin: string | null;
};

export const NO_PREPARATIONS: PreparationBoard = {
  pretes: [],
  partent: [],
  faites: [],
  proposition: null,
  matin: null,
};

/** « Demande de Nicolas », « Demande d'Inès ». */
export const ofName = (what: string, name: string) =>
  `${what} ${/^[aeiouyàâéèêëîïôûüœh]/i.test(name) ? "d'" : "de "}${name}`;

const str = (value: unknown) => (typeof value === "string" && value ? value : null);
const list = (value: unknown) => (Array.isArray(value) ? (value as Record<string, unknown>[]) : []);

function parseOne(raw: Record<string, unknown>): Preparation[] {
  const id = str(raw.id);
  const geste = PREPARATION_KINDS.find((k) => k === raw.geste);
  const view = raw.view as PreparationView | null;
  if (!id || !geste || !view?.titre) return [];
  return [
    {
      id,
      geste,
      statut: raw.statut as Preparation["statut"],
      view,
      texte: str(raw.texte) ?? view.texte ?? null,
      seule: raw.seule === true,
      le: str(raw.le),
      depuis: str(raw.depuis),
      demande: str(raw.demande),
      chantier: str(raw.chantier),
    },
  ];
}

/** `null` : base pas encore à jour, ou compte sans assistante. */
export function parsePreparations(raw: unknown): PreparationBoard | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const offer = r.proposition as { geste?: unknown; nombre?: unknown } | null;
  const geste = TRUST_GESTURES.find((g) => g === offer?.geste);
  return {
    pretes: list(r.pretes).flatMap(parseOne),
    partent: list(r.partent).flatMap(parseOne),
    faites: list(r.faites).flatMap(parseOne),
    proposition: geste ? { geste, nombre: Number(offer?.nombre) || 10 } : null,
    matin: str(r.matin),
  };
}

/** Ligne du journal : « Relance pour Camille » qui va partir, « Relance envoyée à Camille » ensuite. */
export function preparationSaid(
  p: Pick<Preparation, "geste" | "view" | "statut">,
  gone = p.statut === "partie",
): string {
  const who = p.view.client?.trim() || "votre client";
  const count = p.view.creneaux?.length ?? 0;
  const slots = count === 1 ? "Créneau" : "Créneaux";
  switch (p.geste) {
    case "creneaux":
      return gone ? `${slots} envoyé${count === 1 ? "" : "s"} à ${who}` : `${slots} pour ${who}`;
    case "reponse":
      return gone ? `Message envoyé à ${who}` : `Message pour ${who}`;
    case "relance":
      return gone ? `Relance envoyée à ${who}` : `Relance pour ${who}`;
    case "rappel":
      return gone ? `Rendez-vous rappelé à ${who}` : `Rappel du rendez-vous pour ${who}`;
    case "nouvelles":
      return gone ? `Nouvelles envoyées à ${who}` : `Nouvelles pour ${who}`;
    case "devis":
      return `${ofName("Devis", who)} relu`;
    default:
      return p.view.titre;
  }
}

/** Quand ça part : « dans 10 min », « à 8 h », « demain à 8 h », « lundi 4 janvier à 8 h ». */
export function departureSaid(at: string, now: Date): string {
  const wait = Date.parse(at) - now.getTime();
  if (wait < 60 * 60_000) return `dans ${Math.max(1, Math.round(wait / 60_000))} min`;
  const there = parisDateTime(new Date(at));
  const time = agentTime(
    `${Math.floor(there.minutes / 60)}:${String(there.minutes % 60).padStart(2, "0")}`,
  );
  const days = daysBetween(parisDateTime(now).date, there.date);
  return `${days === 0 ? "" : days === 1 ? "demain " : `${agentDay(there.date)} `}à ${time}`;
}

// ---------------------------------------------------------------------------
// Avis sur une demande
// ---------------------------------------------------------------------------

/** Repérage amiante avant travaux : logements au permis de construire d'avant le 1er juillet 1997. */
const ASBESTOS_YEAR = 1997;
const ADVICE_SLOTS = 3;
/** Métiers et mots qui touchent à la dépose d'un logement ancien. */
const REMOVAL = /salle d[e']|cuisine|carrelage|sol|toiture|façade|dépos|démol|rénov|cloison/i;

export type RequestFacts = {
  km: number | null;
  horsZone: boolean;
  urgence: boolean;
  budget: string | null;
  /** Taille estimée par MENAO, faute de budget. */
  size: { minCents: number; maxCents: number | null } | null;
  /** Taille de chantiers voulue par l'artisan. */
  jobRange: { minCents: number; maxCents: number | null };
  /** Devis signés du même métier, en centimes TTC, le plus récent d'abord. */
  signedCents: readonly number[];
  description: string;
  annee: number | null;
};

/** « Votre matinée est libre », « Après votre journée à Nice ». */
export function slotContext(start: Date, items: readonly AgendaItem[]): string {
  const at = parisDateTime(start);
  const same = items
    .filter((i) => parisDateTime(new Date(i.start)).date === at.date && i.kind !== "propose")
    .map((i) => ({ ...i, from: parisDateTime(new Date(i.start)).minutes }));
  const before = same
    .filter((i) => i.from + i.durationMinutes <= at.minutes)
    .sort((a, b) => b.from - a.from)[0];
  if (before) {
    const what = before.kind === "chantier" || before.kind === "demarrage" ? "journée" : "visite";
    const town = before.place?.replace(/^\d{5}\s+/, "");
    return before.kind === "occupe" || before.kind === "creneau" || !town
      ? "Après votre rendez-vous"
      : `Après votre ${what} à ${town}`;
  }
  const morning = at.minutes < 13 * 60;
  const half = same.filter((i) => i.from < 13 * 60 === morning);
  if (half.length === 0) return morning ? "Votre matinée est libre" : "Votre après-midi est libre";
  return "Avant votre premier rendez-vous";
}

/** Trois créneaux libres, sur trois jours différents si possible, et pourquoi ils vont bien. */
export function adviceSlots(input: {
  hours: readonly HoursRange[];
  absences: readonly Absence[];
  items: readonly AgendaItem[];
  now: Date;
}): AdviceSlot[] {
  const found = suggestSlots({
    hours: input.hours,
    absences: input.absences,
    busy: input.items,
    now: input.now,
    count: 8,
    preferFree: true,
  });
  // Matin, après-midi, matin, sur trois jours : un client qui travaille trouve le sien.
  const morning = (d: Date) => parisDateTime(d).minutes < 13 * 60;
  const kept: Date[] = [];
  const pick = (fits: (d: Date) => boolean) => {
    const days = kept.map((d) => parisDateTime(d).date);
    const next = found.find(
      (d) => !kept.includes(d) && !days.includes(parisDateTime(d).date) && fits(d),
    );
    if (next) kept.push(next);
  };
  pick(() => true);
  pick((d) => !!kept[0] && morning(d) !== morning(kept[0]));
  while (kept.length < ADVICE_SLOTS) {
    const before = kept.length;
    pick(() => true);
    if (kept.length === before) break;
  }
  return [...kept, ...found.filter((d) => !kept.includes(d))]
    .slice(0, ADVICE_SLOTS)
    .sort((a, b) => a.getTime() - b.getTime())
    .map((d) => ({ debut: d.toISOString(), detail: slotContext(d, input.items) }));
}

/** Ordre de grandeur, pas un montant au centime : « 5 700 € ». */
const around = (cents: number) => {
  const step = cents < 100_000 ? 1_000 : cents < 1_000_000 ? 10_000 : 100_000;
  return agentEuros(Math.round(cents / step) * step);
};

/** Avis calculé : le modèle ne peut que le rendre plus prudent. */
export function requestAdvice(
  facts: RequestFacts,
  slots: readonly AdviceSlot[],
): { conseil: "prendre" | "regarder"; raisons: AdviceReason[] } {
  const raisons: AdviceReason[] = [];
  const first = slots[0];
  const free = first
    ? `votre premier créneau libre est ${agentInstant(first.debut)}`
    : "votre agenda est plein pour trois semaines";
  if (facts.horsZone) {
    raisons.push({
      texte: facts.km
        ? `À ${facts.km} km, en dehors de votre zone`
        : "En dehors de votre zone d'intervention",
      attention: true,
    });
  } else if (facts.km !== null) {
    raisons.push({ texte: `À ${Math.max(1, facts.km)} km, et ${free}`, attention: !first });
  } else raisons.push({ texte: free.charAt(0).toUpperCase() + free.slice(1), attention: !first });

  const wanted = facts.budget ? (BUDGET_RANGES_CENTS[facts.budget] ?? null) : null;
  const range = wanted ?? facts.size;
  const fits =
    !range ||
    jobRangesOverlap(
      range.minCents,
      range.maxCents,
      facts.jobRange.minCents,
      facts.jobRange.maxCents,
    );
  if (range && !fits) {
    raisons.push({
      texte: wanted
        ? "Le budget sort de la taille de chantiers que vous avez choisie"
        : "La taille estimée sort de celle que vous avez choisie",
      attention: true,
    });
  } else if (wanted) {
    const recent = facts.signedCents.slice(0, 5);
    const same = recent.filter(
      (c) => c >= wanted.minCents && (wanted.maxCents === null || c < wanted.maxCents),
    );
    const typical = [...recent].sort((a, b) => a - b)[Math.floor(recent.length / 2)];
    if (same.length > 0) {
      raisons.push({
        texte:
          same.length === 1
            ? `Le budget correspond : vous avez signé environ ${around(same[0] ?? 0)} pour des travaux du même métier`
            : `Le budget correspond : ${same.length} de vos derniers devis signés sont dans cette fourchette`,
      });
    } else if (typical && wanted.maxCents !== null && typical > wanted.maxCents) {
      raisons.push({
        texte: `Budget serré : vos derniers devis signés du même métier tournent autour de ${around(typical)}`,
        attention: true,
      });
    }
  }
  if (facts.urgence) raisons.push({ texte: "C'est urgent pour le client", attention: true });
  // Année du logement, sinon celle que le client écrit (« logement de 1985 »).
  const annee = facts.annee ?? Number(/\b19\d{2}\b/.exec(facts.description)?.[0] ?? 0);
  if (annee && annee <= ASBESTOS_YEAR && REMOVAL.test(facts.description)) {
    raisons.push({
      texte: `Logement de ${annee} : parlez du repérage amiante avant la dépose`,
      attention: true,
    });
  }
  return {
    conseil: !facts.horsZone && fits && slots.length > 0 ? "prendre" : "regarder",
    raisons: raisons.slice(0, 4),
  };
}

// ---------------------------------------------------------------------------
// Travaux décalés
// ---------------------------------------------------------------------------

/** Mini planning avant et après, sur les mêmes jours ouvrés. */
export function planChange(
  before: readonly AgentWorkSlot[],
  after: readonly AgentWorkSlot[],
): PlanChange {
  const old = new Set(before.map((s) => s.date));
  const next = new Set(after.map((s) => s.date));
  const all = [...old, ...next].sort();
  const first = all[0] ?? "";
  const last = all.at(-1) ?? first;
  const days: string[] = [];
  for (let d = first; d && d <= last && days.length < 60; d = addDays(d, 1)) {
    if (weekdayOf(d) < 6 || old.has(d) || next.has(d)) days.push(d);
  }
  // Six jours à l'écran : ceux d'où ça change jusqu'à la fin, sinon le début et la fin du changement.
  const change = days.findIndex((d) => old.has(d) !== next.has(d));
  const tail = days.slice(Math.max(0, change));
  const shown = tail.length <= 6 ? days.slice(-6) : [...tail.slice(0, 3), ...tail.slice(-3)];
  return {
    avant: shown.map((date) => ({ date, etat: old.has(date) ? "travail" : "vide" })),
    apres: shown.map((date) => ({
      date,
      etat: next.has(date)
        ? old.has(date)
          ? "travail"
          : "ajoute"
        : old.has(date)
          ? "libere"
          : "vide",
    })),
    fin: [...next].sort().at(-1) ?? "",
  };
}

export type ShiftSite = {
  title: string;
  dates: readonly string[];
  /** Membres de l'équipe sur ce chantier ; vide : toute l'entreprise. */
  team: readonly string[];
};

/**
 * Le client n'est pas là certains jours : les travaux touchés passent aux jours suivants, dans
 * l'ordre. `null` : rien à décaler. `conflict` : un autre chantier a besoin des mêmes personnes.
 */
export function shiftForAbsence(input: {
  slots: readonly AgentWorkSlot[];
  absent: readonly string[];
  absences: readonly Absence[];
  team: readonly string[];
  others: readonly ShiftSite[];
  today: string;
}): {
  slots: AgentWorkSlot[];
  plan: PlanChange;
  /** Premier jour travaillé après l'absence. */
  reprise: string;
  conflict: string | null;
} | null {
  const away = new Set(input.absent);
  const coming = input.slots
    .filter((s) => s.date >= input.today)
    .sort((a, b) => a.date.localeCompare(b.date));
  const hit = coming.find((s) => away.has(s.date));
  if (!hit) return null;
  const closed = [
    ...input.absences,
    ...input.absent.map((d) => ({ startsOn: d, endsOn: d })),
  ] as Absence[];
  const weekends = new Set(coming.map((s) => weekdayOf(s.date)).filter((d) => d > 5));
  let to = addDays(hit.date, 1);
  for (let tries = 0; tries < 60; tries++, to = addDays(to, 1)) {
    const day = weekdayOf(to);
    if ((day < 6 || weekends.has(day)) && !absenceOn(closed, to)) break;
  }
  const from = coming.filter((s) => s.date >= hit.date);
  const slots = shiftWorkDays(from, to, closed);
  const added = new Set(slots.map((s) => s.date).filter((d) => !coming.some((s) => s.date === d)));
  // Deux chantiers déjà menés les mêmes jours ne se gênent pas un jour de plus.
  const planned = new Set(coming.map((s) => s.date));
  const conflict = input.others.find(
    (site) =>
      site.dates.some((d) => added.has(d)) &&
      !site.dates.some((d) => planned.has(d)) &&
      (site.team.length === 0 ||
        input.team.length === 0 ||
        site.team.some((m) => input.team.includes(m))),
  );
  return {
    slots,
    plan: planChange(coming, [...coming.filter((s) => s.date < hit.date), ...slots]),
    reprise: to,
    conflict: conflict?.title ?? null,
  };
}

// ---------------------------------------------------------------------------
// Réponse au client
// ---------------------------------------------------------------------------

const NUMBERS = /\d+(?:[.,\u202f\u00a0 ]\d+)*/g;
const digits = (value: string) => value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");

/**
 * Une réponse peut partir sans l'artisan seulement si chacun de ses chiffres vient du devis, de
 * l'agenda ou de la conversation, et si elle ne porte ni lien ni adresse e-mail.
 */
export function safeToSendAlone(reply: string, facts: string): boolean {
  if (reply.length > 600 || /https?:|www\.|@/i.test(reply)) return false;
  const known = new Set(
    (facts.match(NUMBERS) ?? []).flatMap((n) => [
      digits(n),
      ...(n.match(/\d+/g) ?? []).map(digits),
    ]),
  );
  return (reply.match(NUMBERS) ?? []).every(
    (n) =>
      known.has(digits(n)) || (n.match(/\d+/g) ?? [n]).every((part) => known.has(digits(part))),
  );
}

/** Dates du nouveau planning posées à la place des repères du modèle. */
export const fillShiftReply = (reply: string, dates: { reprise: string; fin: string }) =>
  reply.replaceAll("{reprise}", agentDay(dates.reprise)).replaceAll("{fin}", agentDay(dates.fin));

// ---------------------------------------------------------------------------
// Relecture d'un devis
// ---------------------------------------------------------------------------

export type ReviewLine = {
  type: string;
  designation: string;
  description: string | null;
  quantityMilli: number;
  unit: string;
  unitPriceHtCents: number;
  vatRateBp: number;
  isOption?: boolean;
};
export type ReviewFix =
  | { kind: "quantite"; line: number; quantityMilli: number }
  | { kind: "prix"; line: number; unitPriceHtCents: number }
  | { kind: "precision"; line: number; texte: string }
  | { kind: "question"; texte: string };
export type ReviewPoint = {
  /** Même point, même clé : « Laisser » vaut tant que le devis ne change pas là-dessus. */
  key: string;
  titre: string;
  detail: string;
  fix: ReviewFix | null;
};

/** En dessous de cette part de d'habitude, la quantité ou le prix se signale. */
const LOW = 0.75;
export const REVIEW_MAX = 4;

const amount = (milli: number) =>
  new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(milli / 1000);
/** « 5 h 30 » pour des heures, « 12,5 m² » sinon. */
export function reviewQuantity(milli: number, unit: string): string {
  if (unit !== "h") return `${amount(milli)} ${unit}`;
  const minutes = Math.round((milli * 60) / 1000);
  return `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${String(minutes % 60).padStart(2, "0")}` : ""}`;
}

/** Points sûrs, tirés des chiffres : temps ou prix bien plus bas que d'habitude, TVA réduite. */
export function quoteReviewPoints(input: {
  lines: readonly ReviewLine[];
  past: readonly (Pick<PastQuote, "sentOn"> & { lines: readonly ReviewLine[] })[];
  /** Année de construction, si le client l'a donnée. */
  annee: number | null;
  thisYear: number;
  clientFirstName: string | null;
}): ReviewPoint[] {
  const points: ReviewPoint[] = [];
  const recent = [...input.past].sort((a, b) => b.sentOn.localeCompare(a.sentOn));
  input.lines.forEach((l, line) => {
    const name = normalizeDesignation(l.designation);
    if (!name || l.isOption) return;
    const before = recent.flatMap((q) => {
      const same = q.lines.find(
        (p) => normalizeDesignation(p.designation) === name && p.unit === l.unit,
      );
      return same ? [same] : [];
    });
    const last = before[0];
    if (!last) return;
    if (l.unit === "h" && l.quantityMilli > 0 && l.quantityMilli < last.quantityMilli * LOW) {
      const usual = reviewQuantity(last.quantityMilli, "h");
      points.push({
        key: `quantite:${name}:${l.quantityMilli}`,
        titre: "Le temps de pose paraît court",
        detail: `${reviewQuantity(l.quantityMilli, "h")} pour « ${l.designation} ». Sur votre dernier devis, vous aviez compté ${usual}.`,
        fix: { kind: "quantite", line, quantityMilli: last.quantityMilli },
      });
    } else if (l.unitPriceHtCents > 0 && l.unitPriceHtCents < last.unitPriceHtCents * LOW) {
      points.push({
        key: `prix:${name}:${l.unitPriceHtCents}`,
        titre: "Un prix plus bas que d'habitude",
        detail: `« ${l.designation} » est à ${agentEuros(l.unitPriceHtCents)}. Sur votre dernier devis, c'était ${agentEuros(last.unitPriceHtCents)}.`,
        fix: { kind: "prix", line, unitPriceHtCents: last.unitPriceHtCents },
      });
    }
  });
  const reduced = [...new Set(input.lines.map((l) => l.vatRateBp))].filter(
    (r) => r > 0 && r < 2000,
  );
  if (reduced.length > 0) {
    const rate = `${String(Math.max(...reduced) / 100).replace(".", ",")} %`;
    const age = input.annee === null ? null : input.thisYear - input.annee;
    const who = input.clientFirstName;
    if (age === null) {
      points.push({
        key: `tva:${rate}`,
        titre: `TVA à ${rate}`,
        detail: `Le logement doit avoir plus de deux ans. ${who ?? "Le client"} ne l'a pas encore dit.`,
        fix: {
          kind: "question",
          texte: `Bonjour${who ? ` ${who}` : ""}, une question pour votre devis : votre logement a-t-il plus de deux ans ? C'est ce qui permet d'appliquer la TVA à ${rate}. Merci !`,
        },
      });
    } else if (age <= 2) {
      points.push({
        key: `tva-neuf:${rate}`,
        titre: `TVA à ${rate} sur un logement récent`,
        detail: `Le client a indiqué une construction de ${input.annee}. La TVA réduite demande un logement de plus de deux ans.`,
        fix: null,
      });
    }
  }
  return points;
}

/** Texte trop long : coupé à la fin d'une phrase, sinon d'un mot. */
function clip(value: string, max: number): string {
  if (value.length <= max) return value;
  const cut = value.slice(0, max);
  const sentence = cut.lastIndexOf(". ");
  return sentence > max / 2 ? cut.slice(0, sentence + 1) : `${cut.slice(0, cut.lastIndexOf(" "))}…`;
}

/** Points du modèle, contrôlés : une ligne qui existe, un texte court, jamais de prix. */
export function parseReviewPoints(raw: unknown, lines: readonly ReviewLine[]): ReviewPoint[] {
  return list(raw).flatMap((p): ReviewPoint[] => {
    const titre = str(p.titre)?.trim().slice(0, 80);
    const detail = clip(str(p.detail)?.trim() ?? "", 260);
    if (!titre || !detail || /€|\beuros?\b/i.test(`${titre} ${detail} ${str(p.texte) ?? ""}`))
      return [];
    const texte = str(p.texte)?.trim();
    const line = Number(p.ligne) - 1;
    const target = Number.isInteger(line) ? lines[line] : undefined;
    const fix: ReviewFix | null =
      p.correction === "precision" && target && texte
        ? { kind: "precision", line, texte: texte.slice(0, 200) }
        : p.correction === "question" && texte
          ? { kind: "question", texte: texte.slice(0, 600) }
          : null;
    return [{ key: `ia:${normalizeDesignation(titre)}`, titre, detail, fix }];
  });
}

/** Contenu relu : une retouche ailleurs que dans les lignes ne redemande rien au modèle. */
export function reviewFingerprint(lines: readonly ReviewLine[]): string {
  const said = JSON.stringify(
    lines.map((l) => [
      l.designation,
      l.description ?? "",
      l.quantityMilli,
      l.unit,
      l.isOption === true,
    ]),
  );
  let hash = 5381;
  for (let i = 0; i < said.length; i++) hash = ((hash * 33) ^ said.charCodeAt(i)) >>> 0;
  return `${lines.length}-${hash.toString(36)}`;
}
