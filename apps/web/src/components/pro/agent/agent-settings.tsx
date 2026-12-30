"use client";

import {
  AGENT_MEMORY_GENERAL,
  AGENT_MEMORY_MAX_LENGTH,
  AGENT_MORNING_HOURS,
  agentInstant,
  agentNoteGroups,
  teamCan,
  type AgentLink,
  type AgentMemoryTopic,
  type AgentNote,
} from "@menao/core";
import { Pencil, Phone, Plus, X } from "lucide-react";
import { use, useEffect, useEffectEvent, useId, useState, type ReactNode } from "react";
import { ProSpaceContext } from "@/components/pro/app/space-context";
import { AssistantFace, useAssistant } from "@/components/pro/assistant";
import { FoldGroup, FoldRow } from "@/components/pro/fold";
import { Toggle } from "@/components/pro/toggle";
import { Button, Select, focusRing, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { frenchSpacing } from "@/lib/site/typography";
import { TrustSettings } from "./trust-settings";
import type { Agent } from "./use-agent";

const t = fr.pro.agent.memory;
const iconButton = `inline-flex size-10 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground ${focusRing}`;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2.5">
      <h3 className="font-sans text-base font-bold">{title}</h3>
      {children}
    </section>
  );
}

function Row({
  text,
  detail,
  onEdit,
  onRemove,
}: {
  text: string;
  detail?: string;
  onEdit?: () => void;
  onRemove: () => void;
}) {
  return (
    <li className="flex items-start border-b border-border py-3 pr-1.5 pl-4 last:border-b-0">
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[0.9375rem] wrap-anywhere">{frenchSpacing(text)}</span>
        {detail && (
          <span className="text-sm text-muted-foreground first-letter:uppercase">{detail}</span>
        )}
      </span>
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          aria-label={t.edit(text)}
          className={`-my-2 ${iconButton}`}
        >
          <Pencil aria-hidden="true" className="size-4" />
        </button>
      )}
      <button
        type="button"
        onClick={onRemove}
        aria-label={t.remove(text)}
        className={`-my-2 ${iconButton}`}
      >
        <X aria-hidden="true" className="size-4" />
      </button>
    </li>
  );
}

/** Écrire une chose à savoir, ou en corriger une. Un refus s'affiche, le texte reste. */
function NoteForm({ agent, note, onDone }: { agent: Agent; note?: AgentNote; onDone: () => void }) {
  const { il } = useAssistant();
  const id = useId();
  const [text, setText] = useState(note?.texte ?? "");
  const [topic, setTopic] = useState<AgentMemoryTopic>(note?.sujet ?? "habitude");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="flex flex-col gap-3 p-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        const refused = await agent.saveNote(note?.id ?? null, text, topic);
        setBusy(false);
        if (refused === null) onDone();
        else setError(refused);
      }}
    >
      <label htmlFor={id} className="text-sm font-semibold">
        {t.addLabel(il)}
      </label>
      <textarea
        id={id}
        autoFocus
        rows={2}
        value={text}
        maxLength={AGENT_MEMORY_MAX_LENGTH}
        placeholder={t.addPlaceholder}
        onChange={(event) => setText(event.target.value)}
        className={`${inputClasses} field-sizing-content min-h-20 resize-none rounded-[0.875rem] py-3 leading-[1.45]`}
      />
      {!note && (
        <Select
          aria-label={t.topic}
          value={topic}
          onChange={(event) => setTopic(event.target.value as AgentMemoryTopic)}
        >
          {AGENT_MEMORY_GENERAL.map((key) => (
            <option key={key} value={key}>
              {t.topics[key]}
            </option>
          ))}
        </Select>
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <Button type="submit" size="sm" block={false} disabled={busy || !text.trim()}>
          {t.save}
        </Button>
        <Button type="button" variant="ghost" size="sm" block={false} onClick={onDone}>
          {t.cancel}
        </Button>
      </div>
    </form>
  );
}

/** Effacer pour de bon : un premier toucher demande, le second fait. */
function Erase({
  label,
  sure,
  yes,
  onErase,
}: {
  label: string;
  sure: string;
  yes: string;
  onErase: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button
        type="button"
        variant="danger-text"
        block={false}
        onClick={() => setAsking(true)}
        className="-ml-3 self-start !px-3"
      >
        {label}
      </Button>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[0.9375rem] font-semibold">{sure}</p>
      <div className="flex gap-2">
        <Button
          type="button"
          variant="danger"
          block={false}
          onClick={() => {
            setAsking(false);
            onErase();
          }}
        >
          {yes}
        </Button>
        <Button type="button" variant="ghost" block={false} onClick={() => setAsking(false)}>
          {t.clearNo}
        </Button>
      </div>
    </div>
  );
}

/**
 * Réglages de l'assistant, ouverts par son portrait (F-472, ADR 0635) : quand il écrit de lui-même,
 * ce qu'il sait et ses rappels. Sa voix et les appels gardent leur page, à un toucher : rien n'est
 * réglable à deux endroits. Tout ce qu'il retient se voit, se corrige et s'efface.
 */
