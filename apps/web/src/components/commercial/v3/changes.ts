"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { fr } from "@/i18n/fr";
import type { AgendaEntry, TodoItem } from "@/lib/commercial/agenda-data";
import type { Done } from "@/lib/commercial/agenda-actions";
import type { Visit } from "@/lib/commercial/views/planning";
import { COMMERCIAL_KEY } from "@/lib/commercial/queries";
import { useAdvisor } from "./advisor";
import { toast } from "./kit";

/**
 * Gestes immédiats de l'espace (F-514) : le changement se voit tout de suite, par-dessus ce que la
 * base a rendu, puis il est enregistré et l'écran relu. Un refus le retire. En démo, rien ne part :
 * le changement reste jusqu'au rechargement de la page.
 */
export type Patch = {
  todo?: (list: TodoItem[]) => TodoItem[];
  agenda?: (list: AgendaEntry[]) => AgendaEntry[];
  /** Visites de la tournée du jour. */
  visits?: (list: Visit[]) => Visit[];
  /** Ateliers allumés en plus (un artisan inscrit en démo). */
  won?: number;
};
type Kept = Patch & { key: number };

let patches: readonly Kept[] = [];
/** Lignes cochées pendant la visite : barrées, à leur place, au lieu de disparaître. */
let ticked: Readonly<Record<string, TodoItem>> = {};
let sequence = 0;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

const add = (patch: Patch) => {
  const key = ++sequence;
  patches = [...patches, { ...patch, key }];
  emit();
  return key;
};
const remove = (key: number) => {
  patches = patches.filter((p) => p.key !== key);
  emit();
};
export function setTicked(item: TodoItem, done: boolean) {
  const next = { ...ticked };
  if (done) next[item.subject] = item;
  else delete next[item.subject];
  ticked = next;
  emit();
}

const none: readonly Kept[] = [];
const nothing: Readonly<Record<string, TodoItem>> = {};

/** L'agenda avec les changements en cours. */
export function useAgenda(base: AgendaEntry[] | undefined): AgendaEntry[] {
  const kept = useSyncExternalStore(
    subscribe,
    () => patches,
    () => none,
  );
  return useMemo(
    () =>
      kept
        .reduce((list, p) => (p.agenda ? p.agenda(list) : list), base ?? [])
        .slice()
        .sort((a, b) => a.starts_at.localeCompare(b.starts_at) || a.id.localeCompare(b.id)),
    [kept, base],
  );
}

export function useVisits(base: Visit[] | undefined): Visit[] {
  const kept = useSyncExternalStore(
    subscribe,
    () => patches,
    () => none,
  );
  return useMemo(
    () => kept.reduce((list, p) => (p.visits ? p.visits(list) : list), base ?? []),
    [kept, base],
  );
}

export type ShownTodo = TodoItem & { done: boolean };

/** « À faire » avec les changements en cours et les lignes cochées pendant la visite. */
export function useTodo(base: TodoItem[] | undefined): ShownTodo[] {
  const kept = useSyncExternalStore(
    subscribe,
    () => patches,
    () => none,
  );
  const marks = useSyncExternalStore(
    subscribe,
    () => ticked,
    () => nothing,
  );
  return useMemo(() => {
    const list = kept.reduce((rows, p) => (p.todo ? p.todo(rows) : rows), base ?? []);
    const shown = list.map((item) => ({
      ...item,
      done: marks[item.subject]?.due_on === item.due_on,
    }));
    const here = new Set(list.map((item) => item.subject));
    for (const item of Object.values(marks)) {
      if (!here.has(item.subject)) shown.push({ ...item, done: true });
    }
    return shown;
  }, [kept, marks, base]);
}

export function useWonBonus(): number {
  const kept = useSyncExternalStore(
    subscribe,
    () => patches,
    () => none,
  );
  return kept.reduce((sum, p) => sum + (p.won ?? 0), 0);
}

export type Change = {
  patch: Patch;
  /** Enregistrement ; jamais appelé en démo. */
  save: () => Promise<Done>;
  message?: string;
  /** Retour en arrière : ce qui se voit et s'enregistre, avec l'identifiant créé. */
  undo?: (id: string | undefined) => { patch: Patch; save: () => Promise<Done> };
  /** Aussi quand on annule (remettre une ligne décochée, par exemple). */
  onUndo?: () => void;
};

async function reach(save: () => Promise<Done>): Promise<Done> {
  try {
    return await save();
  } catch {
    return { ok: false, error: fr.advisor.errors.network };
  }
}

export function useChange() {
  const { demo } = useAdvisor();
  const queryClient = useQueryClient();
  return useCallback(
    async (change: Change): Promise<boolean> => {
      const key = add(change.patch);
      const settle = async (patchKey: number, save: () => Promise<Done>) => {
        const done = await reach(save);
        // Relire avant de retirer le changement : l'écran ne revient jamais en arrière.
        if (done.ok) await queryClient.invalidateQueries({ queryKey: COMMERCIAL_KEY });
        else toast(done.error, { error: true });
        remove(patchKey);
        return done;
      };
      const saved = demo ? null : settle(key, change.save);
      if (change.message) {
        const { undo } = change;
        toast(change.message, {
          undo: undo
            ? () => {
                change.onUndo?.();
                if (!saved) return remove(key);
                void saved.then((done) => {
                  if (!done.ok) return;
                  const back = undo(done.id);
                  void settle(add(back.patch), back.save);
                });
              }
            : undefined,
        });
      }
      return saved ? (await saved).ok : true;
    },
    [demo, queryClient],
  );
}
