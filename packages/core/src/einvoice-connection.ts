/**
 * Raccordement d'une entreprise à la plateforme agréée SUPER PDP (lot 120, lot B, F-313,
 * ADR 0504). L'artisan a son propre compte SUPER PDP et autorise MENAO à y accéder (OAuth 2.1,
 * code d'autorisation + PKCE) ; MENAO relève ses factures reçues toutes les 15 minutes et renvoie
 * les statuts « Prise en charge » et « Refusée ».
 *
 * Fichier AUTONOME (aucun import) : il est aussi lu par les Edge Functions (Deno).
 */

export const SUPERPDP_API = "https://api.superpdp.tech";
export const SUPERPDP_AUTHORIZE_URL = `${SUPERPDP_API}/oauth2/authorize`;
export const SUPERPDP_TOKEN_URL = `${SUPERPDP_API}/oauth2/token`;
export const SUPERPDP_REVOKE_URL = `${SUPERPDP_API}/oauth2/revoke`;

export type SuperPdpEnv = "sandbox" | "production";

/** Une relève toutes les 15 minutes ; la relève demandée (ouverture de Dépenses) au plus toutes les 2 minutes. */
export const EINVOICE_SYNC_MINUTES = 15;
export const EINVOICE_MANUAL_SYNC_MINUTES = 2;
/** Factures relevées au plus par entreprise et par relève (le reste à la suivante). */
export const EINVOICE_SYNC_MAX_INVOICES = 50;
/** Une demande d'autorisation vaut 30 minutes. */
export const EINVOICE_OAUTH_STATE_MINUTES = 30;
/** Un statut refusé par la plateforme est retenté au plus 5 fois, puis laissé à l'équipe. */
export const EINVOICE_STATUS_MAX_ATTEMPTS = 5;

/** États du raccordement, tels que les montre le bloc « Facture électronique ». */
export const EINVOICE_CONNECTION_STATUSES = [
  "en_cours",
  "transfert",
  "reliee",
  "ailleurs",
  "refusee",
  "a_reconnecter",
  "deliee",
] as const;
export type EInvoiceConnectionStatus = (typeof EINVOICE_CONNECTION_STATUSES)[number];

export type SuperPdpVerification = "verified" | "needs_review" | "failed" | "not_verified";
export type SuperPdpDirectoryEntry = {
  status: "pending" | "created" | "error";
  is_replyto?: boolean | null;
};

/**
 * État du raccordement d'après SUPER PDP :
 *  - identité ou entreprise refusée → « refusee » ;
 *  - vérification pas finie → « en_cours » ;
 *  - une adresse de réception active → « reliee » ;
 *  - une adresse en attente ou en erreur (transfert depuis une autre plateforme : e-mail de
 *    confirmation, puis 5 jours pour l'ancienne) → « transfert » ;
 *  - aucune adresse de réception → « ailleurs » (le SIREN reçoit chez une autre plateforme ou
 *    nulle part).
 * Les adresses « reply-to » (techniques, Peppol) ne comptent pas.
 */
export function einvoiceConnectionStatus(input: {
  company: SuperPdpVerification | null | undefined;
  user: SuperPdpVerification | null | undefined;
  entries: SuperPdpDirectoryEntry[];
}): EInvoiceConnectionStatus {
  if (input.company === "failed" || input.user === "failed") return "refusee";
  if (input.company !== "verified") return "en_cours";
  const entries = input.entries.filter((entry) => entry.is_replyto !== true);
  if (entries.some((entry) => entry.status === "created")) return "reliee";
  if (entries.length > 0) return "transfert";
  return "ailleurs";
}

/** Les états où MENAO relève les factures (accès valable). */
export function einvoiceConnectionActive(status: EInvoiceConnectionStatus): boolean {
  return (
    status === "en_cours" || status === "transfert" || status === "reliee" || status === "ailleurs"
  );
}

/** Relève due ? Programmée : 15 minutes après la précédente ; demandée : 2 minutes. */
export function einvoiceSyncDue(
  lastSyncAt: string | Date | null | undefined,
  now: Date,
  manual = false,
): boolean {
  if (!lastSyncAt) return true;
  const last = new Date(lastSyncAt).getTime();
  if (Number.isNaN(last)) return true;
  const minutes = manual ? EINVOICE_MANUAL_SYNC_MINUTES : EINVOICE_SYNC_MINUTES;
  // Une minute de marge pour la tâche programmée (elle tourne toutes les 15 minutes pile).
  const margin = manual ? 0 : 60_000;
  return now.getTime() - last >= minutes * 60_000 - margin;
}

/** SIREN (9 chiffres) d'un SIRET ; null sinon. */
export function sirenOfSiret(siret: string | null | undefined): string | null {
  const digits = (siret ?? "").replace(/\s/g, "");
  return /^[0-9]{14}$/.test(digits) || /^[0-9]{9}$/.test(digits) ? digits.slice(0, 9) : null;
}

/**
 * L'entreprise reliée chez SUPER PDP est-elle bien celle de la fiche MENAO ? En production, son
 * SIREN doit être celui du SIRET vérifié : sinon les factures adressées à l'artisan n'y arrivent
 * pas et celles qui arrivent seraient écartées (autre destinataire). Au bac à sable, les
 * entreprises sont fictives : toujours accepté.
 */
export function einvoiceCompanyMatches(
  env: SuperPdpEnv,
  companyNumber: string | null | undefined,
  siret: string | null | undefined,
): boolean {
  if (env === "sandbox") return true;
  const siren = sirenOfSiret(siret);
  return siren !== null && (companyNumber ?? "").trim() === siren;
}

