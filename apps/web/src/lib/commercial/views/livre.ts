import "server-only";
import type { CommercialLoader, CommercialSpace } from "./types";

/** Un mot du livre d'or : d'un artisan, ou un bravo de MENAO (F-514). */
export type GuestWord = {
  id: string;
  kind: "mot" | "bravo";
  body: string;
  author: string | null;
  company: string | null;
  /** Le conseiller concerné, pour un responsable. */
  for: string | null;
  new: boolean;
  mine: boolean;
  at: string;
};
export type Guestbook = { words: GuestWord[]; waiting: number };

export async function readGuestbook(space: CommercialSpace): Promise<Guestbook> {
  const { data } = space.active ? await space.supabase.rpc("commercial_guestbook") : { data: null };
  const raw = (data ?? {}) as Partial<Guestbook>;
  return {
    words: Array.isArray(raw.words) ? raw.words : [],
    waiting: typeof raw.waiting === "number" ? raw.waiting : 0,
  };
}

/** « Livre d'or » : les mots reçus, et les artisans à qui en demander un. */
async function loadGuestbook(space: CommercialSpace) {
  const [book, { data: artisans }, { data: phones }] = await Promise.all([
    readGuestbook(space),
    space.active ? space.supabase.rpc("commercial_my_artisans") : Promise.resolve({ data: null }),
    space.active ? space.supabase.rpc("commercial_phones", {}) : Promise.resolve({ data: null }),
  ]);
  const phoneOf = new Map((phones ?? []).map((p) => [p.id, p.phone]));
  return {
    commercial: space.commercial !== null,
    active: space.active,
    ...book,
    artisans: (artisans ?? []).map((a) => ({
      id: a.id,
      name: a.nom,
      trade: a.metier as string | null,
      city: a.commune as string | null,
      phone: phoneOf.get(a.id) ?? null,
    })),
  };
}

export const livreLoaders = {
  "livre-dor": loadGuestbook,
} satisfies Record<string, CommercialLoader>;
