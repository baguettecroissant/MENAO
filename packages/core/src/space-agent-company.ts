/**
 * Ce que l'assistante sait de l'entreprise au-delà de ses chantiers (F-429, ADR 0597) : appels
 * d'offres, prix des bibliothèques, rentabilité et dossier, en texte court. Les montants sont ceux
 * des écrans (`tenderTotals`, `chantierProfit`) : le modèle n'additionne jamais rien lui-même.
 */
import { chantierProfit, type ChantierProfitInput } from "./chantier-profit";
import type { DpgfUnit } from "./dpgf";
import { markOptions } from "./dpgf-options";
import { tenderGaps, type TenderLineAmounts, tenderTotals } from "./dpgf-totals";
import { daysUntil } from "./expiry";
import { parisToday } from "./project";
import { lineTotalHtCents } from "./quote";
import { agentEuros } from "./agent-quote";
import { agentDay } from "./space-agent-actions";
import type { AgentRefs } from "./space-agent-tools";
import {
  sortTenders,
  tenderDaysLeft,
  type TenderLotLine,
  tenderLotProgress,
  type TenderStatus,
} from "./tender-board";
import { territoryLabel, type ZoneMode } from "./zone-territories";

const join = (parts: readonly (string | null | undefined | false)[], by = " | ") =>
  parts.filter(Boolean).join(by);
/** « 1 facture », « 3 factures ». */
export const agentCount = (count: number, one: string, more = `${one}s`) =>
  `${count} ${count > 1 ? more : one}`;
const NUMBER = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 });
const UNITS: Record<DpgfUnit, string> = {
  u: "u",
  h: "h",
  jour: "jour",
  m: "ml",
  ml: "ml",
  m2: "m²",
  m3: "m³",
  kg: "kg",
  l: "l",
  forfait: "forfait",
};
const unitSaid = (unit: string | null) => (unit ? (UNITS[unit as DpgfUnit] ?? unit) : null);

// ---------------------------------------------------------------------------
// Appels d'offres
// ---------------------------------------------------------------------------

export type AgentTender = {
  id: string;
  name: string;
  client: string | null;
  /** Jour de remise, AAAA-MM-JJ. */
  dueOn: string | null;
  status: string;
  vatRateBp: number;
};
export type AgentTenderLine = TenderLineAmounts &
  TenderLotLine & {
    /** Pour y poser un prix. */
    id?: string;
    designation: string;
    code: string | null;
    unit: string | null;
  };

const TENDER_STATUS: Record<TenderStatus, string> = {
  en_cours: "à rendre",
  envoye: "envoyé, réponse attendue",
  retenu: "retenu",
  perdu: "non retenu",
};

/** Ligne d'un appel d'offres : repère, nom, client, suivi et date de remise. */
export function agentTenderLine(
  tender: AgentTender,
  refs: Pick<AgentRefs, "ref">,
  now: Date,
): string {
  const days = tenderDaysLeft(tender.dueOn, now);
  const due =
    tender.dueOn && days !== null
      ? `remise ${agentDay(tender.dueOn, parisToday(now))}${
          tender.status !== "en_cours"
            ? ""
            : days < 0
              ? " (date passée)"
              : days === 0
                ? " (aujourd'hui)"
                : ` (dans ${agentCount(days, "jour")})`
        }`
      : tender.status === "en_cours"
        ? "sans date de remise"
        : null;
  return `- [${refs.ref("appel_offres", tender.id)}] ${join([
    tender.name,
    tender.client,
    TENDER_STATUS[tender.status as TenderStatus] ?? tender.status,
    due,
  ])}`;
}

/** Appels d'offres dans l'ordre de l'écran, la remise la plus proche d'abord. */
export function agentTenderList(
  tenders: readonly AgentTender[],
  refs: Pick<AgentRefs, "ref">,
  now: Date,
): string[] {
  return sortTenders(
    tenders.map((t) => ({ ...t, due_on: t.dueOn })),
    now,
  ).map((t) => agentTenderLine(t, refs, now));
}

