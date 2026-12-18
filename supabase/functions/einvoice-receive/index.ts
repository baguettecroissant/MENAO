// Edge Function einvoice-receive (lot 119, F-312, ADR 0503) : réception d'une facture
// électronique d'un fournisseur. Appel serveur seulement (secret partagé) : la plateforme d'essai
// aujourd'hui (« test »), la plateforme agréée au lot B. Rien n'est exposé au navigateur.
//
//  - Fichier accepté : PDF Factur-X (XML embarqué) ou XML seul (CII ou UBL), 10 Mo au plus.
//    Un PDF sans XML n'est pas une facture électronique : refusé (code « format »).
//  - Le fichier d'origine est gardé tel quel dans einvoice-originals (privé, jamais effacé par
//    l'artisan) ; une copie PDF lisible part dans « À vérifier » (expense-documents) : le PDF
//    Factur-X lui-même, ou un PDF rendu depuis le XML seul.
//  - add_received_einvoice décide (interrupteur, doublon, destinataire, boîte pleine) ; si rien
//    n'est créé, les fichiers déposés sont retirés. Idempotent sur (plateforme, identifiant).
//  - Le patron est prévenu (notification « factures_electroniques_recues », jamais par e-mail).
//  - Journaux : codes courts seulement, ni fournisseur ni montant (CLAUDE.md règle 11).
import { sameSecret } from "../../../packages/core/src/voice-assistant.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { EINVOICE_MAX_BYTES, ingestEInvoice, notifyReceived } from "../_shared/einvoice-ingest.ts";
import { env } from "../_shared/env.ts";

const MAX_BYTES = EINVOICE_MAX_BYTES;
/** Corps JSON : le fichier en base64 (4/3) et quelques champs. */
const MAX_BODY_CHARS = Math.ceil((MAX_BYTES * 4) / 3) + 4096;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const PLATFORM_ID = /^[A-Za-z0-9._:-]{1,120}$/;
/** Import d'essai seulement : la plateforme agréée passe par la relève (einvoice-sync, lot B). */
const PLATFORMS = ["test"] as const;

function decodeBase64(value: string): Uint8Array | null {
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}
Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const secret = env("NOTIFY_SECRET");
  if (!secret || !sameSecret(req.headers.get("x-menao-secret") ?? "", secret)) {
    return json({ status: "forbidden" }, 403);
  }
  const raw = await req.text();
  if (raw.length > MAX_BODY_CHARS) return json({ status: "trop_lourde" }, 413);
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw);
  } catch {
    return json({ status: "invalid" }, 400);
  }
  const artisanId = typeof body.artisan_id === "string" ? body.artisan_id : "";
  const platform = PLATFORMS.find((value) => value === body.platform);
  const platformInvoiceId =
    typeof body.platform_invoice_id === "string" ? body.platform_invoice_id : "";
  const content = typeof body.content_base64 === "string" ? body.content_base64 : "";
  if (!UUID.test(artisanId) || !platform || !PLATFORM_ID.test(platformInvoiceId) || !content) {
    return json({ status: "invalid" }, 400);
  }
  const bytes = decodeBase64(content);
  if (!bytes || bytes.length === 0) return json({ status: "invalid" }, 400);
  if (bytes.length > MAX_BYTES) return json({ status: "trop_lourde" }, 413);

  const admin = adminClient();
  const outcome = await ingestEInvoice(admin, { artisanId, platform, platformInvoiceId, bytes });
  switch (outcome.status) {
    case "nouvelle":
      await notifyReceived(admin, artisanId, [outcome]);
      return json({ status: "nouvelle", format: outcome.format });
    case "refusee":
      return json({ status: "refusee", code: outcome.code }, 422);
    case "trop_lourde":
      return json({ status: "trop_lourde" }, 413);
    case "boite_pleine":
      return json({ status: "boite_pleine" }, 409);
    case "erreur":
      return json({ status: "erreur" }, 500);
    default:
      return json({ status: outcome.status });
  }
});