export function AgentSettings({
  agent,
  hrefOf,
  onNavigate,
  onCleared,
}: {
  agent: Agent;
  hrefOf: (link: AgentLink) => string | null;
  onNavigate: () => void;
  onCleared: () => void;
}) {
  const who = useAssistant();
  const { name, il, voice } = who;
  const position = use(ProSpaceContext)?.teamPosition;
  const [form, setForm] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { rappels = [], memoire = [], messages = [], reglages } = agent.thread ?? {};
  const calls =
    !position || teamCan(position, "secretary") ? hrefOf({ ecran: "secretaire" }) : null;
  const list = "overflow-hidden rounded-card border border-border bg-surface";
  const set = async (change: Partial<NonNullable<typeof reglages>>) => {
    if (reglages) setError(await agent.setPreferences({ ...reglages, ...change }));
  };
  const close = () => setForm(null);
  // Ce qui a été retenu ailleurs, ou appris depuis la dernière réponse, s'y voit aussi.
  const reread = useEffectEvent(() => agent.refresh());
  useEffect(() => reread(), []);
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-7 overflow-y-auto overscroll-contain px-4 py-5 sm:px-5">
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3.5">
          <AssistantFace className="size-16" />
          <p className="flex flex-col">
            <strong className="text-xl leading-tight">{name}</strong>
            <span className="text-sm text-muted-foreground">{`${who.Votre} · ${voice.tone}`}</span>
          </p>
        </div>
        {calls && (
          <FoldGroup>
            <FoldRow
              icon={Phone}
              title={t.voice}
              detail={t.voiceDetail}
              href={`${calls}?vue=reglages`}
              onClick={onNavigate}
            />
          </FoldGroup>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
      <TrustSettings settings={reglages} onChanged={agent.refresh} />
      {reglages?.clients !== undefined && (
        <Section title={t.clients}>
          <div className={`${list} px-4 py-3.5`}>
            <Toggle
              title={t.answer}
              text={frenchSpacing(t.answerText(il))}
              checked={reglages.clients}
              onChange={(clients) => void set({ clients })}
            />
          </div>
        </Section>
      )}
      {reglages && (
        <Section title={t.moments(il)}>
          <div className={`${list} divide-y divide-border *:px-4 *:py-3.5`}>
            <div className="flex flex-col gap-3">
              <Toggle
                title={t.morning}
                text={t.morningText(reglages.heure)}
                checked={reglages.matin}
                onChange={(matin) => void set({ matin })}
              />
              {reglages.matin && (
                <div role="radiogroup" aria-label={t.hour} className="grid grid-cols-5 gap-1.5">
                  {AGENT_MORNING_HOURS.map((hour) => (
                    <label
                      key={hour}
                      className="flex min-h-11 cursor-pointer items-center justify-center rounded-input border border-border text-sm font-semibold has-[:checked]:border-primary has-[:checked]:bg-primary-softer has-[:checked]:text-primary-strong has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/20"
                    >
                      <input
                        type="radio"
                        name="assistant-heure"
                        checked={reglages.heure === hour}
                        onChange={() => void set({ heure: hour })}
                        className="sr-only"
                      />
                      {`${hour} h`}
                    </label>
                  ))}
                </div>
              )}
            </div>
            <Toggle
              title={t.evening}
              text={t.eveningText}
              checked={reglages.soir}
              onChange={(soir) => void set({ soir })}
            />
          </div>
        </Section>
      )}

      <Section title={t.notes(name)}>
        {reglages && (
          <div className={`${list} px-4 py-3.5`}>
            <Toggle
              title={voice.gender === "m" ? t.learnHe : t.learn}
              text={t.learnText}
              checked={reglages.apprendre}
              onChange={(apprendre) => void set({ apprendre })}
            />
          </div>
        )}
        {memoire.length === 0 && form === null && (
          <p className="text-sm text-muted-foreground">{t.noNotes}</p>
        )}
        {agentNoteGroups(memoire).map(({ sujet, nom, notes }) => (
          <div key={`${sujet}:${nom}`} className="flex flex-col gap-1.5">
            <h4 className="px-1 font-sans text-sm font-semibold text-muted-foreground">
              {nom ?? t.topics[sujet]}
            </h4>
            <ul className={list}>
              {notes.map((note) =>
                form === note.id ? (
                  <li key={note.id} className="border-b border-border last:border-b-0">
                    <NoteForm agent={agent} note={note} onDone={close} />
                  </li>
                ) : (
                  <Row
                    key={note.id}
                    text={note.texte}
                    detail={note.origine === "appris" ? t.learned : undefined}
                    onEdit={reglages ? () => setForm(note.id) : undefined}
                    onRemove={() => void agent.forget("note", note.id)}
                  />
                ),
              )}
            </ul>
          </div>
        ))}
        {reglages &&
          (form === "nouvelle" ? (
            <div className={list}>
              <NoteForm agent={agent} onDone={close} />
            </div>
          ) : (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              block={false}
              onClick={() => setForm("nouvelle")}
              className="self-start"
            >
              <Plus aria-hidden="true" className="size-4" />
              {t.add}
            </Button>
          ))}
        {reglages && memoire.length > 0 && (
          <Erase
            label={t.forgetAll}
            sure={t.forgetSure(name)}
            yes={t.forgetYes}
            onErase={() => void agent.forgetAll().then(setError)}
          />
        )}
      </Section>

      <Section title={t.reminders}>
        {rappels.length > 0 ? (
          <ul className={list}>
            {rappels.map((r) => (
              <Row
                key={r.id}
                text={r.texte}
                detail={[agentInstant(r.le), r.chantier].filter(Boolean).join(" · ")}
                onRemove={() => void agent.forget("reminder", r.id)}
              />
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">{t.noReminders}</p>
        )}
      </Section>

      {messages.length > 0 && !agent.working && (
        <section className="mt-auto flex flex-col gap-1 border-t border-border pt-4">
          <Erase
            label={t.clear}
            sure={t.clearSure}
            yes={t.clearYes}
            onErase={() => void agent.clear().then(onCleared)}
          />
          <p className="text-sm text-muted-foreground">{t.clearHint(name)}</p>
        </section>
      )}
    </div>
  );
}