const TENDER_ROWS = 25;

/** Poste : numéro, désignation, quantité, prix et montant. */
export function agentTenderPost(
  line: AgentTenderLine & { isOption?: boolean },
  refs?: Pick<AgentRefs, "ref">,
): string {
  const { quantityMilli, unitPriceHtCents } = line;
  const unit = unitSaid(line.unit);
  return `- ${line.id && refs ? `[${refs.ref("poste", line.id)}] ` : ""}${join([
    join([line.code, line.designation], " "),
    line.lot ? (/^lot\b/i.test(line.lot) ? line.lot : `lot ${line.lot}`) : null,
    quantityMilli === null
      ? "sans quantité"
      : join([NUMBER.format(quantityMilli / 1000), unit], " "),
    unitPriceHtCents === null
      ? "sans prix"
      : `${agentEuros(unitPriceHtCents)} HT${unit && unit !== "forfait" ? ` par ${unit}` : ""}`,
    quantityMilli !== null && unitPriceHtCents !== null
      ? `${agentEuros(lineTotalHtCents(quantityMilli, unitPriceHtCents))} HT en tout`
      : null,
    line.isOption ? "en option" : null,
  ])}`;
}

/** Un appel d'offres en entier : avancement, totaux, lots, postes sans prix et postes les plus lourds. */
export function agentTenderText(input: {
  tender: AgentTender;
  lines: readonly AgentTenderLine[];
  /** Pièces du dossier (plans, cahier des charges…). */
  documents: readonly string[];
  /** Postes qui répondent aux mots cherchés ; null : rien n'a été cherché. */
  found: readonly AgentTenderLine[] | null;
  refs: Pick<AgentRefs, "ref">;
  now: Date;
}): string {
  const { tender, documents, found } = input;
  const lines = markOptions(input.lines);
  const totals = tenderTotals(lines, tender.vatRateBp);
  const gaps = tenderGaps(lines);
  const posts = lines.filter((l) => l.kind === "poste");
  const base = posts.filter((l) => !l.isOption);
  const amount = (l: AgentTenderLine) =>
    l.quantityMilli === null || l.unitPriceHtCents === null
      ? 0
      : lineTotalHtCents(l.quantityMilli, l.unitPriceHtCents);
  const toPrice = posts.filter((l) => l.quantityMilli === null || l.unitPriceHtCents === null);
  const heavy = base
    .filter((l) => amount(l) > 0)
    .sort((a, b) => amount(b) - amount(a))
    .slice(0, 5);
  const lots = tenderLotProgress(lines).filter((l) => l.lot);
  const block = (title: string, rows: readonly string[]) =>
    rows.length ? `${title}\n${rows.join("\n")}` : null;
  const post = (l: AgentTenderLine) => agentTenderPost(l, input.refs);
  const wanted = found?.map((f) => lines[input.lines.indexOf(f)] ?? f);
  return [
    agentTenderLine(tender, input.refs, input.now),
    posts.length === 0
      ? "Aucun poste : le bordereau n'est pas encore importé."
      : `${agentCount(totals.priced, "poste chiffré", "postes chiffrés")} sur ${totals.posts}. Offre de base : ${agentEuros(totals.totalHtCents)} HT, ${agentEuros(totals.totalTtcCents)} TTC.`,
    totals.options
      ? `Options et variantes, hors du total : ${agentCount(totals.options, "poste")}, ${agentEuros(totals.optionsHtCents)} HT.`
      : null,
    gaps.changed
      ? `Quantités changées par l'artisan : ${agentCount(gaps.changed, "poste")}${gaps.underestimated ? `, dont ${gaps.underestimated} au-dessus de l'architecte (${agentEuros(gaps.underestimatedHtCents)} HT de plus)` : ""}.`
      : null,
    documents.length ? `Pièces du dossier : ${documents.join(" ; ")}.` : null,
    wanted
      ? (block("Postes trouvés", wanted.slice(0, TENDER_ROWS).map(post)) ??
        "Aucun poste avec ces mots.")
      : null,
    block(
      "Par lot",
      lots.map((lot) => {
        const inLot = base.filter((l) => (l.lot?.trim() || "") === lot.lot);
        return `- ${lot.name === lot.lot ? lot.name : `${lot.lot} ${lot.name}`} : ${lot.priced} sur ${lot.posts} chiffrés, ${agentEuros(inLot.reduce((sum, l) => sum + amount(l), 0))} HT`;
      }),
    ),
    wanted
      ? null
      : block("Postes sans prix ou sans quantité", [
          ...toPrice.slice(0, TENDER_ROWS).map(post),
          ...(toPrice.length > TENDER_ROWS
            ? [`(${toPrice.length - TENDER_ROWS} autres postes)`]
            : []),
        ]),
    wanted ? null : block("Postes les plus lourds", heavy.map(post)),
  ]
    .filter(Boolean)
    .join("\n");
}

