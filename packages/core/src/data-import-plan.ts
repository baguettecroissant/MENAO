import {
  clientIdByName,
  findClient,
  type ImportClientFields,
  type KnownClient,
  looksLikeCompany,
  parseImportEmail,
  parseImportPhone,
  parseImportPostalCode,
  properName,
  splitImportedName,
} from "./data-import";
import {
  editedLines,
  quoteBlocker,
  type QuoteAnswer,
  type QuoteBlocker,
  quoteGapCents,
  quoteState,
  type QuoteState,
  type ReadLine,
  type ReadQuote,
} from "./data-import-documents";
import { guessLineType } from "./quick-line";
import { quoteTotals } from "./quote";

/**
 * Reprise des données (F-519, ADR 0676) : d'un devis lu à un devis repris. Le client est retrouvé
 * dans le carnet, les totaux sont recalculés avec les règles d'un devis MENAO.
 */

/** Client du devis, en fiche du carnet ; null si l'original n'a pas de nom. */
export function quoteClient(
  quote: Pick<ReadQuote, "client">,
  name: string | null,
): ImportClientFields | null {
  const c = quote.client;
  const person = [c.firstName, c.lastName].filter(Boolean).join(" ") || (name ?? "").trim();
  const company = c.companyName ?? (looksLikeCompany(person) ? person : null);
  if (!company && !person) return null;
  const split = c.firstName
    ? { firstName: properName(c.firstName), lastName: c.lastName ? properName(c.lastName) : null }
    : splitImportedName(person);
  const alone = company !== null && person === company;
  return {
    kind: company ? "pro" : "particulier",
    firstName: alone ? null : split.firstName,
    lastName: alone ? null : split.lastName || null,
    companyName: company,
    siren: company ? c.siren : null,
    email: parseImportEmail(c.email ?? "") ?? null,
    phone: parseImportPhone(c.phone ?? "") ?? null,
    adresse: c.adresse,
    codePostal: parseImportPostalCode(c.codePostal),
    ville: c.ville ? properName(c.ville) : null,
    notes: null,
  };
}

/** Nom à l'écran : la société, sinon la personne. */
export const importClientName = (
  c: Pick<ImportClientFields, "companyName" | "firstName" | "lastName">,
): string => c.companyName ?? [c.firstName, c.lastName].filter(Boolean).join(" ");

/** La fiche du carnet qui va avec ce client ; son nom seul suffit s'il n'en existe qu'une. */
export const knownQuoteClient = (
  client: ImportClientFields,
  known: readonly KnownClient[],
): string | null =>
  findClient(client, known)?.id ?? clientIdByName(importClientName(client), known);

export type QuoteReview = {
  lines: ReadLine[];
  state: QuoteState;
  totalTtcCents: number;
  discountCents: number;
  /** Écart avec le total imprimé ; 0 si tout tombe juste. */
  gapCents: number;
  depositCents: number;
  client: ImportClientFields | null;
  needsSiren: boolean;
  blocker: QuoteBlocker | null;
};

/** Le devis tel qu'il sera repris, avec les corrections de l'artisan. */
export function reviewQuote(
  quote: ReadQuote,
  answer: QuoteAnswer,
  input: {
    /** Nom lu au premier tri, si la lecture détaillée n'en a pas. */
    fallbackName: string | null;
    /** La fiche du carnet a déjà son SIREN. */
    knownSiren: (client: ImportClientFields) => boolean;
    /** L'original est un PDF ou une photo. */
    hasOriginal: boolean;
  },
): QuoteReview {
  const lines = editedLines(quote.lines, answer);
  const state = quoteState(quote, answer);
  const { totalTtcCents, discountHtCents } = quoteTotals(
    lines.map((l) => ({
      quantityMilli: l.quantityMilli ?? 0,
      unitPriceHtCents: l.unitPriceHtCents ?? 0,
      vatRateBp: l.vatRateBp ?? 0,
      isOption: l.isOption,
    })),
    quote.discountCents ? { amountCents: quote.discountCents } : null,
  );
  const client = quoteClient(quote, answer.clientName || input.fallbackName);
  const siren = /^\d{9}$/.test(answer.siren ?? "") || Boolean(client?.siren);
  const needsSiren = client?.kind === "pro" && !siren && !input.knownSiren(client);
  const gapCents = quoteGapCents(quote.printed.ttc, totalTtcCents);
  const depositCents = answer.depositCents ?? quote.depositCents;
  return {
    lines,
    state,
    totalTtcCents,
    discountCents: discountHtCents,
    gapCents,
    depositCents,
    client,
    needsSiren,
    blocker: quoteBlocker({
      lines,
      state,
      gapCents,
      totalTtcCents,
      depositCents,
      hasClient: client !== null,
      needsSiren,
      hasOriginal: input.hasOriginal,
    }),
  };
}

/** Ce qui part à la base (artisan_import_quote) ; null tant qu'une valeur manque. */
export function importedQuote(
  quote: ReadQuote,
  answer: QuoteAnswer,
  review: QuoteReview,
  clientId: string | null,
) {
  const { client } = review;
  if (review.blocker || !client) return null;
  return {
    state: review.state,
    numero: quote.numero,
    issuedOn: quote.issuedOn,
    signedOn: quote.signedOn,
    title: quote.title,
    clientId,
    client: clientId ? null : client,
    siren: answer.siren || client.siren,
    site: quote.site ?? {
      adresse: client.adresse,
      codePostal: client.codePostal,
      ville: client.ville,
    },
    lines: review.lines.map((l) => ({
      type:
        l.unit === "h" || l.unit === "jour"
          ? "main_oeuvre"
          : (guessLineType(l.designation) ?? "materiel"),
      designation: l.designation,
      description: l.description,
      quantityMilli: l.quantityMilli,
      unit: l.unit,
      unitLabel: l.unitLabel,
      unitPriceHtCents: l.unitPriceHtCents,
      vatRateBp: l.vatRateBp,
      section: l.section,
      isOption: l.isOption,
    })),
    discountCents: quote.discountCents,
    depositCents: review.state === "signe" ? review.depositCents : 0,
    depositRef: answer.depositRef ?? quote.depositRef,
  };
}

/** Années, de la plus récente à la plus ancienne ; « sans date » (null) en dernier. */
export function invoiceYears(
  invoices: readonly { issuedOn: string | null }[],
): { year: number | null; count: number }[] {
  const counts = new Map<number | null, number>();
  for (const { issuedOn } of invoices) {
    const year = issuedOn ? Number(issuedOn.slice(0, 4)) : null;
    counts.set(year, (counts.get(year) ?? 0) + 1);
  }
  return [...counts]
    .map(([year, count]) => ({ year, count }))
    .sort((a, b) => (b.year ?? 0) - (a.year ?? 0));
}
