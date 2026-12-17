/**
 * Factures électroniques reçues (lot 119, lot C « réception », ADR 0503). Lecture des deux
 * syntaxes admises en France, CII (seule ou dans un PDF Factur-X) et UBL (facture ou avoir), en
 * une forme commune, puis en colonnes d'une pièce « À vérifier » (expense_pieces). Montants lus
 * comme des chaînes décimales et convertis en centimes sans passer par des flottants.
 * Fichier autonome (aucun import) : importé par l'Edge Function einvoice-receive. Les types des
 * dépenses y sont recopiés ; les tests vérifient qu'ils restent compatibles.
 */

// ---------- Types et limites des dépenses (copie de expense-reading, vérifiée par les tests) ----------

/** Unités d'une ligne (EXPENSE_LINE_UNITS). */
export type EInvoiceLineUnit =
  "u" | "h" | "jour" | "m" | "ml" | "m2" | "m3" | "kg" | "l" | "forfait";
/** Longueurs maximales (EXPENSE_LIMITS). */
export const EINVOICE_TEXT_LIMITS = {
  supplierMaxLength: 120,
  referenceMaxLength: 60,
  lineDesignationMaxLength: 200,
  lineReferenceMaxLength: 60,
  maxLines: 100,
  chantierHintMaxLength: 160,
} as const;
/** Indices du chantier (EInvoiceChantierHint). */
export type EInvoiceChantierHint = {
  reference?: string;
  clientName?: string;
  deliveryAddress?: string;
};
/** Colonnes d'une pièce « À vérifier » (ExpensePieceColumns), pour une facture reçue. */
export type EInvoicePieceColumns = {
  is_read: true;
  title: null;
  supplier_name: string | null;
  reference: string | null;
  kind: "facture" | "avoir";
  category: null;
  issued_on: string;
  due_on: string | null;
  paid: boolean;
  total_ht_cents: number;
  total_tva_cents: number;
  lines: {
    designation: string;
    reference: string | null;
    quantity_milli: number | null;
    unit: EInvoiceLineUnit | null;
    unit_price_ht_cents: number | null;
    total_ht_cents: number | null;
  }[];
  chantier_hint: EInvoiceChantierHint | null;
};

// ---------- Lecteur XML minimal ----------
// Assez pour les factures électroniques (CII, UBL), qui sont du XML simple. Ni DTD, ni entités
// déclarées (refusées : pas d'expansion possible), ni espaces de noms résolus : on garde le nom
// local de chaque balise.

export type XmlNode = {
  /** Nom local, sans préfixe d'espace de noms (`rsm:ID` → `ID`). */
  name: string;
  attrs: Record<string, string>;
  children: XmlNode[];
  /** Texte direct de l'élément, espaces de début et de fin retirés. */
  text: string;
};

export class XmlError extends Error {}

const LIMITS = { maxLength: 5_000_000, maxDepth: 64, maxElements: 200_000 };

const local = (qname: string): string => {
  const i = qname.indexOf(":");
  return i === -1 ? qname : qname.slice(i + 1);
};

function decode(raw: string): string {
  return raw.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|lt|gt|amp|quot|apos);/g, (_, e: string) => {
    if (e === "lt") return "<";
    if (e === "gt") return ">";
    if (e === "amp") return "&";
    if (e === "quot") return '"';
    if (e === "apos") return "'";
    const code = e.startsWith("#x") ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) throw new XmlError("entité");
    return String.fromCodePoint(code);
  });
}

const ATTR = /([^\s=/>]+)\s*=\s*("([^"]*)"|'([^']*)')/g;