// ---------------------------------------------------------------------------
// Prix
// ---------------------------------------------------------------------------

export type AgentPrice = {
  designation: string;
  unit: string | null;
  /** Prix de vente HT d'une unité ; null sans prix de l'heure. */
  unitPriceCents: number | null;
  /** Heures de pose d'une unité. */
  hours: number | null;
  origin: string;
  /** Pour reprendre cet ouvrage dans un devis. */
  code?: string;
};
export type AgentSupply = {
  designation: string;
  unit: string;
  priceCents: number | null;
  origin: string;
};

/** Sans prix de l'heure, ni les ouvrages MENAO ni une estimation n'ont de prix. */
export const AGENT_NO_HOUR_PRICE =
  "L'artisan n'a pas donné son prix de l'heure : les ouvrages MENAO et tes estimations restent sans prix. Demande-le-lui une seule fois, garde-le avec regler_devis, puis chiffre.";

/** Prix trouvés ; avec une quantité, le montant et le temps de chacun sont déjà calculés. */
export function agentPriceText(input: {
  prices: readonly AgentPrice[];
  supplies: readonly AgentSupply[];
  quantityMilli: number | null;
  /** L'artisan n'a pas donné son prix de l'heure. */
  noHourPrice: boolean;
}): string {
  const { quantityMilli } = input;
  const times = quantityMilli === null ? null : `pour ${NUMBER.format(quantityMilli / 1000)}`;
  return [
    input.prices.length
      ? `Prix de vente HT\n${input.prices
          .map((p) => {
            const unit = unitSaid(p.unit);
            return `- ${join([
              p.designation,
              p.unitPriceCents === null
                ? "sans prix de vente"
                : `${agentEuros(p.unitPriceCents)} HT${unit ? ` par ${unit}` : ""}`,
              p.hours === null
                ? null
                : `${NUMBER.format(p.hours)} h de travail par ${unit ?? "unité"}`,
              times && quantityMilli !== null && p.unit !== "forfait"
                ? join(
                    [
                      p.unitPriceCents === null
                        ? null
                        : `${agentEuros(lineTotalHtCents(quantityMilli, p.unitPriceCents))} HT`,
                      p.hours === null
                        ? null
                        : `${NUMBER.format(Math.round((p.hours * quantityMilli) / 100) / 10)} h`,
                    ],
                    " et ",
                  ).replace(/^(?=.)/, `${times}${unit ? ` ${unit}` : ""} : `)
                : null,
              p.origin,
              p.code ? `code ${p.code}` : null,
            ])}`;
          })
          .join("\n")}`
      : "Aucun ouvrage trouvé avec ces mots.",
    input.supplies.length
      ? `Fournitures, prix d'achat HT\n${input.supplies
          .map(
            (x) =>
              `- ${join([
                x.designation,
                x.priceCents === null
                  ? "prix inconnu"
                  : `${agentEuros(x.priceCents)} HT par ${unitSaid(x.unit) ?? x.unit}`,
                x.origin,
              ])}`,
          )
          .join("\n")}`
      : null,
    input.noHourPrice ? AGENT_NO_HOUR_PRICE : null,
  ]
    .filter(Boolean)
    .join("\n");
}

