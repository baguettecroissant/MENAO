import type { TeamRole } from "../guard";
import type { createClient } from "@/lib/supabase/server";

/** Membre de l'équipe connecté, tel que le lisent les pages (garde `requireTeam`). */
export type AdminSpace = {
  supabase: Awaited<ReturnType<typeof createClient>>;
  userId: string;
  role: TeamRole;
};

/** Paramètres d'adresse retenus par une vue (filtre, recherche, page), un seul par nom. */
export type AdminSearch = Readonly<Record<string, string>>;

/** Ce que reçoit une vue : le `[id]` d'une fiche et les paramètres d'adresse qu'elle déclare. */
export type AdminInput = { id?: string; search: AdminSearch };

/**
 * Lecture d'un écran de l'administration (navigation sans serveur, ADR 0419) : mêmes requêtes que
 * la page du serveur. La vue doit passer en JSON : ni `Date`, ni `Map`, ni `Set`, ni `undefined`
 * utile.
 */
export type AdminLoader = (space: AdminSpace, input: AdminInput) => Promise<unknown>;