/** Arbre de l'élément racine ; lève XmlError sur un document mal formé ou trop gros. */
export function parseXml(source: string): XmlNode {
  if (source.length > LIMITS.maxLength) throw new XmlError("trop gros");
  const stack: { node: XmlNode; raw: string; text: string[] }[] = [];
  let root: XmlNode | null = null;
  let count = 0;
  let i = source.charCodeAt(0) === 0xfeff ? 1 : 0;
  while (i < source.length) {
    const lt = source.indexOf("<", i);
    const chunk = source.slice(i, lt === -1 ? source.length : lt);
    if (chunk.length > 0) {
      const top = stack.at(-1);
      if (top) top.text.push(decode(chunk));
      else if (chunk.trim() !== "") throw new XmlError("texte hors racine");
    }
    if (lt === -1) break;
    if (source.startsWith("<!--", lt)) {
      const end = source.indexOf("-->", lt + 4);
      if (end === -1) throw new XmlError("commentaire");
      i = end + 3;
    } else if (source.startsWith("<![CDATA[", lt)) {
      const end = source.indexOf("]]>", lt + 9);
      const top = stack.at(-1);
      if (end === -1 || !top) throw new XmlError("cdata");
      top.text.push(source.slice(lt + 9, end));
      i = end + 3;
    } else if (source.startsWith("<?", lt)) {
      const end = source.indexOf("?>", lt + 2);
      if (end === -1) throw new XmlError("instruction");
      i = end + 2;
    } else if (source.startsWith("<!", lt)) {
      // DOCTYPE et déclarations : jamais dans une facture électronique.
      throw new XmlError("doctype");
    } else if (source.startsWith("</", lt)) {
      const end = source.indexOf(">", lt + 2);
      if (end === -1) throw new XmlError("fermeture");
      const raw = source.slice(lt + 2, end).trim();
      const top = stack.pop();
      if (!top || top.raw !== raw) throw new XmlError("balise mal fermée");
      top.node.text = top.text.join("").trim();
      if (stack.length === 0) root = top.node;
      i = end + 1;
    } else {
      // Fin de balise : premier « > » hors guillemets.
      let j = lt + 1;
      let quote = "";
      while (j < source.length) {
        const c = source[j];
        if (quote) {
          if (c === quote) quote = "";
        } else if (c === '"' || c === "'") quote = c;
        else if (c === ">") break;
        j += 1;
      }
      if (j >= source.length) throw new XmlError("ouverture");
      const selfClosing = source[j - 1] === "/";
      const inner = source.slice(lt + 1, selfClosing ? j - 1 : j);
      const m = /^([^\s/>]+)/.exec(inner);
      if (!m) throw new XmlError("nom");
      const raw = m[1] ?? "";
      const attrs: Record<string, string> = {};
      for (const a of inner.slice(raw.length).matchAll(ATTR)) {
        attrs[local(a[1] ?? "")] = decode(a[3] ?? a[4] ?? "");
      }
      const node: XmlNode = { name: local(raw), attrs, children: [], text: "" };
      count += 1;
      if (count > LIMITS.maxElements) throw new XmlError("trop d'éléments");
      if (root) throw new XmlError("plusieurs racines");
      const parent = stack.at(-1);
      if (parent) parent.node.children.push(node);
      if (selfClosing) {
        if (!parent) root = node;
      } else {
        if (stack.length >= LIMITS.maxDepth) throw new XmlError("trop profond");
        stack.push({ node, raw, text: [] });
      }
      i = j + 1;
    }
  }
  if (stack.length > 0 || !root) throw new XmlError("document incomplet");
  return root;
}

/** Premier enfant direct portant ce nom local. */
export function child(node: XmlNode | null | undefined, name: string): XmlNode | null {
  return node?.children.find((c) => c.name === name) ?? null;
}

/** Enfants directs portant ce nom local. */
export function children(node: XmlNode | null | undefined, name: string): XmlNode[] {
  return node?.children.filter((c) => c.name === name) ?? [];
}

/** Descend un chemin de noms locaux (premier enfant à chaque pas). */
export function path(node: XmlNode | null | undefined, ...names: string[]): XmlNode | null {
  let current: XmlNode | null = node ?? null;
  for (const name of names) current = child(current, name);
  return current;
}

/** Texte au bout d'un chemin, null s'il est absent ou vide. */
export function text(node: XmlNode | null | undefined, ...names: string[]): string | null {
  const t = path(node, ...names)?.text ?? "";
  return t === "" ? null : t;
}

// ---------- Factures ----------

export const EINVOICE_FORMATS = ["facturx", "cii", "ubl"] as const;
export type EInvoiceFormat = (typeof EINVOICE_FORMATS)[number];

/** Motifs de refus proposés à l'artisan (statut « Refusée » renvoyé au fournisseur). */
export const EINVOICE_REFUSAL_REASONS = [
  "prix",
  "deja_payee",
  "pas_pour_nous",
  "doublon",
  "autre",
] as const;
export type EInvoiceRefusalReason = (typeof EINVOICE_REFUSAL_REASONS)[number];

