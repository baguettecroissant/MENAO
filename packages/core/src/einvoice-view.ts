/**
 * Bloc « Facture électronique » de Mon entreprise (lot 120, F-313, ADR 0504), site et appli :
 * lecture de `my_einvoice_connection()` et état affiché. Le bandeau d'Argent (décision 8) et le
 * bouton « Factures électroniques » de Dépenses en découlent.
 */
import {
  EINVOICE_CONNECTION_STATUSES,
  type EInvoiceConnectionStatus,
  type SuperPdpEnv,
} from "./einvoice-connection";
import {
  ereportingFrom,
  ereportingStarted,
  invoiceEReportingMention,
  type EReportingDeclarant,
  type EReportingDeclarationStatus,
  type InvoiceEReporting,
  type InvoiceEReportingState,
} from "./einvoice-ereporting";
import { EINVOICE_EMISSION_STATES, type EInvoiceEmissionState } from "./einvoice-emission";

export type EInvoiceConnectionView = {
  /** Interrupteur `factures_electroniques_actives` (fermé tant que le contrat n'est pas signé). */
  open: boolean;
  /** null : jamais relié. */
  status: EInvoiceConnectionStatus | null;
  env: SuperPdpEnv | null;
  companyName: string | null;
  directoryIdentifier: string | null;
  keepElsewhere: boolean;
  lastSyncAt: string | null;
  connectedAt: string | null;
  receivedThisMonth: number;
  /** Ventes aux particuliers (lot 121) : qui déclare ; null tant que le responsable n'a pas répondu. */
  ereportingBy: EReportingDeclarant | null;
  ereportingSince: string | null;
  lastDeclarationStatus: EReportingDeclarationStatus | null;
  lastDeclarationPeriodEnd: string | null;
  reportedTransactionsThisMonth: number;
  reportedPaymentsThisMonth: number;
  reportsInCorrection: number;
};

/** État du bloc : « Bientôt », « À relier », ou l'état du raccordement. */
export type EInvoiceBlockState =
  "bientot" | "a_relier" | Exclude<EInvoiceConnectionStatus, "deliee">;

const text = (value: unknown): string | null =>
  typeof value === "string" && value.trim() ? value : null;

/** Réponse de `my_einvoice_connection()` ; null pour un membre de l'équipe ou une réponse illisible. */
export function parseEInvoiceConnection(value: unknown): EInvoiceConnectionView | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;
  const status = (EINVOICE_CONNECTION_STATUSES as readonly unknown[]).includes(v.status)
    ? (v.status as EInvoiceConnectionStatus)
    : null;
  const received = Number(v.received_this_month);
  const count = (value: unknown) => {
    const n = Number(value);
    return Number.isSafeInteger(n) && n > 0 ? n : 0;
  };
  const declaration = v.last_declaration_status;
  return {
    open: v.open === true,
    status,
    env: v.env === "sandbox" || v.env === "production" ? v.env : null,
    companyName: text(v.company_name),
    directoryIdentifier: text(v.directory_identifier),
    keepElsewhere: v.keep_elsewhere === true,
    lastSyncAt: text(v.last_sync_at),
    connectedAt: text(v.connected_at),
    receivedThisMonth: Number.isSafeInteger(received) && received > 0 ? received : 0,
    ereportingBy:
      v.ereporting_by === "menao" || v.ereporting_by === "autre" ? v.ereporting_by : null,
    ereportingSince: text(v.ereporting_since),
    lastDeclarationStatus:
      declaration === "envoyee" || declaration === "acceptee" || declaration === "refusee"
        ? declaration
        : null,
    lastDeclarationPeriodEnd: text(v.last_declaration_period_end),
    reportedTransactionsThisMonth: count(v.reported_transactions_this_month),
    reportedPaymentsThisMonth: count(v.reported_payments_this_month),
    reportsInCorrection: count(v.reports_in_correction),
  };
}

/** Partie « Ventes aux particuliers » du bloc (lot 121) : seulement pour une entreprise reliée. */
export type EReportingBlockState = "question" | "autre" | "pret" | "actif";

export function ereportingBlockState(
  view: EInvoiceConnectionView | null,
  today: string,
): EReportingBlockState | null {
  if (!view || view.status !== "reliee") return null;
  if (view.ereportingBy === null) return "question";
  if (view.ereportingBy === "autre") return "autre";
  const from = ereportingFrom({ since: view.ereportingSince });
  return ereportingStarted(today, from) ? "actif" : "pret";
}

/**
 * Ce que montre le bloc. Interrupteur fermé : « Bientôt », sauf pour une entreprise déjà reliée
 * (la relève est suspendue, mais l'état reste juste). Jamais relié ou délié : « À relier ».
 */
export function einvoiceBlockState(view: EInvoiceConnectionView): EInvoiceBlockState {
  if (!view.status || view.status === "deliee") return view.open ? "a_relier" : "bientot";
  if (!view.open && view.status !== "reliee") return "bientot";
  return view.status;
}

/** Ce qui attend un geste à l'intérieur du bloc, à dire dans le résumé de sa ligne (ADR 0616). */
export type EInvoiceAttention = "transfert" | "question" | "correction";

/**
 * E-mail de SUPER PDP à confirmer, question « Qui déclare vos ventes ? » sans réponse, ou
 * déclaration en correction ; null quand rien n'attend.
 */
export function einvoiceAttention(
  view: EInvoiceConnectionView,
  today: string,
): EInvoiceAttention | null {
  if (einvoiceBlockState(view) === "transfert") return "transfert";
  const reporting = ereportingBlockState(view, today);
  if (reporting === "question") return "question";
  return reporting === "actif" && view.reportsInCorrection > 0 ? "correction" : null;
}

/** Bandeau « Recevez vos factures fournisseurs dans MENAO » d'Argent (décision 8). */
export function einvoiceInviteBanner(view: EInvoiceConnectionView | null): boolean {
  if (!view || !view.open || view.keepElsewhere) return false;
  return view.status === null || view.status === "deliee" || view.status === "a_reconnecter";
}

/** Relève demandée à l'ouverture de Dépenses : seulement une entreprise reliée, interrupteur ouvert. */
export function einvoiceSyncOnOpen(view: EInvoiceConnectionView | null): boolean {
  return !!view && view.open && view.status === "reliee";
}

/**
 * Mention sous une facture (lots D et E) : l'envoi de la facture électronique pour un client pro,
 * sinon la déclaration de la vente à un particulier. null : rien à dire.
 */
export function invoiceElectronicMention(
  data: InvoiceEReporting | null | undefined,
  invoice: { id: string; issued_on: string },
  today: string,
):
  | { source: "emission"; state: EInvoiceEmissionState; note: string | null }
  | { source: "ereporting"; state: Exclude<InvoiceEReportingState, "pro"> }
  | null {
  if (!data) return null;
  const emission = data.emissions?.[invoice.id];
  if (emission && (EINVOICE_EMISSION_STATES as readonly string[]).includes(emission.state)) {
    return {
      source: "emission",
      state: emission.state as EInvoiceEmissionState,
      note: emission.note,
    };
  }
  const state = invoiceEReportingMention(data, invoice, today);
  return state && state !== "pro" ? { source: "ereporting", state } : null;
}
