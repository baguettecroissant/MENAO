"use client";

import { Check, ChevronLeft, ChevronRight } from "lucide-react";
import { createContext, type ReactNode, use, useEffect, useRef, useState } from "react";
import { type ObjectName, OBJECTS } from "@/components/objects/objects";
import { reprise } from "@/i18n/reprise";
import {
  type ImportModel,
  type ImportState,
  shownColumns,
  type SheetColumn,
} from "@/lib/artisan/data-import";
import { type ImportContext, readQuote, useImportRunner } from "@/lib/artisan/data-import-runner";
import type { Refusal } from "@/lib/artisan/data-import-take";
import type { ImportPile } from "@menao/core";

/** Écrans de la reprise ; le premier s'ouvre sans rien dans l'adresse. */
export const IMPORT_STEPS = [
  "origine",
  "sortir",
  "verifier",
  "clients",
  "prix",
  "devis",
  "relire",
  "factures",
  "fini",
] as const;
export type ImportStep = (typeof IMPORT_STEPS)[number];

/** Ce que partagent les écrans de la reprise. */
export type ImportFlow = {
  ctx: ImportContext;
  state: ImportState;
  model: ImportModel;
  go: (step: ImportStep, quoteId?: string) => void;
  say: (text: string) => void;
  take: () => void;
  refused: Refusal[];
};
export const ImportFlowContext = createContext<ImportFlow | null>(null);
export function useImport(): ImportFlow {
  const flow = use(ImportFlowContext);
  if (!flow) throw new Error("useImport hors de la reprise");
  return flow;
}

/** Objet réel de chaque pile. */
export const PILE_OBJECTS: Record<ImportPile, ObjectName> = {
  clients: "cartes",
  prix: "carnet",
  devis: "signature",
  factures: "chemise",
};

export function Obj({ name, className = "obj" }: { name: ObjectName; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- image précompressée (spec §4.4)
  return <img className={className} src={OBJECTS[name].src} alt="" />;
}

/** Retour, titre et phrase d'un écran. */
export function Head({
  title,
  lead,
  back,
}: {
  title: string;
  lead?: ReactNode;
  back?: { label: string; onClick: () => void };
}) {
  return (
    <>
      {back && (
        <button type="button" className="back" onClick={back.onClick}>
          <ChevronLeft aria-hidden="true" size={20} />
          {back.label}
        </button>
      )}
      <header className="head">
        <h1>{title}</h1>
      </header>
      {lead && <p className="lead">{lead}</p>}
    </>
  );
}

/** Gros bouton du bas. */
export function Foot({
  label,
  onClick,
  disabled = false,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="foot">
      <button type="button" className="btn p big" onClick={onClick} disabled={disabled}>
        {label}
      </button>
    </div>
  );
}

export const Good = ({ children }: { children: ReactNode }) => (
  <span className="tag g">
    <Check aria-hidden="true" size={15} strokeWidth={2.6} />
    {children}
  </span>
);

/** Deux réponses possibles, l'une exclut l'autre. */
export function Choices<T extends string | boolean>({
  label,
  value,
  options,
  onChange,
  className = "choices",
}: {
  label: string;
  value: T | undefined;
  options: readonly { value: T; title: string; note: string; disabled?: boolean }[];
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <div className={className} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          disabled={o.disabled}
          className="choice"
          onClick={() => onChange(o.value)}
        >
          <i />
          <span>
            <b>{o.title}</b>
            <span>{o.note}</span>
          </span>
        </button>
      ))}
    </div>
  );
}

/** « Vos colonnes » : où va chaque colonne du fichier. */
export function Columns({
  columns,
  roles,
  recognized,
  none,
  alert,
  onChange,
}: {
  columns: readonly SheetColumn[];
  roles: readonly (readonly [value: string, label: string])[];
  recognized: number;
  /** Le rôle « Laisser ». */
  none: string;
  alert?: string | null;
  onChange: (index: number, role: string) => void;
}) {
  const t = reprise.clients;
  return (
    <section className="card cols">
      <div className="ct">
        <h2>{t.columns}</h2>
        {recognized > 0 && <Good>{t.recognized(recognized)}</Good>}
      </div>
      {alert && <p className="alert flat">{alert}</p>}
      {shownColumns(columns).map((c) => (
        <div key={c.index} className="col" data-off={c.role === none || undefined}>
          <span className="t">
            <b>{c.title}</b>
            <span>{c.example}</span>
          </span>
          <ChevronRight aria-hidden="true" size={16} />
          <select
            aria-label={t.column(c.title)}
            value={c.role}
            onChange={(e) => onChange(c.index, e.target.value)}
          >
            {roles.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
      ))}
    </section>
  );
}

/** « Ne pas le reprendre », en deux touchers : rien ne part par mégarde. */
export function Skip({ label, sure, onSkip }: { label: string; sure: string; onSkip: () => void }) {
  const [asked, setAsked] = useState(false);
  return (
    <button
      type="button"
      className="link"
      data-sure={asked || undefined}
      onClick={() => (asked ? onSkip() : setAsked(true))}
      onBlur={() => setAsked(false)}
    >
      {asked ? sure : label}
    </button>
  );
}

/** Longues listes : les premières lignes, puis le reste à la demande. */
export function More<T>({
  items,
  first,
  label,
  children,
}: {
  items: readonly T[];
  first: number;
  label: (rest: number) => string;
  children: (item: T, index: number) => ReactNode;
}) {
  const [all, setAll] = useState(false);
  const rest = items.length - first;
  return (
    <>
      {(all ? items : items.slice(0, first)).map(children)}
      {!all && rest > 0 && (
        <button type="button" className="more act" onClick={() => setAll(true)}>
          {label(rest)}
        </button>
      )}
    </>
  );
}

/** Texte tapé, enregistré un peu après la dernière touche et en quittant le champ. */
export function useTyped(saved: string, save: (text: string) => void) {
  const [text, setText] = useState(saved);
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef(save);
  useEffect(() => {
    latest.current = save;
  });
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const flush = (value: string) => {
    window.clearTimeout(timer.current);
    latest.current(value);
  };
  return {
    value: text,
    onChange: (event: { target: { value: string } }) => {
      const { value } = event.target;
      setText(value);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => flush(value), 400);
    },
    onBlur: () => flush(text),
  };
}

const ORDER = ["clients", "prix", "devis", "factures"] as const;
/** La pile suivante qui attend quelque chose ; sinon, le résumé. */
export const nextAfter = (model: ImportModel, pile: ImportPile): ImportStep =>
  ORDER.slice(ORDER.indexOf(pile) + 1).find((k) => !model.piles[k].ok) ?? "verifier";

/** Devis lus d'avance : l'artisan n'attend pas entre deux relectures. */
const AHEAD = 3;
export function useReadAhead() {
  const { ctx, model } = useImport();
  const { details } = useImportRunner();
  const { toRead } = model.devis;
  useEffect(() => {
    for (const { file } of toRead.slice(0, AHEAD)) {
      if (!(file.id in details)) void readQuote(ctx, file);
    }
  }, [ctx, toRead, details]);
}
