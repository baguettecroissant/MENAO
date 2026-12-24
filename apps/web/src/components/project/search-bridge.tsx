"use client";

import { createContext, useContext, useMemo, useRef, useState, type ReactNode } from "react";

/** Ligne de « Ce que MENAO comprend » : libellé et valeur. */
export type UnderstoodRow = { key: string; value: string };
/** Texte (et métier éventuel) à placer dans la saisie : exemple choisi, demande de Clara. */
export type SearchFill = { text: string; trade?: string | null };

type Bridge = {
  /** Ce que la saisie a compris en direct (vide tant que rien n'est compris). */
  understood: UnderstoodRow[];
  setUnderstood: (rows: UnderstoodRow[]) => void;
  /** Texte en cours de saisie : le décor et le téléphone de la page le suivent (F-03). */
  draft: string;
  setDraft: (text: string) => void;
  /** Exemple choisi (aperçu de la colonne de droite). */
  example: number;
  setExample: (index: number) => void;
  /** Remplit la saisie ; enregistré par le formulaire. */
  fill: (value: SearchFill) => void;
  register: (handler: ((value: SearchFill) => void) | null) => void;
};

const SearchBridgeContext = createContext<Bridge | null>(null);

/**
 * Page de saisie (F-271, ADR 0467) : relie le formulaire aux blocs voisins rendus par la page
 * (aperçu de l'analyse, exemples, Clara) sans les faire entrer dans le formulaire.
 */
export function SearchBridge({ children }: { children: ReactNode }) {
  const [understood, setUnderstood] = useState<UnderstoodRow[]>([]);
  const [draft, setDraft] = useState("");
  const [example, setExample] = useState(0);
  const handler = useRef<((value: SearchFill) => void) | null>(null);
  const value = useMemo<Bridge>(
    () => ({
      understood,
      setUnderstood: (rows) =>
        setUnderstood((current) =>
          JSON.stringify(current) === JSON.stringify(rows) ? current : rows,
        ),
      draft,
      setDraft,
      example,
      setExample,
      fill: (next) => handler.current?.(next),
      register: (next) => {
        handler.current = next;
      },
    }),
    [understood, draft, example],
  );
  return <SearchBridgeContext.Provider value={value}>{children}</SearchBridgeContext.Provider>;
}

/** Null hors de la page de saisie (accueil du particulier, partenaires…). */
export function useSearchBridge(): Bridge | null {
  return useContext(SearchBridgeContext);
}
