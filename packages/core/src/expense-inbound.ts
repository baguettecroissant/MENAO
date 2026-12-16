/**
 * Factures reçues par e-mail (F-304, ADR 0497, lot 115 C « Zéro saisie ») : chaque entreprise a une
 * adresse sur le domaine de réception (`<slug du nom>.<suffixe aléatoire>@factures.menao.fr`). Ce
 * qui y arrive va dans « À vérifier » (source « email »), lu par l'IA, jamais compté avant la
 * validation du patron. L'expéditeur n'est pas authentifié : l'adresse est le secret, d'où le
 * suffixe non devinable.
 * Ici : forme de l'adresse, analyse du destinataire, tri des pièces jointes, signature du webhook.
 * L'adresse elle-même est créée en base (`artisan_expense_inbound_address`), avec les mêmes règles.
 * Fichier autonome (aucun import) : il est aussi importé par les Edge Functions.
 */

/** Domaine de réception, sauf variable d'environnement (`EXPENSE_INBOUND_DOMAIN` et équivalents). */
export const EXPENSE_INBOUND_DEFAULT_DOMAIN = "factures.menao.fr";

/** Suffixe : sans i, l, o, 0 ni 1, qui se confondent à la lecture et à la dictée. */
export const EXPENSE_INBOUND_SUFFIX_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export const EXPENSE_INBOUND_SUFFIX_LENGTH = 8;
export const EXPENSE_INBOUND_SLUG_MAX_LENGTH = 24;
const SLUG_FALLBACK = "factures";

const LOCAL_PART = new RegExp(
  `^[a-z0-9]+(?:-[a-z0-9]+)*\\.[${EXPENSE_INBOUND_SUFFIX_ALPHABET}]{${EXPENSE_INBOUND_SUFFIX_LENGTH}}$`,
);

/**
 * Partie lisible de l'adresse, tirée du nom de l'entreprise : sans accents, en minuscules, lettres
 * et chiffres séparés par des tirets, 24 caractères au plus. « factures » si rien n'est lisible.
 */
export function expenseInboundSlug(name: string | null | undefined): string {
  const slug = (name ?? "")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, EXPENSE_INBOUND_SLUG_MAX_LENGTH)
    .replace(/-+$/, "");
  return slug || SLUG_FALLBACK;
}

/** Partie locale de l'adresse : `<slug>.<suffixe>`. */
export function expenseInboundLocalPart(name: string | null | undefined, suffix: string): string {
  return `${expenseInboundSlug(name)}.${suffix}`;
}

/** La partie locale a la forme d'une adresse de réception (en minuscules). */
export function isExpenseInboundLocalPart(value: string): boolean {
  return value.length <= 64 && LOCAL_PART.test(value);
}

const cleanDomain = (domain: string | null | undefined): string =>
  (domain ?? "").trim().toLowerCase() || EXPENSE_INBOUND_DEFAULT_DOMAIN;

/** Adresse complète, à afficher et à copier. */
export function expenseInboundAddress(localPart: string, domain?: string | null): string {
  return `${localPart}@${cleanDomain(domain)}`;
}

/**
 * Partie locale d'un destinataire reçu (« Nom <adresse> » accepté), en minuscules, ou null s'il
 * n'est pas une adresse de réception du domaine. Insensible à la casse.
 */
export function parseExpenseInboundRecipient(
  recipient: unknown,
  domain?: string | null,
): string | null {
  if (typeof recipient !== "string" || recipient.length > 320) return null;
  const bracketed = /<([^<>]*)>\s*$/.exec(recipient);
  const address = (bracketed ? (bracketed[1] ?? "") : recipient).trim().toLowerCase();
  const at = address.indexOf("@");
  if (at <= 0 || at !== address.lastIndexOf("@")) return null;
  if (address.slice(at + 1) !== cleanDomain(domain)) return null;
  const localPart = address.slice(0, at);
  return isExpenseInboundLocalPart(localPart) ? localPart : null;
}

/** Un même message ne sert pas plus de trois entreprises. */
const MAX_RECIPIENTS = 3;

/** Adresses de réception visées par un message (champs `to` et `received_for`), sans doublon. */
export function expenseInboundRecipients(
  data: { to?: unknown; received_for?: unknown },
  domain?: string | null,
): string[] {
  const found = new Set<string>();
  for (const list of [data.received_for, data.to]) {
    if (!Array.isArray(list)) continue;
    for (const recipient of list.slice(0, 50)) {
      const localPart = parseExpenseInboundRecipient(recipient, domain);
      if (localPart) found.add(localPart);
    }
  }
  return [...found].slice(0, MAX_RECIPIENTS);
}

