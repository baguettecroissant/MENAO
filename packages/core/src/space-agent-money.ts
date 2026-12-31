/**
 * Devis, factures, règlements, avenants et réglages faits par l'assistante (F-458, ADR 0620).
 * Elle écrit elle-même le devis, au bon endroit et avec les prix de l'artisan ; ce qui part chez
 * un client ou ne se défait pas (envoi, facture, règlement, avoir) attend qu'il touche la carte.
 */
import { addDays, minutesToTime, timeToMinutes } from "./agenda";
import { type AgentHeard, wasHeard } from "./agent-heard";
import {
  agentAmendmentLines,
  agentAmendmentTable,
  agentAmendmentText,
  type AgentAmendmentLine,
  agentDiscount,
  agentEuros,
  agentInvoiceLines,
  agentQuantity,
  type AgentQuoteDraft,
  type AgentQuoteFacts,
  type AgentQuoteLine,
  agentQuoteRows,
  agentQuoteText,
  agentQuoteTotals,
  type AgentQuoteWork,
  agentRate,
  agentTable,
  agentTableDetails,
  agentUnpriced,
  writeAgentQuote,
} from "./agent-quote";
import { AMENDMENT_SEND_STATEMENT, QUOTE_SEND_STATEMENT } from "./legal";
import {
  paymentSchedule,
  paymentScheduleError,
  QUOTE_NOTE_MAX_LENGTH,
  QUOTE_UNITS,
  QUOTE_VALIDITY_CHOICES,
  QUOTE_VALIDITY_MAX_DAYS,
  quoteValidUntil,
} from "./quote";
import {
  SITUATION_MAX_PERCENT,
  situationAmounts,
  situationByLine,
  situationCatchUp,
  type SituationInput,
  situationLineKey,
  situationProgressByLine,
} from "./situation";
import type { AgentAction, AgentBook, AgentChantier, AgentPrepared } from "./space-agent-actions";
import type { AgentInput, AgentRefKind, AgentRefs, AgentToolName } from "./space-agent-tools";
import {
  agentClock,
  agentDate,
  agentDay,
  EMAIL,
  needText,
  PHONE,
  refuse,
  text,
} from "./space-agent-values";

// ---------------------------------------------------------------------------
// Ce qu'elle connaît
// ---------------------------------------------------------------------------

/** Réglages de devis de l'entreprise. */
export type AgentSettings = {
  vatLiable: boolean;
  vatBp: number | null;
  depositPercent: number;
  startPercent: number;
  validityDays: number;
  note: string | null;
  reminderDays: number;
  reminderBeforeEnd: boolean;
  reminderMessage: string | null;
  hourPriceCents: number | null;
  /** Coût d'une heure et coefficient sur les fournitures : pour chiffrer une estimation. */
  hourCostCents: number | null;
  supplyCoefBp: number;
};

export type AgentInvoice = {
  id: string;
  numero: string;
  kind: string;
  client: string | null;
  totalTtcCents: number;
  /** Reste à régler d'une facture directe ou d'avancement ; null : rien à noter dessus. */
  dueCents: number | null;
  /** Déjà annulé par des avoirs. */
  creditedCents: number;
};

/** Devis signé d'un chantier : de quoi écrire un avenant ou une facture de situation. */
export type AgentSigned = {
  lines: (AgentQuoteLine & { id: string })[];
  situation: Omit<SituationInput, "progress"> & {
    number: number;
    previousProgress: Record<string, number>;
  };
  /** Sa formule comprend les factures d'avancement. */
  situations: boolean;
  /** Avenant en préparation. */
  draft: {
    id: string;
    updatedAt: string;
    lines: AgentAmendmentLine[];
    extraDays: number;
    /** Acompte à la signature ; null : tout s'ajoute au solde. */
    depositPercent: number | null;
  } | null;
};

/** Fiche d'un client de l'entreprise, champ par champ. */
export type AgentClientCard = Record<string, string | null>;

/** Ce que la base donne au moment d'écrire, en plus du carnet de la question. */
export type AgentMoneyBook = {
  /** Devis en cours, par chantier ; absent : ce chantier n'attend pas de devis. */
  brouillons: Map<string, AgentQuoteDraft & { requestId?: string | null }>;
  signes: Map<string, AgentSigned>;
  factures: Map<string, AgentInvoice>;
  /** Déjà annulé par des avoirs, en centimes, par facture. */
  avoirs: Map<string, number>;
  fiches: Map<string, AgentClientCard>;
  ouvrages: Map<string, AgentQuoteWork>;
  reglages: AgentSettings | null;
  horaires: { weekday: number; start: string; end: string }[];
};
export const emptyAgentMoneyBook = (): AgentMoneyBook => ({
  brouillons: new Map(),
  signes: new Map(),
  factures: new Map(),
  avoirs: new Map(),
  fiches: new Map(),
  ouvrages: new Map(),
  reglages: null,
  horaires: [],
});

