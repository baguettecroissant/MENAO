"use server";

import {
  chatAddedToPlanWorks,
  chatChanges,
  chatDpgfAdditions,
  chatDpgfLines,
  type DpgfUnit,
  PLAN_ADDED_UNITS,
  PLAN_WORK_UNITS,
} from "@menao/core";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { fr } from "@/i18n/fr";
import { requireTeamPermission } from "./space";
import { getPlanChat, type PlanChatMessage, type PlanChatResult } from "./plan-chat";
import { rebuildPlanDpgf } from "./plan-dpgf";
import { getTenderRooms } from "./tenders";

const t = fr.pro.tenders;
const units = fr.pro.quote.unitsShort;

export type PlanChatReply =
  | {
      status: "ok";
      kind: "answer" | "question";
      messageId: string;
      answer: string;
      result: PlanChatResult;
      used: number;
      limit: number;
    }
  | { status: "quota"; used?: number; limit?: number }
  | { status: "busy" | "timeout" | "unavailable" | "forbidden" | "invalid" | "error" };

/**
 * Conversation enregistrée, relue pendant l'attente (F-263, point 122) : la réponse est en base
 * avant que l'appel ne revienne, ou même s'il est coupé en route.
 */
export async function reloadPlanChat(
  tenderId: string,
): Promise<{ messages: PlanChatMessage[]; quota: { used: number; limit: number } } | null> {
  if (!z.uuid().safeParse(tenderId).success) return null;
  const { supabase } = await requireTeamPermission("money");
  return getPlanChat(supabase, tenderId);
}

type Client = Awaited<ReturnType<typeof requireTeamPermission>>["supabase"];
const page = (tenderId: string) => `/pro/demandes/appels-offres/${tenderId}`;

/** Message d'une erreur de la base : ses refus sont écrits pour l'artisan. */
function refused(error: { code: string; message: string }, already: string, other: string) {
  if (error.code === "23505") return already;
  if (error.code === "42501") return t.errors.forbidden ?? other;
  return error.code === "22023" ? error.message : other;
}

/** Réponse de MENAO, relue en base : jamais ce que renvoie le navigateur. */
async function savedAnswer(supabase: Client, tenderId: string, messageId: string) {
  const [{ data: message }, { data: tender }, { data: rows, error }] = await Promise.all([
    supabase
      .from("tender_chat_messages")
      .select("result")
      .eq("id", messageId)
      .eq("tender_id", tenderId)
      .eq("role", "menao")
      .maybeSingle(),
    supabase.from("tenders").select("source_kind").eq("id", tenderId).maybeSingle(),
    supabase
      .from("tender_lines")
      .select(
        "id, kind, position, code, designation, unit, unit_label, lot, quantity_milli, unit_price_ht_cents",
      )
      .eq("tender_id", tenderId)
      .order("position"),
  ]);
  if (!message?.result || !tender || error) return null;
  return {
    result: message.result as unknown as PlanChatResult,
    plan: tender.source_kind === "plan",
    lines: (rows ?? []).filter((l) => l.kind === "poste"),
  };
}

/** Prix d'un ouvrage ajouté, pour qu'il le garde quand le DPGF est recalculé. */
const addedPrices = (
  added: readonly {
    lot: string;
    designation: string;
    unit: DpgfUnit;
    price: { cents: number; source: string; reference: string | null } | null;
  }[],
) =>
  added.flatMap(({ lot, designation, unit, price }) => {
    const kind = PLAN_ADDED_UNITS[unit];
    return kind ? [{ trade: lot, designation, unit: PLAN_WORK_UNITS[kind], price }] : [];
  });

const applied = z.object({
  tenderId: z.uuid(),
  messageId: z.uuid(),
  actions: z.array(z.number().int().min(0).max(199)).min(1).max(200),
});

/**
 * « Appliquer » dans « Demander à MENAO » (F-388, ADR 0557). Les changements préparés sont rapportés
 * au dossier d'aujourd'hui : ce que l'artisan a modifié à côté reste. Dans un DPGF calculé des plans,
 * une pièce ou un ouvrage change le relevé, et le DPGF est recalculé avec ses prix et ses quantités.
 * Rend ce qui n'existe plus dans le dossier.
 */
