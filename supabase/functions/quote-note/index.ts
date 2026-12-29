// Edge Function quote-note (F-470, ADR 0633) : la note technique d'un devis, pour l'artisan et son
// équipe, jamais pour le client.
// - « lire » : rend la note tout de suite. Devis nouveau ou changé : elle se prépare en arrière-plan,
//   l'écran redemande jusqu'à « prete ». L'assistante l'appelle dès qu'elle a écrit un devis.
// - « corriger » : le patron ou le chef change un poste, ou écrit son mot en haut de la note.
// Les montants ne partent qu'au patron (ADR 0466). Journaux : métriques seulement (règle 11).
import { createClient } from "@supabase/supabase-js";
import {
  correctNotePost,
  type NoteCorrection,
  withFreeNote,
} from "../../../packages/core/src/quote-note.ts";
import { parseTeamContext, teamCan } from "../../../packages/core/src/team.ts";
import { adminClient, json } from "../_shared/artisan.ts";
import { withCors } from "../_shared/cors.ts";
import { env } from "../_shared/env.ts";
import { fingerprintOf, moneyOf, prepareNote, readNote, readQuote, saveCorrected } from "./note.ts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Lectures par personne et par heure (l'écran redemande pendant la préparation). */
const MAX_READS = 600;
/** Préparations par entreprise et par heure : c'est là que se dépense l'argent. */
const MAX_PREPARED = 40;
/** Après un échec, l'écran propose de réessayer : pas de relance toute seule avant ce délai. */
const RETRY_MS = 60_000;

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void } | undefined;

Deno.serve(
  withCors(async (req) => {
    if (req.method !== "POST") return new Response(null, { status: 405 });
    const admin = adminClient();
    const token = req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "");
    const { data: userData } = token ? await admin.auth.getUser(token) : { data: null };
    const user = userData?.user;
    if (!user || user.is_anonymous) return json({ status: "forbidden" }, 401);
    const body = (await req.json().catch(() => null)) as {
      chantierId?: unknown;
      action?: unknown;
      reessayer?: unknown;
      poste?: unknown;
      change?: unknown;
      mot?: unknown;
    } | null;
    const chantierId =
      typeof body?.chantierId === "string" && UUID.test(body.chantierId) ? body.chantierId : null;
    if (!chantierId) return json({ status: "invalid" }, 400);

    const asUser = createClient(env("SUPABASE_URL"), env("SUPABASE_ANON_KEY"), {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false },
    });
    const place = parseTeamContext((await asUser.rpc("my_team_context")).data);
    if (!place?.artisanId) return json({ status: "forbidden" }, 403);
    // Le chantier se lit avec les droits de la personne : un ouvrier n'a que les siens.
    const { data: site } = await asUser
      .from("chantiers")
      .select("id")
      .eq("id", chantierId)
      .eq("artisan_id", place.artisanId)
      .maybeSingle();
    if (!site) return json({ status: "not_found" }, 404);

    const limited = async (key: string, max: number) =>
      (
        await admin.rpc("consume_rate_limit", {
          p_key: key,
          p_max: max,
          p_window_seconds: 3600,
        })
      ).data !== true;
    if (await limited(`quote-note:user:${user.id}`, MAX_READS)) {
      return json({ status: "busy" }, 429);
    }

    const money = teamCan(place.position, "money");
    const editable = teamCan(place.position, "chantierDecisions");
    try {
      const quote = await readQuote(admin, place.artisanId, chantierId, !money);
      if (!quote) return json({ status: "sans_devis" });
      const stored = await readNote(admin, quote.id);
      const reply = (status: string, now = stored) =>
        json({
          status,
          note: now?.note ?? null,
          money: money && now?.money ? moneyOf(quote, now.money.prices) : null,
          title: quote.title,
          city: quote.city,
          draft: quote.status === "brouillon",
          editable,
        });

      if (body?.action === "corriger") {
        if (!editable) return json({ status: "forbidden" }, 403);
        if (!stored?.note) return json({ status: "not_found" }, 404);
        // Pendant une préparation, la correction serait écrasée.
        if (stored.status === "preparation") return json({ status: "preparation" }, 409);
        const next =
          typeof body.poste === "string"
            ? correctNotePost(stored.note, body.poste, (body.change ?? {}) as NoteCorrection)
            : typeof body.mot === "string"
              ? withFreeNote(stored.note, body.mot)
              : null;
        if (!next) return json({ status: "invalid" }, 400);
        const saved = await saveCorrected(admin, quote, stored, next);
        return reply("prete", { ...stored, note: next, money: saved });
      }

      const fresh = stored?.status === "prete" && stored.fingerprint === fingerprintOf(quote);
      if (fresh) return reply("prete");
      const failedJustNow =
        stored?.status === "echec" &&
        body?.reessayer !== true &&
        Date.now() - Date.parse(stored.startedAt) < RETRY_MS;
      if (failedJustNow) return reply("echec");
      const { data: claimed, error } = await admin.rpc("quote_note_claim", {
        p_quote_id: quote.id,
      });
      if (error) throw new Error(`préparation refusée (${error.code})`);
      if (claimed === true) {
        if (await limited(`quote-note:artisan:${place.artisanId}`, MAX_PREPARED)) {
          await admin
            .from("quote_technical_notes")
            .update({ status: stored?.note ? "prete" : "echec" })
            .eq("quote_id", quote.id);
          return reply(stored?.note ? "prete" : "echec");
        }
        const job = prepareNote(admin, quote, stored);
        if (typeof EdgeRuntime !== "undefined") EdgeRuntime.waitUntil(job);
        else await job;
      }
      return reply("preparation");
    } catch (error) {
      console.error("quote-note :", error instanceof Error ? error.message : "?");
      return json({ status: "error" }, 500);
    }
  }),
);
