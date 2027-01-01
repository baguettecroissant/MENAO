import "server-only";
import { prospectTradeCodes } from "@menao/core";
import { tradeCodeOf } from "@/components/commercial/street/facades";
import { signupLink } from "@/lib/commercial/space";
import { env } from "@/env";
import type { CommercialLoader, CommercialSpace } from "./types";

/** Quelqu'un à qui préparer la présentation (F-514). */
export type BookletPerson = {
  prospectId: string | null;
  artisanId: string | null;
  name: string;
  /** Code du métier : il choisit la photo. */
  trade: string | null;
  city: string | null;
  phone: string | null;
};

/** « La présentation » : les artisans du conseiller et ce qu'il a déjà envoyé. */
async function loadBooklet(space: CommercialSpace) {
  if (!space.active) {
    return {
      commercial: space.commercial !== null,
      active: false,
      people: [] as BookletPerson[],
      sent: [],
      signup: null,
    };
  }
  const [{ data: prospects }, { data: artisans }, { data: sent }] = await Promise.all([
    space.supabase.rpc("commercial_prospects", { p_filter: "miens", p_limit: 50 }),
    space.supabase.rpc("commercial_my_artisans"),
    space.supabase
      .from("commercial_booklets")
      .select("id, company, channel, created_at, opens, last_opened_at, prospect_id, artisan_id")
      .order("created_at", { ascending: false })
      .limit(12),
  ]);
  const { data: phones } = await space.supabase.rpc("commercial_phones", {
    p_prospects: (prospects ?? []).map((p) => p.id),
  });
  const phoneOf = new Map((phones ?? []).map((p) => [p.id, p.phone]));
  const people: BookletPerson[] = [
    ...(prospects ?? [])
      .filter((p) => p.mine && p.status !== "pas_interesse" && !p.stage)
      .map((p) => ({
        prospectId: p.id,
        artisanId: null,
        name: p.nom,
        trade: prospectTradeCodes(p.ape_code)[0] ?? null,
        city: p.commune as string | null,
        phone: phoneOf.get(p.id) ?? null,
      })),
    ...(artisans ?? []).map((a) => ({
      prospectId: null,
      artisanId: a.id,
      name: a.nom,
      trade: tradeCodeOf(a.metier),
      city: a.commune as string | null,
      phone: phoneOf.get(a.id) ?? null,
    })),
  ];
  return {
    commercial: true,
    active: true,
    people,
    sent: sent ?? [],
    signup: signupLink(space, env.NEXT_PUBLIC_SITE_URL),
  };
}

export const presentationLoaders = {
  presentation: loadBooklet,
} satisfies Record<string, CommercialLoader>;