// ---------------------------------------------------------------------------
// Rentabilité
// ---------------------------------------------------------------------------

/** Marge d'un chantier signé, avant la main-d'œuvre de l'entreprise ; null sans dépense rattachée. */
export function agentProfitText(row: ChantierProfitInput): string | null {
  if (row.expenseCount === 0) return null;
  const p = chantierProfit(row);
  return `${agentEuros(p.signedHtCents)} HT signés, ${agentEuros(p.expensesHtCents)} HT de dépenses, marge ${agentEuros(p.marginCents)} HT${p.marginPercent === null ? "" : ` (${p.marginPercent} %)`}, avant ses heures de travail${
    p.planned && p.planned.direction !== "equal"
      ? ` ; achats ${p.planned.direction === "over" ? "au-dessus" : "en dessous"} du prévu de ${agentEuros(p.planned.gapCents)}`
      : ""
  }`;
}

// ---------------------------------------------------------------------------
// Dossier de l'entreprise
// ---------------------------------------------------------------------------

export type AgentCompany = {
  name: string | null;
  legalName: string | null;
  siret: string | null;
  address: string | null;
  vatNumber: string | null;
  experienceYears: number | null;
  trades: readonly string[];
  zone: {
    mode: ZoneMode | null;
    base: string | null;
    radiusKm: number | null;
    communes: readonly string[];
    /** Codes des départements ou des régions choisis. */
    territories: readonly string[];
  };
  /** Travaux acceptés, en centimes HT. */
  jobRange: { minCents: number | null; maxCents: number | null };
  depositPercent: number | null;
  pricing: {
    hourPriceCents: number | null;
    hourCostCents: number | null;
    supplyCoefBp: number | null;
  };
  /** Ce qui est en place dans son espace : de quoi dire ce qui manque (F-499). */
  setup: { logo: boolean; presentation: boolean; photos: number; onlinePayments: boolean };
  documents: readonly {
    type: string;
    status: string;
    endsOn: string | null;
    insurer: string | null;
    number: string | null;
    refusal: string | null;
  }[];
  team: {
    seats: number;
    used: number;
    members: readonly { name: string; role: string; pending: boolean; suspended: boolean }[];
  } | null;
  usage: {
    requests: number;
    requestLimit: number | null;
    trades: number;
    tradeLimit: number | null;
  } | null;
};

const DOCUMENTS: Record<string, string> = {
  kbis: "Kbis",
  decennale: "Assurance décennale",
  rc_pro: "Assurance RC professionnelle",
  identite: "Pièce d'identité",
  urssaf: "Attestation URSSAF ou MSA",
};
const DOCUMENT_STATUS: Record<string, string> = {
  valide: "en règle",
  en_attente: "en cours de vérification",
  refuse: "refus, à redéposer",
};

function zoneSaid({ mode, base, radiusKm, communes, territories }: AgentCompany["zone"]): string {
  switch (mode) {
    case "france":
      return "toute la France";
    case "regions":
    case "departements":
      return territories.map((code) => territoryLabel(mode, code)).join(", ") || "non réglée";
    case "communes":
      return communes.length > 20
        ? `${communes.slice(0, 20).join(", ")} et ${communes.length - 20} autres communes`
        : communes.join(", ") || "non réglée";
    case "rayon":
      return radiusKm && base ? `rayon de ${radiusKm} km depuis ${base}` : "non réglée";
    default:
      return "non réglée";
  }
}