export type AgentKit = {
  input: AgentInput;
  book: AgentBook;
  refs: Pick<AgentRefs, "id">;
  /** Aujourd'hui, à Paris. */
  today: string;
  /** Ce que l'artisan a dit, et ce que ses documents portent. */
  heard: AgentHeard;
  /** Identifiant neuf : la base ne crée qu'une fois ce qui porte le même. */
  newId(): string;
  find<T>(kind: AgentRefKind, key: string, from: ReadonlyMap<string, T>): { id: string; it: T };
  site(key?: string): AgentChantier;
  who(c: { client: string | null; title: string }): string;
  about(c: AgentChantier): string[];
  person(): { fields: Record<string, string>; name: string; contact: string[] } | null;
};

// ---------------------------------------------------------------------------
// Mots de l'artisan
// ---------------------------------------------------------------------------

const METHODS: Record<string, string> = {
  virement: "virement",
  cheque: "chèque",
  especes: "espèces",
  carte_hors_menao: "carte",
};
export const AGENT_PAYMENT_METHODS = ["virement", "cheque", "especes", "carte"] as const;

const TRANCHES: Record<string, { said: string; status: readonly string[]; when: string }> = {
  acompte: { said: "Acompte", status: ["devis_signe"], when: "une fois le devis signé" },
  demarrage: {
    said: "Paiement au démarrage",
    status: ["en_cours", "travaux_termines", "reserves_a_lever"],
    when: "une fois les travaux commencés",
  },
  solde: { said: "Solde", status: ["receptionne"], when: "une fois les travaux réceptionnés" },
  retenue: {
    said: "Retenue de garantie",
    status: ["receptionne", "cloture"],
    when: "après la réception",
  },
  acompte_avenant: { said: "Acompte de l'avenant", status: [], when: "une fois l'avenant signé" },
};
export const AGENT_TRANCHES = [
  "acompte",
  "demarrage",
  "solde",
  "retenue",
  "acompte_avenant",
] as const;

/** Pourquoi ce chantier n'a pas de devis à écrire, et quoi faire à la place. */
const CLOSED: Record<string, string> = {
  devis_envoye:
    "le devis est déjà chez le client. S'il a expiré : refaire_devis. Sinon le client demande une modification depuis son devis, qui se rouvre alors ici ; ou l'artisan l'appelle.",
  devis_refuse: "le client a refusé ce devis",
  annule: "ce chantier est annulé",
};
const SIGNED = "le devis est signé : ce qui change s'écrit dans un avenant, avec ecrire_avenant";

const DAYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"] as const;

const days = (n: number) => `${n} jour${n > 1 ? "s" : ""}`;
const whole = (input: AgentInput, key: string, min: number, max: number): number | null => {
  const value = input[key];
  if (value === undefined || value === null) return null;
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max
    ? value
    : refuse(`${key} : un nombre entier de ${min} à ${max}`);
};
const money = (input: AgentInput, key: string): number | null => {
  const value = input[key];
  if (value === undefined || value === null) return null;
  return typeof value === "number" && value > 0
    ? Math.round(value * 100)
    : refuse(`${key} invalide`);
};

/** Acompte, démarrage et solde, en une ligne. */
function scheduleSaid(totalTtcCents: number, deposit: number, start: number): string {
  const said = { signature: "à la signature", demarrage: "au démarrage", reception: "à la fin" };
  return `Paiement : ${paymentSchedule(totalTtcCents, deposit, start)
    .map((t) => `${agentEuros(t.amountCents)} ${said[t.trigger]}`)
    .join(", ")}`;
}

// ---------------------------------------------------------------------------
// Gestes
// ---------------------------------------------------------------------------

