/**
 * L'assistante répond au client sur ses travaux (F-488, ADR 0649). Elle ne lit que ce que le client
 * voit déjà dans son espace, et aucun chiffre ne sort s'il n'est pas dans ces faits : un doute se
 * transmet à l'artisan, dans la conversation.
 */
import { parisDateTime } from "./agenda";
import { agentEuros } from "./agent-quote";
import { chantierPayments, parseChantierMoneySummary } from "./chantier-payments";
import type { ChantierStatus } from "./chantier-state";
import { assistantOf } from "./secretary-voice";
import { agentDay, agentInstant, minutesSaid } from "./space-agent-values";

export const CHANTIER_QUESTION_MIN = 2;
export const CHANTIER_QUESTION_MAX = 400;
export const CHANTIER_ANSWER_MAX = 900;

const STATUS_SAID: Record<ChantierStatus, string> = {
  demande_envoyee: "demande envoyée, pas encore de visite",
  rdv_planifie: "visite prévue, pas encore de devis",
  devis_envoye: "devis envoyé, à lire et à signer par le client",
  devis_en_revision: "devis en cours de modification par l'artisan",
  devis_refuse: "devis refusé",
  devis_signe: "devis signé",
  acompte_paye: "devis signé, acompte payé",
  planifie: "travaux planifiés, pas encore commencés",
  en_cours: "travaux en cours",
  travaux_termines: "travaux terminés, réception à faire par le client",
  reserves_a_lever: "réception faite avec des réserves, que l'artisan doit reprendre",
  receptionne: "travaux réceptionnés",
  cloture: "chantier terminé",
  en_litige: "signalement en cours",
  annule: "chantier annulé",
};

/** Ce qui vient ensuite, comme l'espace du client le montre. */
const NEXT_SAID: Partial<Record<ChantierStatus, string>> = {
  devis_envoye: "le client lit le devis dans son espace et le signe en ligne s'il lui convient",
  devis_en_revision: "l'artisan corrige le devis, le client reçoit la nouvelle version",
  devis_signe: "le paiement prévu à la signature s'il y en a un, puis la date des travaux",
  acompte_paye: "l'artisan pose la date des travaux",
  planifie: "les travaux commencent au jour prévu",
  en_cours:
    "quand les travaux sont finis, l'artisan le déclare et le client fait la réception dans son espace",
  travaux_termines:
    "le client fait la réception des travaux dans son espace, avec ou sans réserves",
  reserves_a_lever: "l'artisan corrige les réserves, puis le client le confirme",
  receptionne: "le client règle ce qui reste à payer",
};

export type ClientChantierInput = {
  title: string;
  status: ChantierStatus;
  company: string;
  artisan: string;
  place: string | null;
  /** Visite prévue. */
  visitAt: string | null;
  startAt: string | null;
  finishedAt: string | null;
  /** Jours de travaux à venir. */
  workDays: readonly string[];
  /** Mots du journal, du plus récent au plus ancien. */
  updates: readonly { at: string; text: string }[];
  photos: readonly string[];
  quote: {
    number: string | null;
    signedAt: string | null;
    validUntil: string | null;
    durationDays: number | null;
    totalTtcCents: number;
    lines: readonly { title: string; detail: string | null; quantity: string | null }[];
    note: string | null;
  } | null;
  amendments: readonly { number: number; status: string; totalTtcCents: number }[];
  /** Réponse de `chantier_money_summary`. */
  money: unknown;
  reserves: string | null;
};

const PAYMENT: Record<string, string> = {
  acompte: "Acompte",
  demarrage: "Paiement au démarrage",
  situation: "Situation",
  acompte_avenant: "Acompte d'avenant",
  solde: "Solde",
  retenue: "Retenue de garantie",
};
const STATE: Record<string, string> = {
  paye: "payé",
  demande: "demandé, à payer",
  a_venir: "à venir, rien à payer maintenant",
};
const cut = (text: string, max: number) => {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean;
};