export type EInvoiceLine = {
  designation: string;
  reference: string | null;
  quantityMilli: number | null;
  unit: EInvoiceLineUnit | null;
  unitPriceHtCents: number | null;
  totalHtCents: number | null;
};

export type EInvoiceVat = { ratePercent: string | null; baseCents: number; taxCents: number };

export type EInvoice = {
  syntax: "cii" | "ubl";
  /** Avoir (code 381, ou document UBL CreditNote). */
  isCreditNote: boolean;
  typeCode: string | null;
  number: string;
  issuedOn: string;
  dueOn: string | null;
  currency: string;
  seller: { name: string; siren: string | null; vatNumber: string | null };
  buyer: { name: string | null; siren: string | null };
  /** Référence de l'acheteur ou de sa commande, souvent le nom du chantier. */
  buyerReference: string | null;
  orderReference: string | null;
  deliveryAddress: string | null;
  /** Facture citée par un avoir. */
  precedingInvoice: string | null;
  totalHtCents: number;
  totalTvaCents: number;
  totalTtcCents: number;
  /** Reste à payer annoncé par le fournisseur (0 : déjà réglée). */
  dueCents: number | null;
  vat: EInvoiceVat[];
  lines: EInvoiceLine[];
};

export class EInvoiceError extends Error {
  constructor(readonly code: "illisible" | "format" | "incomplete" | "devise") {
    super(code);
  }
}

// ---------------------------------------------------------------------------------------------
// Nombres et dates
// ---------------------------------------------------------------------------------------------

/** « 1070.5 » → 107050 ; arrondi au centime le plus proche (demi vers le haut, en valeur absolue). */
export function decimalToCents(raw: string | null | undefined): number | null {
  return scaled(raw, 2);
}

/** Quantité en millièmes : « 2.5 » → 2500. */
export function decimalToMilli(raw: string | null | undefined): number | null {
  return scaled(raw, 3);
}

function scaled(raw: string | null | undefined, digits: number): number | null {
  const m = /^\s*([+-]?)(\d{1,12})(?:\.(\d+))?\s*$/.exec(raw ?? "");
  if (!m) return null;
  const frac = (m[3] ?? "").padEnd(digits + 1, "0");
  let value = Number(m[2]) * 10 ** digits + Number(frac.slice(0, digits));
  if (Number(frac.charAt(digits)) >= 5) value += 1;
  return m[1] === "-" ? -value : value;
}