/** Prépare un geste d'argent ou de réglage ; `null` : cet outil n'en est pas un. */
export function prepareAgentMoney(tool: AgentToolName, kit: AgentKit): AgentPrepared | null {
  const { input, book, today, heard, find, site, who, about } = kit;
  const single = (action: AgentAction): AgentPrepared => ({ ok: true, actions: [action] });
  const settings = (): AgentSettings =>
    book.reglages ?? refuse("réglages de devis illisibles pour le moment");
  const facts = (): AgentQuoteFacts => {
    const { vatLiable, vatBp, hourPriceCents, hourCostCents, supplyCoefBp } = settings();
    return {
      works: book.ouvrages,
      vat: { liable: vatLiable, proposedBp: vatBp },
      heard,
      rates: { hourPriceCents, hourCostCents, supplyCoefBp },
    };
  };
  const open = (c: AgentChantier) =>
    book.brouillons.get(c.id) ?? refuse(CLOSED[c.status] ?? SIGNED);
  const signed = (c: AgentChantier) =>
    book.signes.get(c.id) ?? refuse("aucun devis signé sur ce chantier");

  /** Règlement déjà reçu : comment et quel jour. */
  function received(): { method: string; on: string; reference: string | null; said: string } {
    const method =
      input.moyen === "carte"
        ? "carte_hors_menao"
        : typeof input.moyen === "string"
          ? input.moyen
          : "";
    if (!METHODS[method]) refuse("moyen : virement, cheque, especes ou carte ; demande-le");
    const on = input.recu_le ? (agentDate(input.recu_le) ?? refuse("recu_le : AAAA-MM-JJ")) : today;
    if (on > today) refuse("recu_le : ce jour n'est pas encore passé");
    return {
      method,
      on,
      reference: text(input, "reference", 80),
      said: `Reçu par ${METHODS[method]} ${on === today ? "aujourd'hui" : `le ${agentDay(on, today)}`}`,
    };
  }

  switch (tool) {
    case "ecrire_devis": {
      const c = site();
      const start = open(c);
      const { draft, changes, remarks } = writeAgentQuote(input, start, facts());
      const table = agentTable(draft.lines, agentDiscount(draft));
      const rows = agentQuoteRows(draft.lines);
      const known = start.lines.length > 0;
      return single({
        kind: "devis",
        args: {
          chantier_id: c.id,
          devis_id: start.id,
          base: start.updatedAt,
          ...(start.requestId ? { demande_id: start.requestId } : {}),
          ...rows,
          remise_bp: draft.discountPercentBp,
          remise_cents: draft.discountAmountCents,
          note: draft.note,
        },
        view: {
          titre: `Devis de ${who(c)}`,
          fait: known ? `Devis de ${who(c)} mis à jour` : `Devis de ${who(c)} écrit`,
          details: [
            ...about(c),
            ...agentTableDetails(table, draft.lines.length),
            ...(known ? [changes.join(", ")] : []),
          ],
          bouton: "Enregistrer le devis",
          chantier: c.id,
          tableau: table,
          lien: { ecran: "preparer_devis", id: c.id },
        },
        modele: [
          `Le devis tel qu'il est maintenant :\n${agentQuoteText(draft)}`,
          ...(remarks.length
            ? [`À dire à l'artisan :\n${remarks.map((r) => `- ${r}`).join("\n")}`]
            : []),
        ].join("\n"),
        direct: true,
      });
    }

    case "envoyer_devis": {
      const c = site();
      const draft = open(c);
      if (!draft.id || draft.lines.length === 0) {
        refuse("aucun devis enregistré sur ce chantier : écris-le d'abord avec ecrire_devis");
      }
      const missing = agentUnpriced(draft.lines);
      if (missing.length) {
        refuse(
          `il manque un prix aux lignes ${missing.map((n) => `${n} (${draft.lines[n - 1]?.designation})`).join(", ")} : demande-les, puis ecrire_devis`,
        );
      }
      const own = settings();
      const deposit = whole(input, "acompte_pourcent", 0, 99) ?? own.depositPercent;
      const start = whole(input, "demarrage_pourcent", 0, 99) ?? own.startPercent;
      const wrong = paymentScheduleError(deposit, start);
      if (wrong) refuse("acompte et démarrage : 99 % au plus à eux deux, le reste à la fin");
      const from = input.debut ? (agentDate(input.debut) ?? refuse("debut : AAAA-MM-JJ")) : null;
      const length = whole(input, "duree_jours", 1, 365);
      if (!from || !length) {
        return refuse(
          `il manque ${[from ? null : "le jour de début des travaux", length ? null : "leur durée en jours"].filter(Boolean).join(" et ")} : demande-le en une seule question`,
        );
      }
      if (from <= today || from > addDays(today, 365)) {
        refuse("debut : un jour à venir, dans l'année");
      }
      const until = input.valable_jusquau
        ? (agentDate(input.valable_jusquau) ?? refuse("valable_jusquau : AAAA-MM-JJ"))
        : quoteValidUntil(today, own.validityDays);
      if (until <= today || until > addDays(today, QUOTE_VALIDITY_MAX_DAYS)) {
        refuse("valable_jusquau : un jour à venir, dans les 6 mois");
      }
      const table = agentTable(draft.lines, agentDiscount(draft));
      const { totalTtcCents } = agentQuoteTotals(draft);
      return single({
        kind: "envoyer_devis",
        args: {
          chantier_id: c.id,
          devis_id: draft.id,
          base: draft.updatedAt,
          acompte: deposit,
          demarrage: start,
          debut: from,
          duree: length,
          valable: until,
          accord: true,
        },
        view: {
          titre: `Envoyer le devis à ${who(c)}`,
          fait: `Devis envoyé à ${who(c)}`,
          details: [
            ...about(c),
            ...agentTableDetails(table, draft.lines.length),
            scheduleSaid(totalTtcCents, deposit, start),
            `Travaux à partir du ${agentDay(from, today)}, ${days(length)}`,
            `Valable jusqu'au ${agentDay(until, today)}`,
            ...(c.origin === "client" && !c.email
              ? ["Pas d'e-mail pour ce client : le lien à lui donner est sur la page du devis"]
              : []),
          ],
          bouton: "Envoyer le devis",
          chantier: c.id,
          tableau: table,
          accord: QUOTE_SEND_STATEMENT,
          lien: { ecran: "preparer_devis", id: c.id },
        },
        direct: false,
      });
    }

    case "refaire_devis": {
      const c = site();
      const quote = [...book.devis.values()].find(
        (q) => q.chantierId === c.id && q.status === "envoye",
      );
      if (!quote) return refuse("aucun devis envoyé sur ce chantier");
      if (!quote.validUntil || quote.validUntil >= today) return refuse(CLOSED.devis_envoye ?? "");
      return single({
        kind: "refaire_devis",
        args: { chantier_id: c.id, devis_id: quote.id },
        view: {
          titre: `Reprendre le devis expiré de ${who(c)}`,
          fait: `Devis de ${who(c)} rouvert`,
          details: [...about(c), "Mêmes lignes, prêtes à être corrigées puis renvoyées"],
          bouton: "Reprendre le devis",
          chantier: c.id,
          lien: { ecran: "preparer_devis", id: c.id },
        },
        modele:
          "Rien n'est rouvert tant qu'il n'a pas touché la carte. Ensuite, le devis se corrige avec ecrire_devis et repart avec envoyer_devis.",
        direct: false,
      });
    }

    case "creer_facture": {
      const c = input.chantier ? site() : null;
      if (c && c.origin !== "client") {
        refuse(
          "client MENAO : ses factures se font avec le règlement de chaque étape, voir noter_reglement",
        );
      }
      const known = input.client
        ? find("client", "client", book.clients).it
        : c?.clientId
          ? { id: c.clientId, name: who(c) }
          : null;
      const added = known ? null : kit.person();
      const name =
        known?.name ??
        added?.name ??
        refuse("client : son repère au carnet, ou son nom s'il n'y est pas encore");
      const { lines, remarks } = agentInvoiceLines(input.lignes, facts());
      const table = agentTable(lines);
      const paid = input.moyen ? received() : null;
      const due = input.echeance
        ? (agentDate(input.echeance) ?? refuse("echeance : AAAA-MM-JJ"))
        : addDays(today, 30);
      if (!paid && (due < today || due > addDays(today, 365))) {
        refuse("echeance : un jour à venir, dans l'année");
      }
      const id = kit.newId();
      const title = needText(input, "titre", 200);
      return single({
        kind: "facture",
        args: {
          id,
          ...(known ? { client_id: known.id } : { client: added?.fields }),
          titre: title,
          lignes: agentQuoteRows(lines).lignes,
          echeance: due,
          ...(paid
            ? { paye: { method: paid.method, receivedOn: paid.on, reference: paid.reference } }
            : {}),
        },
        view: {
          titre: `Facture pour ${name}`,
          fait: `Facture créée pour ${name}`,
          details: [
            title,
            ...(added?.contact ?? []),
            ...agentTableDetails(table, lines.length),
            paid ? paid.said : `À régler avant le ${agentDay(due, today)}`,
            "Une fois créée, elle ne change plus : seul un avoir la corrige",
          ],
          bouton: "Créer la facture",
          tableau: table,
          lien: { ecran: "facture", id },
        },
        ...(remarks.length ? { modele: `À dire à l'artisan : ${remarks.join(" ; ")}` } : {}),
        ...(typeof input.corrige === "string" && input.corrige.trim()
          ? { corrige: input.corrige.trim() }
          : {}),
        direct: false,
      });
    }

    case "noter_reglement": {
      const paid = received();
      const amount = money(input, "montant");
      if (input.facture) {
        const { id, it } = find("facture", "facture", book.factures);
        if (it.dueCents === null) {
          return refuse("cette facture est déjà réglée, ou se règle avec son chantier");
        }
        if (amount !== null && amount !== it.dueCents) {
          refuse(
            `il reste ${agentEuros(it.dueCents)} à régler sur cette facture : un règlement se note en entier`,
          );
        }
        return single({
          kind: "reglement_facture",
          args: {
            facture_id: id,
            moyen: paid.method,
            recu_le: paid.on,
            reference: paid.reference,
          },
          view: {
            titre: `Facture ${it.numero} réglée`,
            fait: `Règlement de la facture ${it.numero} noté`,
            details: [
              ...(it.client ? [it.client] : []),
              `${agentEuros(it.dueCents)} TTC`,
              paid.said,
            ],
            bouton: "Noter le règlement",
            lien: { ecran: "facture", id },
          },
          direct: false,
        });
      }
      const c = site();
      const due = book.impayes.filter((i) => i.chantierId === c.id && TRANCHES[i.tranche]);
      const key =
        typeof input.etape === "string" && input.etape
          ? input.etape
          : (due.find((i) => i.cents === amount) ?? due[0])?.tranche;
      const step = key ? TRANCHES[key] : undefined;
      if (!key || !step) return refuse("aucun paiement attendu sur ce chantier pour le moment");
      // Deux avenants signés : deux acomptes attendus, jamais l'un pris pour l'autre.
      const same = due.filter((i) => i.tranche === key);
      const exact = same.filter((i) => i.cents === amount);
      if (same.length > 1 && exact.length !== 1) {
        refuse(
          `${step.said.toLowerCase()} : ${same.length} sont attendus, de ${same.map((i) => agentEuros(i.cents)).join(" et de ")}. Demande lequel, puis donne son montant`,
        );
      }
      const waiting = same.length > 1 ? exact[0] : same[0];
      if (!waiting && !step.status.includes(c.status)) {
        refuse(`${step.said.toLowerCase()} : se note ${step.when}`);
      }
      if (amount !== null && waiting && amount !== waiting.cents) {
        refuse(
          `${step.said.toLowerCase()} : ${agentEuros(waiting.cents)} attendus, ${agentEuros(amount)} reçus. Une étape se note en entier : dis-le-lui et demande quoi faire`,
        );
      }
      return single({
        kind: "reglement",
        args: {
          id: kit.newId(),
          chantier_id: c.id,
          tranche: key,
          moyen: paid.method,
          recu_le: paid.on,
          reference: paid.reference,
          ...(waiting?.avenantId ? { avenant_id: waiting.avenantId } : {}),
        },
        view: {
          titre: `${step.said} de ${who(c)} reçu`,
          fait: `${step.said} de ${who(c)} noté`,
          details: [
            ...about(c),
            ...(waiting ? [agentEuros(waiting.cents)] : []),
            paid.said,
            "Sa facture se fait en même temps",
          ],
          bouton: "Noter le règlement",
          chantier: c.id,
        },
        direct: false,
      });
    }

    case "faire_avoir": {
      const { id, it } = find("facture", "facture", book.factures);
      if (it.kind === "avoir") refuse("c'est déjà un avoir");
      const amount = money(input, "montant");
      const left = it.totalTtcCents - it.creditedCents;
      if (left <= 0) refuse("cette facture est déjà entièrement annulée par un avoir");
      const rest = it.creditedCents
        ? `, dont ${agentEuros(it.creditedCents)} déjà annulés : il reste ${agentEuros(left)}`
        : "";
      if (amount !== null && amount > left) {
        refuse(`montant : la facture est de ${agentEuros(it.totalTtcCents)}${rest}`);
      }
      const reason = needText(input, "motif", 300);
      return single({
        kind: "avoir",
        args: { id: kit.newId(), facture_id: id, montant_cents: amount, motif: reason },
        view: {
          titre: `Avoir sur la facture ${it.numero}`,
          fait: `Avoir fait sur la facture ${it.numero}`,
          details: [
            ...(it.client ? [it.client] : []),
            amount !== null
              ? `${agentEuros(amount)} TTC sur ${agentEuros(left)}`
              : it.creditedCents
                ? `Tout ce qui reste de la facture : ${agentEuros(left)} TTC`
                : `Toute la facture : ${agentEuros(left)} TTC`,
            `Motif : ${reason}`,
            "Un avoir ne s'annule pas",
          ],
          bouton: "Faire l'avoir",
        },
        direct: false,
      });
    }

    case "facturer_avancement": {
      const c = site();
      const { situation, situations } = signed(c);
      if (!situations) refuse("sa formule ne comprend pas les factures d'avancement");
      const { previousProgress: previous, number, ...amounts } = situation;
      const percent = (raw: unknown, key: string) =>
        typeof raw === "number" && Number.isInteger(raw) && raw >= 0 && raw <= SITUATION_MAX_PERCENT
          ? raw
          : refuse(`${key} : un pourcentage entier de 0 à 100`);
      const all = input.pourcent === undefined ? null : percent(input.pourcent, "pourcent");
      const steps = Array.isArray(input.detail) ? (input.detail as AgentInput[]) : [];
      const names = [...new Set(amounts.lines.map((l) => l.section?.trim() ?? ""))];
      const parts: Record<string, number> = {};
      const byLine: Record<string, number> = {};
      if (all !== null) for (const name of names) parts[name] = Math.max(all, previous[name] ?? 0);
      for (const step of steps) {
        const value = percent(step.pourcent, "detail");
        if (typeof step.ligne === "number") {
          const line = amounts.lines[step.ligne - 1];
          if (!line?.position) refuse(`detail : pas de ligne ${step.ligne} au devis signé`);
          byLine[situationLineKey(line?.position ?? 0)] = value;
        } else {
          const wanted = String(step.partie ?? "")
            .trim()
            .toLowerCase();
          const name = names.find((n) => n.toLowerCase() === wanted);
          if (name === undefined) {
            return refuse(
              `detail : partie inconnue. Le devis a : ${names.map((n) => n || "les lignes sans partie").join(", ")}`,
            );
          }
          parts[name] = value;
        }
      }
      if (all === null && steps.length === 0) refuse("pourcent, ou detail par partie ou par ligne");
      for (const key of Object.keys(previous)) {
        if (key.startsWith("avenant:")) parts[key] = Math.max(all ?? 0, previous[key] ?? 0);
      }
      let progress = situationCatchUp(amounts.lines, previous, { ...previous, ...parts });
      if (Object.keys(byLine).length || situationByLine(previous)) {
        progress = { ...situationProgressByLine(amounts.lines, progress), ...byLine };
      }
      const bill = situationAmounts({ ...amounts, progress });
      if (bill.totalTtcCents <= 0) {
        refuse("rien de plus à facturer : l'avancement doit dépasser celui de la dernière facture");
      }
      if (bill.complete) {
        refuse(
          "tout serait à 100 % : la fin des travaux se facture avec le solde, après la réception",
        );
      }
      return single({
        kind: "situation",
        args: { id: kit.newId(), chantier_id: c.id, avancement: progress },
        view: {
          titre: `Facture d'avancement n° ${number}, ${who(c)}`,
          fait: `Facture d'avancement n° ${number} créée pour ${who(c)}`,
          details: [
            ...about(c),
            `Travaux faits à ${bill.workPercent} %`,
            `${agentEuros(bill.totalHtCents)} HT, ${agentEuros(bill.totalTtcCents)} TTC, acomptes déjà repris`,
            "Une fois créée, elle ne change plus : seul un avoir la corrige",
          ],
          bouton: "Créer la facture",
          chantier: c.id,
        },
        direct: false,
      });
    }

    case "ecrire_avenant": {
      const c = site();
      const { lines: base, draft } = signed(c);
      const { lines, changes, remarks } = agentAmendmentLines(
        input,
        base,
        facts(),
        draft?.lines ?? [],
      );
      const extra = whole(input, "jours_en_plus", -120, 120) ?? draft?.extraDays ?? 0;
      const wanted = whole(input, "acompte_pourcent", 0, 99);
      const deposit = wanted === null ? (draft?.depositPercent ?? null) : wanted || null;
      if (extra !== (draft?.extraDays ?? 0)) changes.push("durée des travaux");
      if (deposit !== (draft?.depositPercent ?? null)) {
        changes.push(deposit ? `acompte de ${deposit} %` : "sans acompte");
      }
      if (changes.length === 0) {
        refuse(
          remarks.length
            ? `rien n'a changé. ${remarks.join(" ; ")}`
            : "en_plus, en_moins, modifier, retirer ou jours_en_plus : ce qui change",
        );
      }
      if (lines.length === 0 && extra === 0) {
        refuse("l'avenant serait vide : garde une ligne, ou un changement de durée");
      }
      const table = agentAmendmentTable(lines);
      return single({
        kind: "avenant",
        args: {
          chantier_id: c.id,
          avenant_id: draft?.id ?? null,
          base: draft?.updatedAt ?? null,
          lignes: lines.map(amendmentRow),
          jours: extra,
          mode: deposit ? "acompte" : "solde",
          acompte: deposit,
        },
        view: {
          titre: `Avenant pour ${who(c)}`,
          fait: draft ? `Avenant de ${who(c)} mis à jour` : `Avenant écrit pour ${who(c)}`,
          details: [...about(c), ...amendmentDetails(lines, extra, deposit), changes.join(", ")],
          bouton: "Enregistrer l'avenant",
          chantier: c.id,
          tableau: table,
        },
        modele: [
          `L'avenant tel qu'il est maintenant, en brouillon, pas envoyé :\n${agentAmendmentText(lines)}`,
          ...(remarks.length
            ? [`À dire à l'artisan :\n${remarks.map((r) => `- ${r}`).join("\n")}`]
            : []),
        ].join("\n"),
        direct: true,
      });
    }

    case "envoyer_avenant": {
      const c = site();
      const { draft } = signed(c);
      if (!draft) return refuse("aucun avenant en préparation : écris-le avec ecrire_avenant");
      const missing = draft.lines.filter((l) => l.unitPriceHtCents === 0);
      if (missing.length) {
        refuse(
          `il manque un prix à : ${missing.map((l) => l.designation).join(", ")}. Demande-le, puis ecrire_avenant avec modifier`,
        );
      }
      if (draft.lines.length === 0) refuse("l'avenant n'a aucune ligne : ajoute-la d'abord");
      return single({
        kind: "envoyer_avenant",
        args: { chantier_id: c.id, avenant_id: draft.id, base: draft.updatedAt, accord: true },
        view: {
          titre: `Envoyer l'avenant à ${who(c)}`,
          fait: `Avenant envoyé à ${who(c)}`,
          details: [
            ...about(c),
            ...amendmentDetails(draft.lines, draft.extraDays, draft.depositPercent),
            "Le client le lit et le signe",
          ],
          bouton: "Envoyer l'avenant",
          chantier: c.id,
          tableau: agentAmendmentTable(draft.lines),
          accord: AMENDMENT_SEND_STATEMENT,
        },
        direct: false,
      });
    }

    case "regler_devis":
      return single(quoteSettings(input, settings(), heard));

    case "enregistrer_prix": {
      const designation = needText(input, "designation", 200);
      const unit = QUOTE_UNITS.find((u) => u === input.unite) ?? refuse("unite : l'unité du prix");
      const cents = netPrice(input, "prix", "prix_est", settings(), heard);
      if (cents === null) return refuse("prix : son prix de vente");
      const one = agentQuantity({ quantityMilli: 1000, unit, unitLabel: null }).replace(/^1 ?/, "");
      return single({
        kind: "ouvrage",
        args: { designation, unite: unit, prix_cents: cents },
        view: {
          titre: "Garder ce prix dans la bibliothèque",
          fait: "Prix gardé dans votre bibliothèque",
          details: [`${designation} : ${agentEuros(cents)} HT${one ? ` par ${one}` : ""}`],
          bouton: "Garder le prix",
          lien: { ecran: "bibliotheque" },
        },
        direct: true,
      });
    }

    case "modifier_client": {
      const c = input.chantier ? site() : null;
      const id = c
        ? c.clientId ||
          refuse("client MENAO : il tient lui-même ses coordonnées à jour dans son compte")
        : find("client", "client", book.clients).id;
      const card = book.fiches.get(id) ?? refuse("fiche illisible pour le moment");
      const labels: [string, string, string, number][] = [
        ["prenom", "first_name", "Prénom", 80],
        ["nom", "last_name", "Nom", 80],
        ["societe", "company_name", "Société", 160],
        ["telephone", "phone", "Téléphone", 20],
        ["email", "email", "E-mail", 200],
        ["adresse", "adresse", "Adresse", 200],
        ["code_postal", "code_postal", "Code postal", 10],
        ["ville", "ville_nom", "Commune", 120],
        ["note", "notes", "Note", 2000],
      ];
      const changed = labels.flatMap(([key, column, label, max]) => {
        const value = text(input, key, max);
        const was = card[column];
        const same =
          column === "phone" && value && was
            ? readablePhone(value) === readablePhone(was)
            : value === was;
        return value && !same ? [{ column, label, value, was }] : [];
      });
      if (changed.length === 0) refuse("rien ne change sur cette fiche");
      if (card.kind === "particulier" && changed.some((x) => x.column === "company_name")) {
        refuse(
          "societe : c'est la fiche d'un particulier. Un client professionnel s'ajoute avec son SIREN, depuis la page Clients",
        );
      }
      for (const { column, value } of changed) {
        if (column === "phone" && !PHONE.test(value)) refuse("telephone : numéro invalide");
        if (column === "email" && !EMAIL.test(value)) refuse("email : adresse invalide");
      }
      const name = c ? who(c) : (book.clients.get(id)?.name ?? "ce client");
      return single({
        kind: "modifier_client",
        args: {
          client_id: id,
          champs: Object.fromEntries(changed.map(({ column, value }) => [column, value])),
        },
        view: {
          titre: `Corriger la fiche de ${name}`,
          fait: `Fiche de ${name} corrigée`,
          details: changed.map(({ column, label, value, was }) => {
            const shown = (v: string) => (column === "phone" ? readablePhone(v) : v);
            return `${label} : ${was ? `${shown(was)} → ` : ""}${shown(value)}`;
          }),
          bouton: "Corriger",
        },
        direct: true,
      });
    }

    case "annuler_chantier": {
      const c = site();
      if (!["rdv_planifie", "devis_envoye", "devis_en_revision"].includes(c.status)) {
        refuse(
          "un chantier s'annule jusqu'à la signature du devis. Après, l'artisan voit avec son client, ou écrit à l'équipe MENAO",
        );
      }
      const reason = needText(input, "motif", 300);
      return single({
        kind: "annuler_chantier",
        args: { chantier_id: c.id, motif: reason },
        view: {
          titre: `Annuler le chantier de ${who(c)}`,
          fait: `Chantier de ${who(c)} annulé`,
          details: [
            ...about(c),
            `Motif : ${reason}`,
            c.origin === "client" ? "Cette personne n'est pas prévenue" : "Le client est prévenu",
          ],
          bouton: "Annuler le chantier",
          chantier: c.id,
        },
        direct: false,
      });
    }

    case "changer_horaires": {
      const asked = Array.isArray(input.jours) ? (input.jours as AgentInput[]) : [];
      if (asked.length === 0) refuse("jours : au moins un jour");
      const week = new Map<number, { start: string; end: string }[]>();
      for (const h of book.horaires) {
        week.set(h.weekday, [...(week.get(h.weekday) ?? []), { start: h.start, end: h.end }]);
      }
      const touched = new Set<number>();
      for (const day of asked) {
        const at = DAYS.findIndex((d) => d === day.jour);
        if (at < 0) refuse(`jours : ${DAYS.join(", ")}`);
        const ranges = (Array.isArray(day.plages) ? day.plages : []).map((range) => {
          const [first, last] = String(range).split(/\s*[-–]\s*/, 2);
          const start = agentClock(first) ?? refuse("plages : « 08:00-12:00 »");
          const end = agentClock(last) ?? refuse("plages : « 08:00-12:00 »");
          if (timeToMinutes(end) <= timeToMinutes(start)) refuse("plages : la fin après le début");
          return {
            start: minutesToTime(timeToMinutes(start)),
            end: minutesToTime(timeToMinutes(end)),
          };
        });
        week.set(at + 1, ranges);
        touched.add(at + 1);
      }
      const said = (time: string) =>
        time.replace(/^0/, "").replace(":00", " h").replace(":", " h ");
      return single({
        kind: "horaires",
        args: {
          horaires: [...week].flatMap(([weekday, ranges]) =>
            ranges.map((r) => ({ weekday, ...r })),
          ),
        },
        view: {
          titre: "Changer vos horaires",
          fait: "Horaires changés",
          details: [...touched].sort().map((d) => {
            const ranges = week.get(d) ?? [];
            const name = DAYS[d - 1] ?? "";
            return `${name[0]?.toUpperCase()}${name.slice(1)} : ${ranges.map((r) => `${said(r.start)} à ${said(r.end)}`).join(", ") || "fermé"}`;
          }),
          bouton: "Changer les horaires",
          lien: { ecran: "disponibilites" },
        },
        direct: true,
      });
    }

    default:
      return null;
  }
}