export async function applyPlanChat(input: {
  tenderId: string;
  messageId: string;
  actions: number[];
}): Promise<{ error: string } | { gone: string[] }> {
  const c = t.plan.chat.changes;
  const parsed = applied.safeParse(input);
  if (!parsed.success) return { error: c.error };
  const { tenderId, messageId } = parsed.data;
  const picked = [...new Set(parsed.data.actions)].sort((a, b) => a - b);
  const { supabase, artisanId } = await requireTeamPermission("money");
  const [saved, rooms] = await Promise.all([
    savedAnswer(supabase, tenderId, messageId),
    getTenderRooms(supabase, tenderId),
  ]);
  const actions = picked.flatMap((at) => saved?.result.actions?.[at] ?? []);
  if (!saved || actions.length !== picked.length) return { error: c.error };
  const { plan, lines } = saved;
  const changes = chatChanges(actions, {
    lines: lines.map((l) => ({
      id: l.id,
      rank: l.position,
      code: l.code,
      designation: l.designation,
      unit: l.unit,
      unitLabel: l.unit_label,
      lot: l.lot,
      quantityMilli: l.quantity_milli,
      unitPriceCents: l.unit_price_ht_cents,
    })),
    rooms: rooms.map((r) => ({
      id: r.id,
      name: r.name,
      level: r.level,
      areaCm2: r.area_cm2,
      perimeterMm: r.perimeter_mm,
      heightMm: r.height_mm,
      floor: r.floor,
      walls: r.walls,
      ceiling: r.ceiling,
      tileHeightMm: r.tile_height_mm,
    })),
  });
  if (changes.gone.length === actions.length) return { error: c.gone(changes.gone) };

  const works = plan ? chatAddedToPlanWorks(changes.added, t.plan.chat.toDpgf.detail) : [];
  const { error } = await supabase.rpc("artisan_apply_plan_chat", {
    p_message_id: messageId,
    p_actions: picked,
    p_changes: {
      lines: changes.lines,
      finishes: changes.finishes,
      measures: changes.measures,
      ...(plan
        ? { works }
        : {
            added: changes.added.map((w) => ({ ...w, unitLabel: units[w.unit] })),
          }),
    },
  });
  if (error) return { error: refused(error, c.already, c.error) };
  // Le DPGF déjà calculé suit le relevé ; sinon, il se fera avec les nouvelles valeurs.
  const moved = changes.finishes.length + changes.measures.length + works.length > 0;
  if (plan && moved && lines.length > 0) {
    const built = await rebuildPlanDpgf(
      supabase,
      artisanId,
      tenderId,
      addedPrices(
        changes.added.map((w) => ({
          ...w,
          price:
            w.unitPriceHtCents === null
              ? null
              : {
                  cents: w.unitPriceHtCents,
                  source: w.priceSource ?? "manuel",
                  reference: w.priceReference,
                },
        })),
      ),
    );
    if ("error" in built) return { error: c.notRebuilt };
  }
  revalidatePath(page(tenderId), "layout");
  return { gone: changes.gone };
}

const chatToDpgf = z.object({
  tenderId: z.uuid(),
  messageId: z.uuid(),
  lines: z.array(z.number().int().min(0).max(199)).min(1).max(200),
  // Vide : un DPGF sans lots.
  lot: z.string().max(300),
});

/**
 * « Ajouter au DPGF » depuis une réponse de « Demander à MENAO » (F-269, F-388) : les lignes choisies
 * du chiffrage, avec leurs prix, ou du métré. Dans un DPGF reçu, elles entrent à la fin du lot ; dans
 * un DPGF calculé des plans, elles deviennent des ouvrages du relevé et il est recalculé. Rend
 * l'endroit où les voir.
 */
export async function addChatToDpgf(input: {
  tenderId: string;
  messageId: string;
  lines: number[];
  lot: string;
}): Promise<{ error: string } | { href: string }> {
  const c = t.plan.chat.toDpgf;
  const parsed = chatToDpgf.safeParse(input);
  if (!parsed.success) return { error: c.error };
  const { tenderId, messageId, lot } = parsed.data;
  const { supabase, artisanId } = await requireTeamPermission("money");
  const saved = await savedAnswer(supabase, tenderId, messageId);
  if (!saved) return { error: c.error };
  const { plan } = saved;
  const added = chatDpgfAdditions(chatDpgfLines(saved.result, plan), parsed.data.lines, lot);
  if (added.length === 0) return { error: c.none };
  const { error } = plan
    ? await supabase.rpc("artisan_add_plan_chat_works", {
        p_tender_id: tenderId,
        p_message_id: messageId,
        p_works: chatAddedToPlanWorks(added, c.detail),
      })
    : await supabase.rpc("artisan_add_tender_lines", {
        p_tender_id: tenderId,
        p_lines: added.map((w) => ({
          lot: w.lot,
          designation: w.designation,
          unit: w.unit,
          unitLabel: units[w.unit],
          quantityMilli: w.quantityMilli,
          detail: w.detail,
          unitPriceHtCents: w.price?.cents ?? null,
          priceSource: w.price?.source ?? null,
          priceReference: w.price?.reference ?? null,
        })),
      });
  if (error) return { error: refused(error, c.already, c.error) };
  const calculated = plan && saved.lines.length > 0;
  if (calculated) {
    const built = await rebuildPlanDpgf(supabase, artisanId, tenderId, addedPrices(added));
    if ("error" in built) return { error: t.plan.chat.changes.notRebuilt };
  }
  revalidatePath(page(tenderId), "layout");
  return {
    href: plan && !calculated ? `${page(tenderId)}?etape=ouvrages` : page(tenderId),
  };
}