/**
 * Adresse d'autorisation SUPER PDP. En production, l'e-mail et le SIREN sont pré-remplis et la
 * réception est imposée (ligne d'annuaire au SIREN, décision 3). Au bac à sable, l'entreprise est
 * fictive : rien n'est pré-rempli côté entreprise.
 */
export function superPdpAuthorizeUrl(input: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
  env: SuperPdpEnv;
  email?: string | null;
  siren?: string | null;
}): string {
  const params = new URLSearchParams({
    response_type: "code",
    client_id: input.clientId,
    redirect_uri: input.redirectUri,
    state: input.state,
    code_challenge: input.codeChallenge,
    code_challenge_method: "S256",
    superpdp_send_and_receive: "receive",
  });
  const email = input.email?.trim();
  if (email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) params.set("login_hint", email);
  if (input.env === "production" && input.siren && /^[0-9]{9}$/.test(input.siren)) {
    params.set("superpdp_company_number", input.siren);
    params.set("superpdp_company_number_scheme", "fr_siren");
  }
  return `${SUPERPDP_AUTHORIZE_URL}?${params}`;
}

/**
 * Adresse de réception à créer quand l'artisan choisit « Recevoir dans MENAO » : annuaire
 * français au SIREN seul (décision 4). Au bac à sable, SUPER PDP crée lui-même l'adresse Peppol
 * de l'entreprise fictive : rien à créer (null).
 */
export function einvoiceDirectoryEntry(
  env: SuperPdpEnv,
  companyNumber: string,
): { directory: "ppf"; identifier: string } | null {
  const number = companyNumber.trim();
  if (env !== "production" || !/^[0-9]{9}$/.test(number)) return null;
  return { directory: "ppf", identifier: number };
}

/** Motifs de refus de MENAO (lot 119). */
export const EINVOICE_REFUSAL_REASONS = [
  "prix",
  "deja_payee",
  "pas_pour_nous",
  "doublon",
  "autre",
] as const;
export type EInvoiceRefusalReason = (typeof EINVOICE_REFUSAL_REASONS)[number];

/**
 * Code motif transmis avec le statut « Refusée » (fr:210).
 * TODO(legal) : codes à confirmer contre la liste de la norme XP Z12-012 (45 motifs) et avec
 * l'expert-comptable ; « déjà payée » relève peut-être du litige (fr:207) plutôt que du refus.
 * Si la plateforme refuse un code, le statut est renvoyé avec « AUTRE » et la note.
 */
export const EINVOICE_REFUSAL_CODES: Record<EInvoiceRefusalReason, string> = {
  prix: "PU_ERR",
  deja_payee: "AUTRE",
  pas_pour_nous: "DEST_ERR",
  doublon: "DOUBLON",
  autre: "AUTRE",
};

const REFUSAL_TEXT: Record<EInvoiceRefusalReason, string> = {
  prix: "Prix incorrect",
  deja_payee: "Facture déjà payée",
  pas_pour_nous: "Facture non destinée à notre entreprise",
  doublon: "Facture en double",
  autre: "Autre raison",
};

export type EInvoiceStatusEvent = {
  invoice_id: number;
  status_code: "fr:204" | "fr:210";
  details?: { reason: string; notes?: { contents: { content: string }[] }[] }[];
};

/**
 * Statut à renvoyer au fournisseur : « Prise en charge » (fr:204) dès l'arrivée, « Refusée »
 * (fr:210) avec le motif et la note de l'artisan. null si l'identifiant n'est pas un numéro
 * SUPER PDP.
 */
export function einvoiceStatusEvent(input: {
  platformInvoiceId: string;
  status: "recue" | "refusee";
  reason?: string | null;
  note?: string | null;
  fallback?: boolean;
}): EInvoiceStatusEvent | null {
  if (!/^[0-9]{1,15}$/.test(input.platformInvoiceId)) return null;
  const invoiceId = Number(input.platformInvoiceId);
  if (input.status === "recue") return { invoice_id: invoiceId, status_code: "fr:204" };
  const reason = (EINVOICE_REFUSAL_REASONS as readonly string[]).includes(input.reason ?? "")
    ? (input.reason as EInvoiceRefusalReason)
    : "autre";
  const note = (input.note ?? "").replace(/\s+/g, " ").trim().slice(0, 300);
  const text = note ? `${REFUSAL_TEXT[reason]} : ${note}` : REFUSAL_TEXT[reason];
  return {
    invoice_id: invoiceId,
    status_code: "fr:210",
    details: [
      {
        reason: input.fallback ? "AUTRE" : EINVOICE_REFUSAL_CODES[reason],
        notes: [{ contents: [{ content: text }] }],
      },
    ],
  };
}

/** Identifiant de facture SUPER PDP (entier positif) à partir de la liste ; null sinon. */
export function superPdpInvoiceId(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : null;
}

/**
 * Code court d'une erreur de la plateforme, pour les journaux et l'admin (jamais de donnée
 * personnelle) : « jeton » (accès retiré ou expiré), « limite », « plateforme », « reseau ».
 */
export function superPdpErrorCode(status: number | null): string {
  if (status === null) return "reseau";
  if (status === 401) return "jeton";
  if (status === 400) return "requete";
  if (status === 403) return "acces";
  if (status === 429) return "limite";
  if (status >= 500) return "plateforme";
  return `http_${status}`;
}