const amendmentRow = (l: AgentAmendmentLine) => ({
  direction: l.direction,
  type: l.type,
  designation: l.designation,
  description: l.description || null,
  quantityMilli: l.quantityMilli,
  unit: l.unit,
  unitPriceHtCents: l.unitPriceHtCents,
  vatRateBp: l.vatRateBp,
  quoteLineId: l.quoteLineId,
});

/** Lignes, total, durée et acompte d'un avenant, en quelques mots. */
function amendmentDetails(
  lines: readonly AgentAmendmentLine[],
  extra: number,
  deposit: number | null,
): string[] {
  return [
    ...(lines.length ? agentTableDetails(agentAmendmentTable(lines), lines.length) : []),
    ...(extra ? [`${days(Math.abs(extra))} ${extra > 0 ? "de plus" : "de moins"}`] : []),
    ...(deposit ? [`Acompte de ${deposit} % à la signature`] : []),
  ];
}

/** « +33600000104 » et « 0600000104 » se lisent « 06 00 00 01 04 » ; un autre pays reste tel quel. */
const readablePhone = (value: string) => {
  const digits = value.replace(/[^\d+]/g, "").replace(/^\+33|^0033/, "0");
  return /^0\d{9}$/.test(digits) ? digits.replace(/(\d{2})(?=\d)/g, "$1 ") : value;
};

