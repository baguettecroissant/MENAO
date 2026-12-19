"use client";

/**
 * « Vus récemment » et dernières recherches de l'espace commercial (F-325, ADR 0511) : gardés sur
 * ce téléphone seulement (localStorage), jamais envoyés. 8 fiches et 5 recherches au plus.
 */

export type RecentItem = {
  kind: "artisan" | "prospect" | "prepared";
  id: string;
  nom: string;
  sub: string;
  at: string;
};

const ITEMS = "menao-commercial-vus";
const QUERIES = "menao-commercial-recherches";

function read<T>(key: string): T[] {
  try {
    const raw = window.localStorage.getItem(key);
    const value: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(value) ? (value as T[]) : [];
  } catch {
    return [];
  }
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // stockage indisponible : rien n'est gardé
  }
}

export const recentItems = () => read<RecentItem>(ITEMS);

export function rememberItem(item: Omit<RecentItem, "at">) {
  const rest = recentItems().filter((x) => !(x.kind === item.kind && x.id === item.id));
  write(ITEMS, [{ ...item, at: new Date().toISOString() }, ...rest].slice(0, 8));
}

export const recentQueries = () => read<string>(QUERIES);

export function rememberQuery(query: string) {
  const q = query.trim();
  if (q.length < 2) return;
  const rest = recentQueries().filter((x) => x.toLowerCase() !== q.toLowerCase());
  write(QUERIES, [q, ...rest].slice(0, 5));
}