/** Dossier de l'entreprise : identité, papiers et leurs échéances, métiers, zone, tarifs, équipe. */
export function agentCompanyText(c: AgentCompany, now: Date): string {
  const today = parisToday(now);
  const { minCents, maxCents } = c.jobRange;
  return [
    join(
      [
        `Entreprise : ${c.name ?? c.legalName ?? "sans nom"}`,
        c.legalName && c.name && c.legalName !== c.name ? `raison sociale ${c.legalName}` : null,
        c.siret ? `SIRET ${c.siret}` : null,
        c.vatNumber ? `TVA ${c.vatNumber}` : null,
        c.address,
        c.experienceYears ? `${agentCount(c.experienceYears, "an")} d'expérience` : null,
      ],
      ", ",
    ),
    `Papiers :\n${
      c.documents
        .map((d) => {
          const left = d.endsOn ? daysUntil(d.endsOn, today) : null;
          return `- ${join([
            DOCUMENTS[d.type] ?? d.type,
            left !== null && left < 0 && d.status === "valide"
              ? "à renouveler"
              : (DOCUMENT_STATUS[d.status] ?? d.status),
            d.refusal ? `motif : ${d.refusal}` : null,
            d.insurer,
            d.number ? `contrat n° ${d.number}` : null,
            d.endsOn && left !== null
              ? left < 0
                ? `échéance passée depuis le ${agentDay(d.endsOn, today)}`
                : `valable jusqu'au ${agentDay(d.endsOn, today)}${left <= 60 ? ` (${left === 0 ? "aujourd'hui" : `dans ${agentCount(left, "jour")}`})` : ""}`
              : null,
          ])}`;
        })
        .join("\n") || "aucun déposé"
    }`,
    `Métiers : ${c.trades.join(", ") || "aucun"}${c.usage?.tradeLimit ? ` (${c.usage.trades} sur ${c.usage.tradeLimit} dans sa formule)` : ""}.`,
    `Zone d'intervention : ${zoneSaid(c.zone)}.`,
    minCents || maxCents
      ? `Travaux acceptés : ${join([minCents ? `à partir de ${agentEuros(minCents)}` : null, maxCents ? `jusqu'à ${agentEuros(maxCents)}` : null], " ")}.`
      : null,
    `Tarifs : ${join(
      [
        c.pricing.hourPriceCents
          ? `heure vendue ${agentEuros(c.pricing.hourPriceCents)} HT`
          : "prix de l'heure pas encore donné",
        c.pricing.hourCostCents
          ? `heure qui lui coûte ${agentEuros(c.pricing.hourCostCents)}`
          : null,
        c.pricing.supplyCoefBp
          ? `coefficient sur les fournitures ${NUMBER.format(c.pricing.supplyCoefBp / 10_000)}`
          : null,
        c.depositPercent === null ? null : `acompte habituel ${c.depositPercent} %`,
      ],
      ", ",
    )}.`,
    `Réglages : ${[
      c.setup.logo
        ? "logo en place sur ses devis et factures"
        : "AUCUN LOGO : ses devis et factures sortent sans (écran « logo »)",
      c.setup.onlinePayments
        ? "paiement en ligne activé"
        : "PAIEMENT EN LIGNE PAS ACTIVÉ : ses clients ne peuvent pas payer par carte (écran « paiements »)",
      c.setup.presentation
        ? "présentation écrite sur sa fiche"
        : "pas de présentation sur sa fiche (écran « modifier_fiche »)",
      c.setup.photos
        ? `${agentCount(c.setup.photos, "photo de réalisation", "photos de réalisations")} sur sa fiche`
        : "aucune photo de réalisation sur sa fiche (écran « modifier_fiche »)",
    ].join(" ; ")}.`,
    c.usage
      ? `Demandes reçues ce mois-ci : ${c.usage.requests}${c.usage.requestLimit ? ` sur ${c.usage.requestLimit}` : ", sans limite"}.`
      : null,
    c.team
      ? `Équipe : ${agentCount(c.team.used, "compte utilisé", "comptes utilisés")} sur ${c.team.seats}, le patron compris${
          c.team.members.length
            ? `\n${c.team.members
                .map(
                  (m) =>
                    `- ${join([
                      m.name,
                      m.role === "chef" ? "chef d'équipe" : "ouvrier",
                      m.suspended ? "accès suspendu" : m.pending ? "invitation envoyée" : null,
                    ])}`,
                )
                .join("\n")}`
            : "."
        }`
      : null,
  ]
    .filter(Boolean)
    .join("\n");
}
