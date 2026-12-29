"use client";

import {
  formatQuantity,
  NOTE_LIMITS,
  type NotePost,
  parseQuantity,
  QUOTE_UNITS,
} from "@menao/core";
import { Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Alert, Button, Field, focusRing, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { askTechnicalNote, type TechnicalNoteView } from "@/lib/artisan/technical-note";

const t = fr.pro.note;
const units: Record<string, string> = fr.pro.quote.unitsShort;
const plain = (milli: number) => formatQuantity(milli).replace(/\s/g, "");

type Row = {
  id: number;
  key: string | null;
  name: string;
  quantity: string;
  unit: string;
  supplier: string;
};

/** Un poste de la note, corrigé par l'artisan : il n'est plus jamais réécrit ensuite. */
export function TechnicalNoteForm({
  chantierId,
  post,
  onSaved,
  onCancel,
}: {
  chantierId: string;
  post: NotePost;
  onSaved: (view: TechnicalNoteView) => void;
  onCancel: () => void;
}) {
  const [hours, setHours] = useState(plain(post.hoursMilli));
  const [people, setPeople] = useState(String(post.people));
  const [steps, setSteps] = useState(post.steps.join("\n"));
  const [tools, setTools] = useState(post.tools.join("\n"));
  const [watch, setWatch] = useState(post.watch.join("\n"));
  const [drying, setDrying] = useState(post.drying ?? "");
  const [rows, setRows] = useState<Row[]>(() =>
    post.materials.map((m, id) => ({
      id,
      key: m.key,
      name: m.name,
      quantity: plain(m.quantityMilli),
      unit: m.unit,
      supplier: m.supplier ?? "",
    })),
  );
  const nextId = useRef(post.materials.length);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const change = (id: number, patch: Partial<Row>) =>
    setRows((all) => all.map((row) => (row.id === id ? { ...row, ...patch } : row)));
  const lines = (value: string) =>
    value
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const hoursMilli = hours.trim() === "0" ? 0 : parseQuantity(hours);
    const crew = Number(people);
    if (hoursMilli === null) return setError(t.form.badHours);
    if (!Number.isInteger(crew) || crew < 1 || crew > NOTE_LIMITS.people) {
      return setError(t.form.badPeople(NOTE_LIMITS.people));
    }
    const materials = [];
    for (const row of rows) {
      if (!row.name.trim()) continue;
      const quantityMilli = parseQuantity(row.quantity);
      if (quantityMilli === null) return setError(t.form.badQuantity(row.name));
      materials.push({
        key: row.key,
        name: row.name.trim(),
        quantityMilli,
        unit: row.unit,
        supplier: row.supplier.trim() || null,
      });
    }
    setError(null);
    setSaving(true);
    try {
      const next = await askTechnicalNote(chantierId, {
        action: "corriger",
        poste: post.key,
        change: {
          hoursMilli,
          people: crew,
          steps: lines(steps),
          tools: lines(tools),
          watch: lines(watch),
          drying: drying.trim() || null,
          materials,
        },
      });
      if (next.status !== "prete") throw new Error();
      onSaved(next);
    } catch {
      setError(t.saveFailed);
      setSaving(false);
    }
  }

  const area = (id: string, label: string, value: string, set: (v: string) => void, size = 3) => (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`note-${id}`} className="text-sm font-semibold">
        {label} <span className="font-normal text-muted-foreground">{t.form.perLine}</span>
      </label>
      <textarea
        id={`note-${id}`}
        value={value}
        onChange={(event) => set(event.target.value)}
        rows={size}
        className={`${inputClasses} py-3 leading-snug`}
      />
    </div>
  );

  return (
    <form onSubmit={save} className="@container/form flex flex-col gap-5 px-5 py-5">
      <h3 className="font-sans text-[1.0625rem] leading-snug font-bold tracking-normal">
        {post.title}
      </h3>
      <div className="grid grid-cols-2 gap-3 @2xl/form:grid-cols-[8rem_8rem_minmax(0,1fr)]">
        <Field
          label={t.form.hours}
          name="note-hours"
          inputMode="decimal"
          value={hours}
          onChange={(event) => setHours(event.target.value)}
          autoFocus
        />
        <Field
          label={t.form.people}
          name="note-people"
          inputMode="numeric"
          value={people}
          onChange={(event) => setPeople(event.target.value)}
        />
        <div className="col-span-2 @2xl/form:col-span-1">
          <Field
            label={t.form.drying}
            name="note-drying"
            value={drying}
            maxLength={NOTE_LIMITS.textLength}
            onChange={(event) => setDrying(event.target.value)}
          />
        </div>
      </div>
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-semibold">{t.materials}</legend>
        {rows.map((row) => (
          <div
            key={row.id}
            className="grid grid-cols-[minmax(0,1fr)_5.5rem_2.75rem] gap-2 border-b border-border pb-3 @2xl/form:grid-cols-[minmax(0,1fr)_6rem_6rem_10rem_2.75rem] @2xl/form:border-0 @2xl/form:pb-0"
          >
            <input
              aria-label={t.form.name}
              value={row.name}
              maxLength={160}
              onChange={(event) => change(row.id, { name: event.target.value })}
              className={`${inputClasses} col-span-2 @2xl/form:col-span-1`}
            />
            <input
              aria-label={t.form.quantity}
              inputMode="decimal"
              value={row.quantity}
              onChange={(event) => change(row.id, { quantity: event.target.value })}
              className={`${inputClasses} row-start-2 tabular-nums @2xl/form:row-start-auto`}
            />
            <select
              aria-label={t.form.unit}
              value={row.unit}
              onChange={(event) => change(row.id, { unit: event.target.value })}
              className={`${inputClasses} row-start-2 px-2 @2xl/form:row-start-auto`}
            >
              {[...new Set<string>([row.unit, ...QUOTE_UNITS])].map((unit) => (
                <option key={unit} value={unit}>
                  {units[unit] ?? unit}
                </option>
              ))}
            </select>
            <input
              aria-label={t.form.supplier}
              placeholder={t.form.supplier}
              value={row.supplier}
              maxLength={120}
              onChange={(event) => change(row.id, { supplier: event.target.value })}
              className={`${inputClasses} col-span-2 @2xl/form:col-span-1`}
            />
            <button
              type="button"
              aria-label={t.form.remove(row.name)}
              onClick={() => setRows((all) => all.filter((r) => r.id !== row.id))}
              className={`col-start-3 row-start-1 grid size-11 place-items-center self-center rounded-xl text-muted-foreground hover:bg-background hover:text-danger @2xl/form:col-start-auto @2xl/form:row-start-auto ${focusRing}`}
            >
              <Trash2 aria-hidden="true" className="size-4.5" />
            </button>
          </div>
        ))}
        {rows.length < NOTE_LIMITS.materials && (
          <button
            type="button"
            onClick={() =>
              setRows((all) => [
                ...all,
                {
                  id: nextId.current++,
                  key: null,
                  name: "",
                  quantity: "1",
                  unit: "u",
                  supplier: "",
                },
              ])
            }
            className={`inline-flex min-h-11 items-center gap-2 self-start rounded-md text-sm font-semibold text-primary-strong hover:underline ${focusRing}`}
          >
            <Plus aria-hidden="true" className="size-4" />
            {t.form.add}
          </button>
        )}
      </fieldset>
      {area("steps", t.form.steps, steps, setSteps, 5)}
      <div className="grid gap-5 @2xl/form:grid-cols-2">
        {area("tools", t.toolsOf, tools, setTools, 4)}
        {area("watch", t.watch, watch, setWatch, 4)}
      </div>
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex flex-wrap gap-2.5">
        <Button type="submit" block={false} disabled={saving}>
          {saving ? t.saving : t.save}
        </Button>
        <Button type="button" variant="secondary" block={false} onClick={onCancel}>
          {t.cancel}
        </Button>
      </div>
    </form>
  );
}