/** Pièces lues par message, au plus (comme le dépôt groupé). */
export const EXPENSE_INBOUND_MAX_PIECES = 20;
/** Taille d'une pièce, au plus (MAX_UPLOAD_BYTES de files.ts, vérifié par un test). */
export const EXPENSE_INBOUND_MAX_BYTES = 10 * 1024 * 1024;
/**
 * Image de signature (logo, pictogramme d'un réseau) : image affichée dans le corps du message
 * (`content_disposition` « inline » et `content_id`) de moins de 50 Ko. Ignorée sans rien dire.
 * Une photo insérée dans le message par un téléphone est bien plus lourde et reste lue ; un PDF
 * est toujours lu.
 */
export const EXPENSE_INBOUND_SIGNATURE_MAX_BYTES = 50 * 1024;

export type ExpenseInboundAttachment = { id: string; downloadUrl: string };

export type ExpenseInboundSorting = {
  /** Pièces à télécharger, dans l'ordre du message. */
  kept: ExpenseInboundAttachment[];
  /** Refusées : au-delà de 20 pièces. */
  tooMany: number;
  /** Refusées : plus de 10 Mo (taille annoncée). */
  tooHeavy: number;
};

/**
 * Tri des pièces jointes annoncées par Resend, avant tout téléchargement : signatures ignorées,
 * 20 pièces au plus, 10 Mo chacune. Le type réel (PDF, JPEG, PNG) et la taille réelle sont
 * vérifiés après le téléchargement, sur le contenu.
 */
export function sortExpenseInboundAttachments(list: unknown): ExpenseInboundSorting {
  const sorting: ExpenseInboundSorting = { kept: [], tooMany: 0, tooHeavy: 0 };
  if (!Array.isArray(list)) return sorting;
  for (const entry of list) {
    if (typeof entry !== "object" || entry === null) continue;
    const item = entry as Record<string, unknown>;
    const id = typeof item.id === "string" ? item.id : "";
    const downloadUrl = typeof item.download_url === "string" ? item.download_url : "";
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(id) || !downloadUrl.startsWith("https://")) continue;
    const size = typeof item.size === "number" && item.size >= 0 ? item.size : null;
    const type = typeof item.content_type === "string" ? item.content_type.toLowerCase() : "";
    const inline =
      typeof item.content_disposition === "string" &&
      item.content_disposition.toLowerCase() === "inline" &&
      typeof item.content_id === "string" &&
      item.content_id !== "";
    if (
      inline &&
      type.startsWith("image/") &&
      size !== null &&
      size < EXPENSE_INBOUND_SIGNATURE_MAX_BYTES
    ) {
      continue;
    }
    if (sorting.kept.length + sorting.tooHeavy >= EXPENSE_INBOUND_MAX_PIECES) {
      sorting.tooMany += 1;
    } else if (size !== null && size > EXPENSE_INBOUND_MAX_BYTES) {
      sorting.tooHeavy += 1;
    } else {
      sorting.kept.push({ id, downloadUrl });
    }
  }
  return sorting;
}

/** Écart maximal accepté entre l'horodatage du webhook et l'heure du serveur (secondes). */
const SVIX_TOLERANCE_SECONDS = 300;

function fromBase64(value: string): Uint8Array<ArrayBuffer> | null {
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value) || value.length % 4 !== 0) return null;
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

/** Comparaison en temps constant de deux suites d'octets de même longueur. */
function sameBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

/**
 * Signature d'un webhook Resend (schéma Svix, vérifié à la main, sans SDK) : en-têtes `svix-id`,
 * `svix-timestamp` et `svix-signature` (« v1,<base64> », plusieurs possibles séparées par des
 * espaces). Contenu signé : `<svix-id>.<svix-timestamp>.<corps brut>`, en HMAC-SHA256 avec la clé
 * décodée du secret (`whsec_<base64>`). Horodatage à cinq minutes près, comparaison en temps
 * constant.
 */
export async function verifySvixSignature(
  rawBody: string,
  headers: { id: string | null; timestamp: string | null; signature: string | null },
  secret: string,
  nowSeconds: number,
): Promise<boolean> {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature || !secret) return false;
  if (!/^[A-Za-z0-9_.:-]{1,200}$/.test(id) || !/^\d{1,12}$/.test(timestamp)) return false;
  if (Math.abs(nowSeconds - Number(timestamp)) > SVIX_TOLERANCE_SECONDS) return false;
  const keyBytes = fromBase64(secret.startsWith("whsec_") ? secret.slice(6) : secret);
  if (!keyBytes || keyBytes.length === 0) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const expected = new Uint8Array(
    await crypto.subtle.sign(
      "HMAC",
      key,
      new TextEncoder().encode(`${id}.${timestamp}.${rawBody}`),
    ),
  );
  let valid = false;
  for (const candidate of signature.split(" ").slice(0, 10)) {
    const comma = candidate.indexOf(",");
    if (comma <= 0 || candidate.slice(0, comma) !== "v1") continue;
    const received = fromBase64(candidate.slice(comma + 1));
    if (received && sameBytes(received, expected)) valid = true;
  }
  return valid;
}