/**
 * Prix hors taxes à garder, tel que l'artisan l'a dit : jamais supposé par le modèle, et ramené hors
 * taxes à son taux habituel quand il l'a donné « tout compris ».
 */
function netPrice(
  input: AgentInput,
  key: string,
  as: string,
  own: AgentSettings,
  heard: AgentHeard,
): number | null {
  const cents = money(input, key);
  if (cents === null) return null;
  if (!wasHeard(cents / 100, heard.prices)) {
    refuse(`${key} : l'artisan ne l'a pas dit, demande-le`);
  }
  if (input[as] !== "ttc" || !own.vatLiable) return cents;
  const bp = typeof input.tva === "number" ? Math.round(input.tva * 100) : own.vatBp;
  if (!bp || ![550, 1000, 2000].includes(bp)) {
    return refuse(`${key} : il l'a dit TTC et n'a pas de taux de TVA habituel, demande lequel`);
  }
  return Math.round((cents * 10_000) / (10_000 + bp));
}

/** « Mets-moi 40 % d'acompte par défaut », « mon heure est à 55 € » : seul ce qui est dit change. */
function quoteSettings(input: AgentInput, own: AgentSettings, heard: AgentHeard): AgentAction {
  const args: Record<string, unknown> = {};
  const details: string[] = [];
  const change = (key: string, label: string, was: string, now: string, value: unknown) => {
    if (was === now) return;
    args[key] = value;
    details.push(`${label} : ${was} → ${now}`);
  };
  const deposit = whole(input, "acompte_pourcent", 0, 99);
  const start = whole(input, "demarrage_pourcent", 0, 99);
  if (paymentScheduleError(deposit ?? own.depositPercent, start ?? own.startPercent)) {
    refuse("acompte et démarrage : 99 % au plus à eux deux, le reste à la fin des travaux");
  }
  if (deposit !== null) {
    change("acompte", "Acompte", `${own.depositPercent} %`, `${deposit} %`, deposit);
  }
  if (start !== null) {
    change("demarrage", "Paiement au démarrage", `${own.startPercent} %`, `${start} %`, start);
  }
  if (typeof input.tva === "number") {
    const bp = Math.round(input.tva * 100);
    if (!own.vatLiable) refuse("tva : l'entreprise est en franchise de TVA");
    if (![550, 1000, 2000].includes(bp)) refuse("tva : 5,5, 10 ou 20");
    change(
      "tva_bp",
      "TVA proposée",
      own.vatBp ? agentRate(own.vatBp) : "aucune",
      agentRate(bp),
      bp,
    );
  }
  const validity = whole(input, "validite_jours", 1, 365);
  if (validity !== null) {
    if (!(QUOTE_VALIDITY_CHOICES as readonly number[]).includes(validity)) {
      refuse(`validite_jours : ${QUOTE_VALIDITY_CHOICES.join(", ")}`);
    }
    change("validite", "Devis valable", days(own.validityDays), days(validity), validity);
  }
  if (typeof input.note === "string") {
    const note = text(input, "note", QUOTE_NOTE_MAX_LENGTH);
    change("note", "Note en bas des devis", own.note ?? "aucune", note ?? "aucune", note);
  }
  const every = whole(input, "relance_jours", 0, 30);
  const reminders = (n: number) => (n === 0 ? "aucune" : `après ${days(n)}`);
  if (every !== null) {
    change(
      "relance_jours",
      "Relance d'un devis sans réponse",
      reminders(own.reminderDays),
      reminders(every),
      every,
    );
  }
  if (typeof input.relance_avant_fin === "boolean") {
    const yes = (on: boolean) => (on ? "oui" : "non");
    change(
      "relance_avant_fin",
      "Relance avant la fin de validité",
      yes(own.reminderBeforeEnd),
      yes(input.relance_avant_fin),
      input.relance_avant_fin,
    );
  }
  const hour = netPrice(input, "prix_heure", "prix_heure_est", own, heard);
  if (hour !== null) {
    if (hour > 100_000) refuse("prix_heure : trop élevé");
    change(
      "prix_heure_cents",
      "Prix de l'heure",
      own.hourPriceCents ? `${agentEuros(own.hourPriceCents)} HT` : "pas réglé",
      `${agentEuros(hour)} HT`,
      hour,
    );
  }
  if (details.length === 0) refuse("rien ne change : ces réglages sont déjà ceux-là");
  return {
    kind: "reglages_devis",
    args,
    view: {
      titre: "Changer vos réglages de devis",
      fait: "Réglages de devis changés",
      details,
      bouton: "Changer les réglages",
    },
    modele: "Vaut pour les prochains devis ; un devis déjà envoyé ne change pas.",
    direct: true,
  };
}