/** Les faits, en texte simple : la seule chose que l'assistante connaisse du chantier. */
export function clientChantierFacts(c: ClientChantierInput, now: Date): string {
  const { date: today, minutes: clock } = parisDateTime(now);
  const at = (iso: string) => parisDateTime(new Date(iso));
  const day = (iso: string) => agentDay(iso.length === 10 ? iso : at(iso).date, today);
  const lines = [
    `Aujourd'hui : ${day(today)} ${today.slice(0, 4)}, ${minutesSaid(clock)}.`,
    `Chantier : ${cut(c.title, 160)}${c.place ? `, à ${c.place}` : ""}.`,
    `Entreprise : ${c.company}. L'artisan : ${c.artisan}.`,
    `Où il en est : ${STATUS_SAID[c.status]}.`,
    ...(NEXT_SAID[c.status] ? [`Prochaine étape : ${NEXT_SAID[c.status]}.`] : []),
  ];
  const visit = c.visitAt && Date.parse(c.visitAt) > now.getTime();
  if (visit && c.visitAt) lines.push(`Visite prévue : ${agentInstant(c.visitAt, today)}.`);
  if (c.startAt) {
    const past = at(c.startAt).date <= today;
    lines.push(`${past ? "Travaux commencés" : "Début des travaux prévu"} : ${day(c.startAt)}.`);
  }
  if (c.finishedAt) lines.push(`Fin des travaux déclarée : ${day(c.finishedAt)}.`);
  const days = [...new Set(c.workDays.map((w) => at(w).date))].sort();
  if (days.length) {
    const first = c.workDays.map((w) => at(w)).sort((a, b) => a.minutes - b.minutes)[0];
    lines.push(
      `Jours de travaux à venir dans l'agenda : ${days.slice(0, 15).map(day).join(", ")}.`,
      `Dernier jour prévu : ${day(days.at(-1) ?? today)}. Arrivée en général vers ${minutesSaid(first?.minutes ?? 480)}.`,
    );
  } else if (["devis_signe", "acompte_paye", "planifie", "en_cours"].includes(c.status)) {
    lines.push("Aucun jour de travaux à venir n'est encore posé dans l'agenda.");
  }
  if (c.quote) {
    const q = c.quote;
    lines.push(
      `Devis${q.number ? ` ${q.number}` : ""} : ${agentEuros(q.totalTtcCents)} TTC${
        q.signedAt ? `, signé ${day(q.signedAt)}` : ", pas encore signé"
      }${!q.signedAt && q.validUntil ? `, valable jusqu'au ${day(q.validUntil)}` : ""}${
        q.durationDays
          ? `, durée annoncée ${q.durationDays} jour${q.durationDays > 1 ? "s" : ""}`
          : ""
      }.`,
      "Ce que le devis comprend :",
      ...q.lines
        .slice(0, 80)
        .map(
          (l) =>
            `- ${cut(l.title, 160)}${l.quantity ? ` (${l.quantity})` : ""}${l.detail ? ` : ${cut(l.detail, 240)}` : ""}`,
        ),
    );
    if (q.note) lines.push(`Note du devis : ${cut(q.note, 600)}`);
  }
  for (const a of c.amendments) {
    lines.push(
      `Avenant ${a.number} : ${agentEuros(a.totalTtcCents)} TTC, ${a.status === "signe" ? "signé" : a.status === "envoye" ? "envoyé, à signer par le client" : "sans suite"}.`,
    );
  }
  const summary = parseChantierMoneySummary(c.money);
  if (summary) {
    const money = chantierPayments(summary);
    lines.push(
      `Prix total des travaux : ${agentEuros(money.totalCents)} TTC. Déjà payé : ${agentEuros(money.collectedCents)}. Reste en tout : ${agentEuros(money.totalCents - money.collectedCents)}.`,
      "Paiements :",
      ...money.lines.map(
        (l) =>
          `- ${PAYMENT[l.kind] ?? l.kind} : ${agentEuros(l.amountCents)}, ${STATE[l.state] ?? l.state}${l.date ? ` (${day(l.date)})` : ""}`,
      ),
    );
  }
  if (c.reserves) lines.push(`Réserves notées à la réception : ${cut(c.reserves, 600)}`);
  if (c.updates.length) {
    lines.push(
      "Journal du chantier, écrit par l'entreprise :",
      ...c.updates.slice(0, 12).map((u) => `- ${day(u.at)} : ${cut(u.text, 300)}`),
    );
  }
  if (c.photos.length) {
    lines.push(
      `Photos dans le suivi : ${c.photos.length}, la dernière ${day([...c.photos].sort().at(-1) ?? today)}.`,
    );
  }
  return lines.join("\n");
}

export function chantierAnswerSchema() {
  return {
    type: "object",
    properties: {
      sait: { type: "boolean" },
      reponse: { type: "string" },
    },
    required: ["sait", "reponse"],
    additionalProperties: false,
  } as const;
}

const FOLD = /[\u0300-\u036f]/g;
const plain = (s: string) => s.normalize("NFD").replace(FOLD, "").toLowerCase();
const MONTHS =
  "janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre";
const FIGURE = new RegExp(
  `(?:(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche) (?:le )?)?(\\d+(?:[.,]\\d+)?)(?:er)?\\s*(${MONTHS}|€|euros?|h(?![a-z])|heures?|%)?`,
  "g",
);

/** Chiffres d'un texte avec leur sens : « 12 m² » ne vaut pas « 12 janvier », ni « 12 € ». */
function figuresOf(text: string): { value: string; unit: string; weekday: string }[] {
  const clean = plain(text)
    .replace(/[\u00a0\u202f]/g, " ")
    // « 5 702,40 » s'écrit avec ou sans espace.
    .replace(/(\d) (?=\d{3}(?:\D|$))/g, "$1");
  return [...clean.matchAll(FIGURE)].map(([, weekday = "", value = "", unit = ""]) => ({
    value: String(Number(value.replace(",", "."))),
    unit: unit.startsWith("eur") ? "€" : unit.startsWith("h") ? "h" : unit,
    weekday,
  }));
}

const PROMISES =
  /\b(je vous (garantis|promets|assure)|remise|geste commercial|rembours|gratuit|indemni|dedommag)/;

/**
 * Réponse prête à montrer, ou `null` : elle ne sait pas, ou un chiffre ou une promesse n'est pas
 * dans les faits. Mieux vaut transmettre que se tromper.
 */
export function checkedChantierAnswer(raw: unknown, facts: string): string | null {
  const r = raw as { sait?: unknown; reponse?: unknown } | null;
  if (r?.sait !== true || typeof r.reponse !== "string") return null;
  const text = r.reponse.trim();
  if (!text || text.length > CHANTIER_ANSWER_MAX || /https?:|www\./i.test(text)) return null;
  const known = figuresOf(facts);
  const said = (f: (typeof known)[number]) =>
    known.some(
      (k) =>
        k.value === f.value &&
        (!f.unit || k.unit === f.unit) &&
        (!f.weekday || !k.weekday || k.weekday === f.weekday),
    );
  if (!figuresOf(text).every(said)) return null;
  const promise = PROMISES.exec(plain(text))?.[1];
  return promise && !plain(facts).includes(promise) ? null : text;
}

export type ChantierQuestion = {
  id: string;
  question: string;
  answer: string | null;
  forwarded: boolean;
  at: string;
};
export type ClientAssistant = {
  /** Prénom et accords de l'assistante choisie par l'artisan. */
  who: ReturnType<typeof assistantOf>;
  company: string;
  questions: ChantierQuestion[];
};

const row = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" ? (value as Record<string, unknown>) : {};

export function parseChantierQuestions(value: unknown): ChantierQuestion[] {
  return (Array.isArray(value) ? value : []).flatMap((item) => {
    const q = row(item);
    return typeof q.id === "string" && typeof q.question === "string"
      ? [
          {
            id: q.id,
            question: q.question,
            answer: typeof q.reponse === "string" ? q.reponse : null,
            forwarded: q.transmise === true || typeof q.transmise_le === "string",
            at: typeof q.le === "string" ? q.le : String(q.created_at ?? ""),
          },
        ]
      : [];
  });
}

/** `null` : l'artisan ne l'a pas allumée, ou la base n'est pas encore à jour. */
export function parseClientAssistant(value: unknown): ClientAssistant | null {
  const r = row(value);
  if (typeof r.entreprise !== "string") return null;
  return {
    who: assistantOf(r.assistant),
    company: r.entreprise,
    questions: parseChantierQuestions(r.questions),
  };
}

/** Questions proposées selon où en est le chantier : jamais une dont la réponse manque. */
export type ChantierSuggestion = "debut" | "fin" | "compris" | "reste" | "suite" | "nouvelles";
export function chantierSuggestions(status: ChantierStatus): ChantierSuggestion[] {
  if (status === "devis_envoye" || status === "devis_en_revision") return ["compris", "suite"];
  if (["devis_signe", "acompte_paye", "planifie"].includes(status))
    return ["debut", "compris", "reste"];
  if (status === "en_cours") return ["fin", "nouvelles", "reste"];
  return ["reste", "suite"];
}
