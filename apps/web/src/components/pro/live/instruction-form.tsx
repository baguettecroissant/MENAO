"use client";

import { addDays, INSTRUCTION_MAX, parisDateTime, parisToday } from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Drawer, DrawerFooter } from "@/components/drawer";
import { Alert, Button, focusRing, inputClasses, Select } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import { giveInstruction } from "@/lib/artisan/team-day-data";
import { createClient } from "@/lib/supabase/client";

const t = fr.proLive.team.form;

export type InstructionPerson = {
  userId: string;
  name: string;
  /** Chantiers où la personne travaille ces jours-ci. */
  sites: { id: string; title: string }[];
};

/** Donner une consigne (F-487) : à qui, quoi, quel jour. Trois touchers et une phrase. */
export function InstructionForm({
  people,
  person,
  dueOn,
  site,
  onClose,
}: {
  people: readonly InstructionPerson[];
  /** Personne choisie d'avance. */
  person?: string;
  /** Jour regardé dans la carte d'équipe. */
  dueOn?: string;
  /** Page d'un chantier : la consigne porte sur lui. */
  site?: { id: string };
  onClose: () => void;
}) {
  const [supabase] = useState(createClient);
  const queryClient = useQueryClient();
  const today = parisToday();
  const [to, setTo] = useState(person ?? (people.length === 1 ? people[0]?.userId : undefined));
  const [text, setText] = useState("");
  // Le soir, une consigne est pour demain.
  const [day, setDay] = useState(
    dueOn ?? (parisDateTime(new Date()).minutes >= 17 * 60 ? addDays(today, 1) : today),
  );
  const [chantier, setChantier] = useState(site?.id ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sites = site ? [] : (people.find((p) => p.userId === to)?.sites ?? []);
  const days = [
    { on: today, label: t.today },
    { on: addDays(today, 1), label: t.tomorrow },
  ];

  const save = async () => {
    if (!to) return setError(t.errors.who);
    if (!text.trim()) return setError(t.errors.text);
    if (!day) return setError(t.errors.day);
    setBusy(true);
    setError(null);
    const refused = await giveInstruction(supabase, {
      userId: to,
      text,
      dueOn: day,
      chantierId: chantier || null,
    });
    setBusy(false);
    if (refused !== null) return setError(refused || t.errors.failed);
    void queryClient.invalidateQueries({ queryKey: [...PRO_KEY, "equipe"] });
    onClose();
  };
  const chip = (on: boolean) =>
    `inline-flex min-h-11 items-center rounded-pill border px-4 text-[0.9375rem] font-semibold transition-colors ${on ? "border-primary bg-primary text-primary-foreground" : "border-border-strong bg-surface hover:bg-background"} ${focusRing}`;

  return (
    <Drawer open onClose={onClose} title={t.title} backLabel={t.close} keepText={!!text.trim()}>
      <form
        noValidate
        className="flex flex-1 flex-col gap-6"
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-2.5 font-semibold">{t.who}</legend>
          <div className="flex flex-wrap gap-2">
            {people.map((p) => (
              <button
                key={p.userId}
                type="button"
                aria-pressed={to === p.userId}
                onClick={() => {
                  setTo(p.userId);
                  if (!site) setChantier("");
                }}
                className={chip(to === p.userId)}
              >
                {p.name}
              </button>
            ))}
          </div>
        </fieldset>
        <label className="flex flex-col gap-2.5">
          <span className="font-semibold">{t.what}</span>
          <textarea
            rows={4}
            maxLength={INSTRUCTION_MAX}
            placeholder={t.placeholder}
            value={text}
            onChange={(event) => setText(event.target.value)}
            className={`${inputClasses} h-auto! py-3!`}
          />
        </label>
        <fieldset className="flex flex-col gap-2.5">
          <legend className="mb-2.5 font-semibold">{t.when}</legend>
          <div className="flex flex-wrap gap-2">
            {days.map((d) => (
              <button
                key={d.on}
                type="button"
                aria-pressed={day === d.on}
                onClick={() => setDay(d.on)}
                className={chip(day === d.on)}
              >
                {d.label}
              </button>
            ))}
            <input
              type="date"
              aria-label={t.otherDay}
              min={today}
              max={addDays(today, 90)}
              value={day}
              onChange={(event) => setDay(event.target.value)}
              className={`${inputClasses} w-auto! px-3!`}
            />
          </div>
        </fieldset>
        {sites.length > 0 && (
          <label className="flex flex-col gap-2.5">
            <span className="font-semibold">{t.site}</span>
            <Select value={chantier} onChange={(event) => setChantier(event.target.value)}>
              <option value="">{t.noSite}</option>
              {sites.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.title}
                </option>
              ))}
            </Select>
          </label>
        )}
        <DrawerFooter>
          <div className="flex flex-col gap-3">
            {error && <Alert tone="error">{error}</Alert>}
            <Button type="submit" size="lg" disabled={busy}>
              {busy ? t.sending : t.send}
            </Button>
          </div>
        </DrawerFooter>
      </form>
    </Drawer>
  );
}
