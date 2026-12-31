import "server-only";
import { fr } from "@/i18n/fr";

/** Export impossible (F-491) : une page lisible avec le retour à la liste, pas un fichier tronqué. */
export function exportFailed(back: "/pro/factures" | "/pro/depenses"): Response {
  const t = fr.pro.lists;
  return new Response(
    `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>MENAO</title><body style="font:1rem/1.5 system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 1.25rem"><p>${t.exportFailed}</p><p><a href="${back}">${t.exportBack}</a></p></body></html>`,
    {
      status: 503,
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-store" },
    },
  );
}
