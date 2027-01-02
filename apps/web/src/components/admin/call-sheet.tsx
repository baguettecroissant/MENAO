"use client";

import {
  GUIDE_STEP_VIDEOS,
  cityName,
  clockLabel,
  helpDay,
  helpIsDue,
  helpLaterChoices,
  helpPosition,
  helpSlotDays,
  helpStep,
  helpStepState,
  type GuideStepKey,
} from "@menao/core";
import type { CallLine, CallList, HelpNote } from "@menao/validation";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Clock, Link2, Lock, PenLine, Phone, Video, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { useAdminDemo } from "@/components/admin/demo-mode";
import { SheetChip } from "@/components/pro/sheet";
import { Alert, Button, Select, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { addCallNote, type CallAction } from "@/lib/admin/help-actions";
import { ADMIN_KEY } from "@/lib/admin/queries";
import { formatPhone, formatTimeAgo } from "@/lib/format";
import type { AnyRoute } from "@/lib/route";

/** Fiche d'une ligne de « À appeler » (F-338, ADR 0521, maquette du lot 126). */
const t = fr.admin.calls;
const s = t.sheet;

export type ActOnLine = (line: CallLine, action: CallAction, at?: string) => Promise<boolean>;

function Heading({ children }: { children: ReactNode }) {
  return (
    <h3 className="flex">
      <span className="font-sans text-[0.71875rem] leading-normal font-bold tracking-[0.07em] text-label uppercase">
        {children}
      </span>
    </h3>
  );
}

const pill = `inline-flex min-h-10 items-center justify-center gap-1.5 rounded-pill px-3 text-[0.84375rem] font-semibold whitespace-nowrap disabled:opacity-60 ${focusRing}`;
const tones = {
  soft: "bg-primary-soft text-primary-strong hover:bg-primary-soft/70",
  white: "border border-border-strong bg-surface text-foreground hover:bg-background",
  green: "bg-success text-primary-foreground hover:opacity-90",
} as const;

function Pill({
  tone,
  icon: Icon,
  children,
  ...props
}: {
  tone: keyof typeof tones;
  icon?: LucideIcon;
  children: ReactNode;
  onClick: () => void;
  disabled: boolean;
  "aria-expanded"?: boolean;
}) {
  return (
    <button type="button" data-demo-block="save" className={`${pill} ${tones[tone]}`} {...props}>
      {Icon && <Icon aria-hidden="true" className="size-4 shrink-0" />}
      {children}
    </button>
  );
}

function chip(
  line: CallLine,
  now: Date,
): { text: string; tone: "warning" | "primary" | "neutral" } {
  if (line.kind === "bloque") {
    const days = Math.max(1, Math.floor((now.getTime() - Date.parse(line.since)) / 86_400_000));
    return { text: t.badge.stalled(days), tone: "neutral" };
  }
  if (line.kind === "demande" && line.channel === "visio") {
    const when = t.line.at(helpDay(line.dueAt, now), clockLabel(line.dueAt));
    return { text: t.badge.visio(when), tone: helpIsDue(line.dueAt, now) ? "warning" : "primary" };
  }
  if (line.kind === "demande" && line.byTeam) return { text: t.badge.team, tone: "primary" };
  return { text: t.badge.asked(formatTimeAgo(line.askedAt, now)), tone: "warning" };
}

function Notes({ notes }: { notes: readonly HelpNote[] }) {
  if (!notes.length) return null;
  return (
    <div className="flex flex-col gap-2">
      <Heading>{s.notes}</Heading>
      <ul className="flex flex-col gap-2">
        {notes.map((note) => (
          <li key={note.at} className="rounded-input bg-background px-3 py-2 text-sm">
            <p className="whitespace-pre-line">{note.text}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {[note.author, formatTimeAgo(note.at)].filter(Boolean).join(", ")}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function stateText(line: Exclude<CallLine, { kind: "rappel" }>, step: GuideStepKey | null): string {
  const state = helpStepState(line.facts, step);
  if (state !== "attestations") return t.state[state];
  const names = line.facts.attestations.flatMap((type) =>
    type in t.missingNames ? [t.missingNames[type as keyof typeof t.missingNames]] : [],
  );
  return names.length ? t.missing(names.join(", ")) : t.state.attestations;
}

function Progress({
  line,
  step,
}: {
  line: Exclude<CallLine, { kind: "rappel" }>;
  step: GuideStepKey | null;
}) {
  const position = helpPosition(line.facts, step);
  return (
    <div className="flex flex-col gap-2">
      <Heading>{s.where}</Heading>
      <div aria-hidden="true" className="flex gap-1.5">
        {line.facts.steps.map((item) => (
          <span
            key={item.key}
            className={`h-1.5 flex-1 rounded-pill ${
              item.key === step ? "bg-primary" : item.done ? "bg-success" : "bg-border-strong"
            }`}
          />
        ))}
      </div>
      <p className="text-sm leading-snug">
        {step && position && (
          <span className="block font-bold">
            {t.position(position.index, position.total, t.steps[step])}
          </span>
        )}
        {stateText(line, step)}
      </p>
    </div>
  );
}

export function CallSheet({
  line,
  list,
  now,
  pending,
  error,
  onAct,
}: {
  line: CallLine;
  list: CallList;
  now: Date;
  pending: boolean;
  error: string | null;
  onAct: ActOnLine;
}) {
  const queryClient = useQueryClient();
  const [panel, setPanel] = useState<"later" | "note" | null>(null);
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [sent, setSent] = useState(false);
  const [other, setOther] = useState("");

  const account = line.kind !== "rappel";
  const step = account ? helpStep(line.facts, line.kind === "demande" ? line.step : null) : null;
  const demo = useAdminDemo();
  const handled = line.kind !== "bloque" && line.handled;
  const mine = line.kind !== "bloque" && line.mine;
  const badge = chip(line, now);
  const identity = [account ? line.person : null, line.trade, line.city && cityName(line.city)]
    .filter(Boolean)
    .join(" · ");
  const signed =
    account && step === "formule" && helpStepState(line.facts, step) === "contrat_signe";
  const say = !account ? t.say.visitor : signed ? t.say.signed : t.say[step ?? "pret"];
  const visio = line.kind === "demande" && line.channel === "visio";
  const slots = helpSlotDays(list.calendar.slots, now);
  // Appeler, c'est s'en occuper : la ligne porte son nom, personne n'appelle deux fois.
  const claim = () => {
    if (!handled) void onAct(line, "prendre");
  };
  const later = async (at: string) => {
    if (await onAct(line, "plus_tard", at)) setPanel(null);
  };

  async function saveNote() {
    setSaving(true);
    const result = await addCallNote(
      line.kind === "rappel" ? { ticket: line.id } : { artisan: line.artisanId },
      note,
    ).then(
      ({ error }) => ({ ok: !error, error: error ?? null }),
      () => ({ ok: false, error: demo ? null : fr.errors.generic }),
    );
    await queryClient.invalidateQueries({ queryKey: ADMIN_KEY });
    setSaving(false);
    setNoteError(result.error);
    if (result.ok) {
      setNote("");
      setPanel(null);
    }
  }

  return (
    <div className="flex flex-col gap-[1.125rem]">
      <div className="flex flex-col gap-1">
        <span className="self-start">
          <SheetChip tone={badge.tone} dot>
            {badge.text}
          </SheetChip>
        </span>
        <h2 className="mt-1 font-display text-[1.5625rem] leading-[1.15] font-bold tracking-tight">
          {line.name}
        </h2>
        {identity && <p className="text-sm text-label">{identity}</p>}
        {account && (
          <p className="flex flex-wrap gap-x-3 text-sm text-label">
            {line.commercial && <span>{s.commercial(line.commercial)}</span>}
            <Link
              href={`/admin/artisans/${line.artisanId}` as AnyRoute}
              className={`rounded-sm font-semibold text-primary-strong hover:underline ${focusRing}`}
            >
              {s.file}
            </Link>
          </p>
        )}
        {handled && (
          <p className="flex flex-wrap items-center gap-x-3 text-sm">
            {!mine && <span className="font-medium">{t.handledBy(line.handler ?? "")}</span>}
            <button
              type="button"
              disabled={pending}
              data-demo-block="save"
              onClick={() => void onAct(line, mine ? "rendre" : "reprendre")}
              className={`rounded-sm font-semibold text-primary-strong hover:underline ${focusRing}`}
            >
              {mine ? t.release : t.replace}
            </button>
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2.5">
        {line.phone ? (
          <a
            href={`tel:${line.phone}`}
            onClick={claim}
            className={`inline-flex min-h-[3.125rem] items-center justify-center gap-2 rounded-button bg-primary px-5 font-semibold text-primary-foreground hover:bg-primary-hover ${focusRing}`}
          >
            <Phone aria-hidden="true" className="size-[1.125rem]" />
            {s.call(formatPhone(line.phone))}
          </a>
        ) : (
          <p className="text-sm text-label">{s.noPhone}</p>
        )}
        {account && list.meetUrl && (
          <a
            href={list.meetUrl}
            target="_blank"
            rel="noopener noreferrer"
            // Une visio déjà prévue : il a son lien. Sinon il le reçoit maintenant.
            onClick={() => (visio ? claim() : void onAct(line, "visio"))}
            className={`inline-flex min-h-[2.875rem] items-center justify-center gap-2 rounded-button border border-border-strong bg-surface px-5 font-semibold hover:bg-background ${focusRing}`}
          >
            <Video aria-hidden="true" className="size-[1.125rem]" />
            {visio ? s.joinVisio : s.startVisio}
          </a>
        )}
        {error && <Alert tone="error">{error}</Alert>}
      </div>

      {line.kind === "rappel" ? (
        (line.reason || line.email) && (
          <div className="flex flex-col gap-2 text-sm">
            <Heading>{s.reason}</Heading>
            {line.reason && <p>{line.reason}</p>}
            {line.email && (
              <a
                href={`mailto:${line.email}`}
                className="self-start text-primary-strong hover:underline"
              >
                {line.email}
              </a>
            )}
          </div>
        )
      ) : (
        <Progress line={line} step={step} />
      )}

      <div className="flex flex-col gap-2.5">
        <Heading>{s.what}</Heading>
        <ul className="flex flex-col gap-2.5">
          {say.map((sentence) => (
            <li key={sentence} className="flex gap-2.5 text-sm leading-snug">
              <Check
                aria-hidden="true"
                strokeWidth={3}
                className="mt-0.5 size-[0.9375rem] shrink-0 text-primary"
              />
              {sentence}
            </li>
          ))}
        </ul>
      </div>

      <p className="flex gap-2.5 rounded-[0.875rem] bg-warning-soft px-3.5 py-3 text-[0.84375rem] leading-snug">
        <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
        {s.never}
      </p>

      {account && (
        <div className="flex flex-col gap-2.5">
          <Heading>{s.send}</Heading>
          <div className="flex flex-wrap gap-2">
            <Pill
              tone="soft"
              icon={Link2}
              disabled={pending}
              onClick={() => void onAct(line, "lien").then(setSent)}
            >
              {s.sendLink}
            </Pill>
            {step && GUIDE_STEP_VIDEOS[step] && (
              <Pill
                tone="soft"
                icon={Video}
                disabled={pending}
                onClick={() => void onAct(line, "video").then(setSent)}
              >
                {s.sendVideo}
              </Pill>
            )}
          </div>
          {sent && (
            <p role="status" className="text-sm text-success">
              {s.sent}
            </p>
          )}
        </div>
      )}

      <div className="flex flex-col gap-2.5">
        <Heading>{s.after}</Heading>
        <div className="grid grid-cols-2 gap-2">
          <Pill
            tone="green"
            icon={Check}
            disabled={pending}
            onClick={() => void onAct(line, "regle")}
          >
            {s.solved}
          </Pill>
          <Pill tone="white" disabled={pending} onClick={() => void onAct(line, "pas_de_reponse")}>
            {s.noAnswer}
          </Pill>
          <Pill
            tone="white"
            icon={Clock}
            disabled={pending}
            aria-expanded={panel === "later"}
            onClick={() => setPanel(panel === "later" ? null : "later")}
          >
            {s.later}
          </Pill>
          <Pill
            tone="white"
            icon={PenLine}
            disabled={pending}
            aria-expanded={panel === "note"}
            onClick={() => setPanel(panel === "note" ? null : "note")}
          >
            {s.note}
          </Pill>
        </div>
        {panel === "later" && (
          <div className="flex flex-col gap-2 rounded-input bg-background p-3">
            <p className="text-sm font-semibold">{s.when}</p>
            {helpLaterChoices(list.calendar, now).map((choice) => (
              <button
                key={choice.key}
                type="button"
                disabled={pending}
                data-demo-block="save"
                onClick={() => void later(choice.at)}
                className={`flex min-h-10 items-center justify-between rounded-input border border-border bg-surface px-3 text-left text-sm hover:bg-primary-softer ${focusRing}`}
              >
                <span className="font-semibold">{s.laterChoices[choice.key]}</span>
                <span className="text-label">
                  {t.line.at(helpDay(choice.at, now), clockLabel(choice.at))}
                </span>
              </button>
            ))}
            {slots.length > 0 && (
              <Select
                aria-label={s.otherTime}
                value={other}
                disabled={pending}
                data-demo-block="save"
                onChange={(event) => {
                  setOther(event.target.value);
                  if (event.target.value) void later(event.target.value);
                }}
              >
                <option value="">{s.otherTime}</option>
                {slots.map((day) => (
                  <optgroup key={day.day} label={day.label}>
                    {day.slots.map((slot) => (
                      <option key={slot.at} value={slot.at}>
                        {`${day.label}, ${slot.label}`}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </Select>
            )}
          </div>
        )}
        {panel === "note" && (
          <form
            className="flex flex-col gap-2 rounded-input bg-background p-3"
            onSubmit={(event) => {
              event.preventDefault();
              void saveNote();
            }}
          >
            <label htmlFor="call-note" className="text-sm font-semibold">
              {s.noteLabel}
            </label>
            <textarea
              id="call-note"
              rows={3}
              maxLength={1000}
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className={`w-full rounded-input border border-border bg-surface px-3 py-2 text-sm ${focusRing}`}
            />
            {noteError && <Alert tone="error">{noteError}</Alert>}
            <Button type="submit" size="sm" disabled={saving} data-demo-block="save">
              {s.noteSave}
            </Button>
          </form>
        )}
      </div>
      <Notes notes={line.notes} />
    </div>
  );
}
