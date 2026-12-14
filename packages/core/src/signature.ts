/**
 * Signature électronique (F-13), derrière une interface : DocuSeal en V1 (décision D8, signature
 * simple, hébergement UE). Logique pure, sans réseau : aussi chargée par Deno (Edge Functions).
 * TODO(legal) : valeur probante de la signature simple avec code à usage unique (ADR 0022).
 */

/** Rôle du signataire chez le prestataire, repris dans les balises du PDF. */
export const SIGNER_ROLE = "Client";

/** Cases cochées par le client avant de signer (F-13). */
export const SIGNATURE_CONSENTS = [
  "document",
  "cgu_prestataire",
  "cgu_menao",
  "echeancier",
] as const;
export type SignatureConsent = (typeof SIGNATURE_CONSENTS)[number];

/**
 * Cases du client de l'artisan qui signe par un lien, sans compte (ADR 0480) : il n'accepte pas
 * les conditions de MENAO, dont il n'utilise pas le service. Mêmes cases que client_start_signature.
 * TODO(legal) : information du client sur le traitement de ses données par MENAO, sous-traitant de
 * l'artisan.
 */
export const LINK_SIGNATURE_CONSENTS = ["document", "cgu_prestataire", "echeancier"] as const;

/**
 * Cases de la signature sur place, sur le téléphone de l'artisan (lot 111 D, ADR 0484), comme
 * artisan_start_onsite_signature : rétractation pour un particulier (contrat hors établissement),
 * conditions de MENAO pour un client venu par MENAO.
 */
export function onsiteSignatureConsents(options: {
  menao: boolean;
  retractation: boolean;
}): string[] {
  return [
    "document",
    ...(options.retractation ? ["retractation"] : []),
    "echeancier",
    "cgu_prestataire",
    ...(options.menao ? ["cgu_menao"] : []),
  ];
}

export type SigningRequestInput = {
  /** PDF du devis envoyé, encodé en base64. */
  pdfBase64: string;
  filename: string;
  signer: { name: string; email: string; phone: string | null };
  /** Identifiant MENAO repris dans les événements du prestataire (devis). */
  externalId: string;
  completedRedirectUrl: string;
  /** Fin de validité du devis : plus de signature possible ensuite. */
  expireAt: string;
  /** Code de confirmation imposé : par e-mail pour la signature sur place (ADR 0484). */
  verification?: "email";
};

export type SigningRequest = { submissionId: string; submitterId: string; signingUrl: string };

export type CompletedSignature = {
  completedAt: string | null;
  /** Liens temporaires : à télécharger aussitôt. */
  documentUrl: string | null;
  auditLogUrl: string | null;
};

export interface SignatureProvider {
  createSigningRequest(input: SigningRequestInput): Promise<SigningRequest>;
  getCompletedSignature(submissionId: string): Promise<CompletedSignature>;
}

/** Écart maximal accepté entre l'horodatage d'un webhook et l'heure du serveur (secondes). */
export const WEBHOOK_TOLERANCE_SECONDS = 300;

const toHex = (buffer: ArrayBuffer) =>
  [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");

/** Comparaison en temps constant de deux chaînes de même longueur. */
function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Webhook DocuSeal : en-tête `X-Docuseal-Signature: <horodatage>.<HMAC-SHA256 hexadécimal>`,
 * calculé sur `<horodatage>.<corps brut>` avec le secret du webhook (whsec_…).
 */
export async function verifyDocusealSignature(
  rawBody: string,
  header: string | null,
  secret: string,
  nowSeconds: number,
): Promise<boolean> {
  if (!header || !secret) return false;
  const separator = header.indexOf(".");
  if (separator <= 0) return false;
  const timestamp = header.slice(0, separator);
  const signature = header.slice(separator + 1).toLowerCase();
  if (!/^\d{1,12}$/.test(timestamp) || !/^[0-9a-f]{64}$/.test(signature)) return false;
  if (Math.abs(nowSeconds - Number(timestamp)) > WEBHOOK_TOLERANCE_SECONDS) return false;
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const expected = toHex(
    await crypto.subtle.sign("HMAC", key, encoder.encode(`${timestamp}.${rawBody}`)),
  );
  return safeEqual(expected, signature);
}

/** Jour civil à Paris d'un instant (sans import : fichier chargé aussi par Deno). */
function parisDayOf(at: string): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Paris",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(at));
}

/** Délai sans paiement après une signature hors établissement (C. conso. L221-10), en jours. */
export const ONSITE_PAYMENT_WAIT_DAYS = 7;

/**
 * Fin du délai sans paiement après une signature sur place (lot 111 D, ADR 0484) : date (AAAA-MM-JJ,
 * dernier jour du délai, jour de signature à Paris) tant qu'il court, sinon null. Seulement un avertissement à l'artisan,
 * aucun blocage (choix de l'utilisateur du 14/12/2026).
 * TODO(legal) : point de départ du délai et décompte à faire valider par l'avocate.
 */
export function onsitePaymentWaitUntil(signedAt: string, today: string): string | null {
  if (!signedAt) return null;
  const [y, m, d] = (signedAt.length > 10 ? parisDayOf(signedAt) : signedAt).split("-").map(Number);
  if (!y || !m || !d) return null;
  const end = new Date(Date.UTC(y, m - 1, d + ONSITE_PAYMENT_WAIT_DAYS));
  const until = end.toISOString().slice(0, 10);
  return today <= until ? until : null;
}