/** Date CII (format 102, « 20270112 ») ou ISO (« 2027-01-12 ») → « 2027-01-12 ». */
export function einvoiceDate(raw: string | null | undefined): string | null {
  const t = (raw ?? "").trim();
  const m = /^(\d{4})-?(\d{2})-?(\d{2})/.exec(t);
  if (!m) return null;
  const iso = `${m[1]}-${m[2]}-${m[3]}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso ? null : iso;
}

/** SIREN tiré d'un identifiant : SIREN, SIRET, ou numéro de TVA français (FRxx + SIREN). */
export function sirenFrom(raw: string | null | undefined): string | null {
  const t = (raw ?? "").replace(/[\s.]/g, "").toUpperCase();
  if (/^\d{9}$/.test(t)) return t;
  if (/^\d{14}$/.test(t)) return t.slice(0, 9);
  const vat = /^FR[0-9A-Z]{2}(\d{9})$/.exec(t);
  return vat?.[1] ?? null;
}

/** Codes d'unité UN/ECE (recommandation 20) → unités MENAO ; inconnu : null. */
const UNITS: Record<string, EInvoiceLineUnit> = {
  C62: "u",
  H87: "u",
  EA: "u",
  XPP: "u",
  HUR: "h",
  DAY: "jour",
  MTR: "m",
  LM: "ml",
  MTK: "m2",
  MTQ: "m3",
  KGM: "kg",
  LTR: "l",
  LS: "forfait",
};

const clip = (value: string | null, max: number): string | null => {
  const t = (value ?? "").replace(/\s+/g, " ").trim();
  return t === "" ? null : t.slice(0, max);
};

// ---------------------------------------------------------------------------------------------
// CII (Factur-X, ZUGFeRD) et UBL
// ---------------------------------------------------------------------------------------------

/** Montant dans la devise de la facture quand l'élément est répété (TaxTotalAmount). */
function inCurrency(nodes: XmlNode[], currency: string): number | null {
  const node =
    nodes.find((n) => !n.attrs.currencyID || n.attrs.currencyID === currency) ?? nodes[0];
  return decimalToCents(node?.text);
}

function lineFromParts(
  designation: string | null,
  reference: string | null,
  quantity: XmlNode | null,
  price: string | null,
  baseQuantity: string | null,
  total: string | null,
): EInvoiceLine | null {
  const name = clip(designation, EINVOICE_TEXT_LIMITS.lineDesignationMaxLength);
  if (!name) return null;
  const qty = decimalToMilli(quantity?.text);
  const base = decimalToMilli(baseQuantity);
  const unitPrice = decimalToCents(price);
  return {
    designation: name,
    reference: clip(reference, EINVOICE_TEXT_LIMITS.lineReferenceMaxLength),
    quantityMilli: qty !== null && qty > 0 ? Math.abs(qty) : null,
    unit: UNITS[quantity?.attrs.unitCode ?? ""] ?? null,
    // Prix pour une quantité de base (« 7,42 € les 10 ») ramené à l'unité.
    unitPriceHtCents:
      unitPrice === null
        ? null
        : base && base > 0
          ? Math.round((unitPrice * 1000) / base)
          : unitPrice,
    totalHtCents: decimalToCents(total),
  };
}

function address(node: XmlNode | null, street: string[], zip: string, city: string): string | null {
  if (!node) return null;
  const parts = [
    ...street.map((s) => text(node, s)),
    [text(node, zip), text(node, city)].filter(Boolean).join(" "),
  ];
  return clip(parts.filter(Boolean).join(", "), 300);
}

function fromCii(root: XmlNode): EInvoice {
  const doc = child(root, "ExchangedDocument");
  const tx = child(root, "SupplyChainTradeTransaction");
  const agreement = child(tx, "ApplicableHeaderTradeAgreement");
  const settlement = child(tx, "ApplicableHeaderTradeSettlement");
  const sum = child(settlement, "SpecifiedTradeSettlementHeaderMonetarySummation");
  const currency = text(settlement, "InvoiceCurrencyCode") ?? "EUR";
  const seller = child(agreement, "SellerTradeParty");
  const buyer = child(agreement, "BuyerTradeParty");
  const typeCode = text(doc, "TypeCode");
  const sellerVat = children(seller, "SpecifiedTaxRegistration")
    .map((r) => child(r, "ID"))
    .find((id) => id && (id.attrs.schemeID ?? "VA") === "VA")?.text;
  const lines = children(tx, "IncludedSupplyChainTradeLineItem").flatMap((item) => {
    const product = child(item, "SpecifiedTradeProduct");
    const price = path(item, "SpecifiedLineTradeAgreement", "NetPriceProductTradePrice");
    const line = lineFromParts(
      text(product, "Name"),
      text(product, "SellerAssignedID"),
      path(item, "SpecifiedLineTradeDelivery", "BilledQuantity"),
      text(price, "ChargeAmount"),
      text(price, "BasisQuantity"),
      text(
        item,
        "SpecifiedLineTradeSettlement",
        "SpecifiedTradeSettlementLineMonetarySummation",
        "LineTotalAmount",
      ),
    );
    return line ? [line] : [];
  });
  return {
    syntax: "cii",
    isCreditNote: typeCode === "381" || typeCode === "261",
    typeCode,
    number: text(doc, "ID") ?? "",
    issuedOn: einvoiceDate(text(doc, "IssueDateTime", "DateTimeString")) ?? "",
    dueOn: einvoiceDate(
      text(settlement, "SpecifiedTradePaymentTerms", "DueDateDateTime", "DateTimeString"),
    ),
    currency,
    seller: {
      name: text(seller, "Name") ?? "",
      siren: sirenFrom(text(seller, "SpecifiedLegalOrganization", "ID")) ?? sirenFrom(sellerVat),
      vatNumber: sellerVat ?? null,
    },
    buyer: {
      name: text(buyer, "Name"),
      siren: sirenFrom(text(buyer, "SpecifiedLegalOrganization", "ID")),
    },
    buyerReference: text(agreement, "BuyerReference"),
    orderReference: text(agreement, "BuyerOrderReferencedDocument", "IssuerAssignedID"),
    deliveryAddress: address(
      path(tx, "ApplicableHeaderTradeDelivery", "ShipToTradeParty", "PostalTradeAddress"),
      ["LineOne", "LineTwo"],
      "PostcodeCode",
      "CityName",
    ),
    precedingInvoice: text(settlement, "InvoiceReferencedDocument", "IssuerAssignedID"),
    totalHtCents: decimalToCents(text(sum, "TaxBasisTotalAmount")) ?? NaN,
    totalTvaCents: inCurrency(children(sum, "TaxTotalAmount"), currency) ?? 0,
    totalTtcCents: decimalToCents(text(sum, "GrandTotalAmount")) ?? NaN,
    dueCents: decimalToCents(text(sum, "DuePayableAmount")),
    vat: children(settlement, "ApplicableTradeTax").map((t) => ({
      ratePercent: text(t, "RateApplicablePercent"),
      baseCents: decimalToCents(text(t, "BasisAmount")) ?? 0,
      taxCents: decimalToCents(text(t, "CalculatedAmount")) ?? 0,
    })),
    lines,
  };
}

function fromUbl(root: XmlNode): EInvoice {
  const isCreditNote = root.name === "CreditNote";
  const currency = text(root, "DocumentCurrencyCode") ?? "EUR";
  const supplier = path(root, "AccountingSupplierParty", "Party");
  const customer = path(root, "AccountingCustomerParty", "Party");
  const legal = path(root, "LegalMonetaryTotal");
  const taxTotals = children(root, "TaxTotal");
  const taxTotal =
    taxTotals.find((t) => child(t, "TaxAmount")?.attrs.currencyID === currency) ?? taxTotals[0];
  const typeCode = text(root, isCreditNote ? "CreditNoteTypeCode" : "InvoiceTypeCode");
  const supplierVat = children(supplier, "PartyTaxScheme")
    .map((s) => text(s, "CompanyID"))
    .find(Boolean);
  const lines = children(root, isCreditNote ? "CreditNoteLine" : "InvoiceLine").flatMap((l) => {
    const line = lineFromParts(
      text(l, "Item", "Name") ?? text(l, "Item", "Description"),
      text(l, "Item", "SellersItemIdentification", "ID"),
      child(l, isCreditNote ? "CreditedQuantity" : "InvoicedQuantity"),
      text(l, "Price", "PriceAmount"),
      text(l, "Price", "BaseQuantity"),
      text(l, "LineExtensionAmount"),
    );
    return line ? [line] : [];
  });
  const tva = decimalToCents(child(taxTotal, "TaxAmount")?.text) ?? 0;
  return {
    syntax: "ubl",
    isCreditNote: isCreditNote || typeCode === "381",
    typeCode,
    number: text(root, "ID") ?? "",
    issuedOn: einvoiceDate(text(root, "IssueDate")) ?? "",
    dueOn: einvoiceDate(text(root, "DueDate") ?? text(root, "PaymentMeans", "PaymentDueDate")),
    currency,
    seller: {
      name:
        text(supplier, "PartyLegalEntity", "RegistrationName") ??
        text(supplier, "PartyName", "Name") ??
        "",
      siren: sirenFrom(text(supplier, "PartyLegalEntity", "CompanyID")) ?? sirenFrom(supplierVat),
      vatNumber: supplierVat ?? null,
    },
    buyer: {
      name:
        text(customer, "PartyLegalEntity", "RegistrationName") ??
        text(customer, "PartyName", "Name"),
      siren: sirenFrom(text(customer, "PartyLegalEntity", "CompanyID")),
    },
    buyerReference: text(root, "BuyerReference"),
    orderReference: text(root, "OrderReference", "ID"),
    deliveryAddress: address(
      path(root, "Delivery", "DeliveryLocation", "Address"),
      ["StreetName", "AdditionalStreetName"],
      "PostalZone",
      "CityName",
    ),
    precedingInvoice: text(root, "BillingReference", "InvoiceDocumentReference", "ID"),
    totalHtCents: decimalToCents(text(legal, "TaxExclusiveAmount")) ?? NaN,
    totalTvaCents: tva,
    totalTtcCents: decimalToCents(text(legal, "TaxInclusiveAmount")) ?? NaN,
    dueCents: decimalToCents(text(legal, "PayableAmount")),
    vat: children(taxTotal, "TaxSubtotal").map((s) => ({
      ratePercent: text(s, "TaxCategory", "Percent"),
      baseCents: decimalToCents(text(s, "TaxableAmount")) ?? 0,
      taxCents: decimalToCents(text(s, "TaxAmount")) ?? 0,
    })),
    lines,
  };
}

/**
 * XML d'une facture électronique (CII ou UBL) → forme commune. Lève EInvoiceError :
 * « illisible » (XML mal formé), « format » (ni CII ni UBL), « incomplete » (numéro, date,
 * fournisseur ou montants manquants, ou totaux incohérents), « devise » (autre que l'euro).
 */
export function parseEInvoiceXml(xml: string): EInvoice {
  let root: XmlNode;
  try {
    root = parseXml(xml);
  } catch (error) {
    if (error instanceof XmlError) throw new EInvoiceError("illisible");
    throw error;
  }
  let invoice: EInvoice;
  if (root.name === "CrossIndustryInvoice") invoice = fromCii(root);
  else if (root.name === "Invoice" || root.name === "CreditNote") invoice = fromUbl(root);
  else throw new EInvoiceError("format");
  if (invoice.currency !== "EUR") throw new EInvoiceError("devise");
  if (
    !invoice.number ||
    !invoice.issuedOn ||
    !invoice.seller.name ||
    !Number.isFinite(invoice.totalHtCents) ||
    !Number.isFinite(invoice.totalTtcCents) ||
    invoice.totalHtCents + invoice.totalTvaCents !== invoice.totalTtcCents
  ) {
    throw new EInvoiceError("incomplete");
  }
  return invoice;
}

/** Ce qui sert à proposer le chantier (ADR 0494) : référence de l'acheteur, adresse de livraison. */
export function einvoiceChantierHint(invoice: EInvoice): EInvoiceChantierHint | null {
  const hint: EInvoiceChantierHint = {};
  const max = EINVOICE_TEXT_LIMITS.chantierHintMaxLength;
  const reference = clip(invoice.buyerReference ?? invoice.orderReference, max);
  const address = clip(invoice.deliveryAddress, max);
  if (reference) hint.reference = reference;
  if (address) hint.deliveryAddress = address;
  return Object.keys(hint).length > 0 ? hint : null;
}

/**
 * Facture reçue → colonnes de la pièce « À vérifier ». Un avoir est une dépense négative (montants
 * de signe opposé, ADR 0503). Les montants viennent du fournisseur : ils ne se modifient pas.
 */
export function einvoicePieceColumns(invoice: EInvoice): EInvoicePieceColumns {
  const sign = invoice.isCreditNote ? -1 : 1;
  const abs = (n: number) => Math.abs(n) * sign;
  return {
    is_read: true,
    title: null,
    supplier_name: clip(invoice.seller.name, EINVOICE_TEXT_LIMITS.supplierMaxLength),
    reference: clip(invoice.number, EINVOICE_TEXT_LIMITS.referenceMaxLength),
    kind: invoice.isCreditNote ? "avoir" : "facture",
    category: null,
    issued_on: invoice.issuedOn,
    due_on: invoice.isCreditNote ? null : invoice.dueOn,
    paid: !invoice.isCreditNote && invoice.dueCents === 0 && invoice.totalTtcCents !== 0,
    total_ht_cents: abs(invoice.totalHtCents),
    total_tva_cents: abs(invoice.totalTvaCents),
    lines: invoice.lines.slice(0, EINVOICE_TEXT_LIMITS.maxLines).map((line) => ({
      designation: line.designation,
      reference: line.reference,
      quantity_milli: line.quantityMilli,
      unit: line.unit,
      unit_price_ht_cents: line.unitPriceHtCents === null ? null : Math.abs(line.unitPriceHtCents),
      total_ht_cents: line.totalHtCents === null ? null : Math.abs(line.totalHtCents),
    })),
    chantier_hint: einvoiceChantierHint(invoice),
  };
}

/** Ce qui est gardé à côté de la pièce (table received_einvoices) : identité du document. */
export function einvoiceRecord(invoice: EInvoice) {
  return {
    syntax: invoice.syntax,
    is_credit_note: invoice.isCreditNote,
    number: clip(invoice.number, 60),
    supplier_name: clip(invoice.seller.name, 120),
    supplier_siren: invoice.seller.siren,
    supplier_vat_number: clip(invoice.seller.vatNumber, 20),
    buyer_siren: invoice.buyer.siren,
    preceding_invoice: clip(invoice.precedingInvoice, 60),
    issued_on: invoice.issuedOn,
    total_ttc_cents: invoice.totalTtcCents,
  };
}
