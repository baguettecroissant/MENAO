"use client";

import {
  MAX_CONVERSATION_SLOTS,
  TEMPLATE_BODY_MAX,
  TEMPLATE_TITLE_MAX,
  parisLocalToDate,
  type MessageTemplate,
} from "@menao/core";
import {
  CalendarDays,
  Camera,
  Check,
  FileText,
  Lock,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useEffect, useId, useState, type ReactNode } from "react";
import { Alert, Button, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { formatDayTime } from "@/lib/format";
import {
  chooseSlot,
  conversationSlotSuggestions,
  proposeSlots,
  requestPhotos,
  saveMessageTemplates,
} from "@/lib/messages/actions";
import { uploadMessageAttachment } from "@/lib/messages/attachments";
import type { ConversationMessage } from "./conversation";

const t = fr.messages;

/** Outils de l'entreprise dans la conversation (F-331) ; absents côté particulier. */
export type ConversationTools = {
  templates: MessageTemplate[];
  /** Prénom du client, pour {prénom}. */
  firstName: string | null;
  /** Visite à venir, « jeudi 24 déc. à 17h00 », pour {date de visite}. */
  visitLabel: string | null;
  /** Patron ou chef : propose des créneaux. */
  canProposeSlots: boolean;
  /** Patron : gère les réponses toutes faites. */
  canManageTemplates: boolean;
  /** Adresse du chantier, à partager dans le fil. */
  address: string | null;
  /** Devis du chantier (éditeur ou envoi). */
  quoteHref: Route | null;
};

/** Note interne : fond jaune et cadenas, vue par l'entreprise seulement. */
export function NoteBubble({ message: m }: { message: ConversationMessage }) {
  return (
    <div className="flex w-full flex-col gap-1 rounded-card border border-dashed border-warning bg-warning-soft px-4 py-3">
      <span className="flex items-center gap-1.5 text-[0.6875rem] font-bold tracking-wide text-foreground uppercase">
        <Lock aria-hidden="true" className="size-3.5" />
        {t.note.label(m.mine ? null : (m.author ?? null))}
      </span>
      <p className="text-[0.9375rem] leading-snug break-words whitespace-pre-line">{m.body}</p>
      <span className="text-[0.6875rem] text-muted-foreground">
        {t.note.teamOnly} · {m.time}
      </span>
    </div>
  );
}

function CardShell({
  icon,
  title,
  children,
}: {
  icon: ReactNode;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex w-80 max-w-full flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-card">
      <span className="flex items-center gap-2 text-xs font-bold tracking-wide text-primary-strong uppercase">
        {icon}
        {title}
      </span>
      {children}
    </div>
  );
}

/**
 * Créneaux proposés : le client en choisit un d'un toucher (la visite entre dans les deux
 * agendas) ; l'entreprise voit l'attente ou le choix.
 */
export function SlotsCard({
  message: m,
  chantierId,
  forClient,
  locked = false,
  onChange,
  onSend,
}: {
  message: ConversationMessage;
  chantierId: string;
  forClient: boolean;
  /** Écriture fermée (chantier fermé, blocage F-344) : la carte se lit, sans réponse possible. */
  locked?: boolean;
  onChange: () => void;
  onSend: (body: string) => Promise<string | null>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const slots = m.slots ?? [];
  const state = m.slotState ?? "ouvert";

  async function choose(iso: string) {
    setBusy(iso);
    setError(null);
    const result = await chooseSlot(chantierId, m.id, iso);
    setBusy(null);
    if ("error" in result) setError(result.error || t.slots.failed);
    else onChange();
  }

  return (
    <CardShell
      icon={<CalendarDays aria-hidden="true" className="size-4" />}
      title={t.slots.cardTitle}
    >
      {m.body && <p className="text-sm leading-snug whitespace-pre-line">{m.body}</p>}
      {state === "choisi" && m.chosenSlot ? (
        <p className="flex items-center gap-2 rounded-input bg-success-soft px-3 py-2.5 text-sm font-semibold">
          <Check aria-hidden="true" className="size-4 text-success" />
          {t.slots.chosen(m.chosenSlot)}
        </p>
      ) : state === "ouvert" && forClient && !locked ? (
        <>
          <p className="text-[0.9375rem] font-semibold">{t.slots.cardHintClient}</p>
          <ul className="flex flex-col gap-2">
            {slots.map((s, i) => (
              <li key={s.iso}>
                <Button
                  type="button"
                  variant={i === 0 ? "primary" : "secondary"}
                  disabled={busy !== null}
                  aria-label={t.slots.choose(s.label)}
                  onClick={() => void choose(s.iso)}
                >
                  {s.label}
                </Button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void onSend(t.slots.noneFitsText)}
            className="min-h-10 rounded-sm text-sm font-semibold text-primary-strong underline-offset-2 hover:underline focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            {t.slots.noneFits}
          </button>
        </>
      ) : (
        <>
          <ul className="flex flex-col gap-1.5">
            {slots.map((s) => (
              <li
                key={s.iso}
                className={`rounded-input border border-border px-3 py-2 text-sm ${
                  state === "ouvert" ? "font-semibold" : "text-muted-foreground line-through"
                }`}
              >
                {s.label}
              </li>
            ))}
          </ul>
          {!(state === "ouvert" && locked) && (
            <p className="text-xs text-muted-foreground">
              {state === "remplace"
                ? t.slots.replaced
                : state === "expire"
                  ? t.slots.expired
                  : t.slots.cardHintArtisan}
            </p>
          )}
        </>
      )}
      {error && <Alert tone="error">{error}</Alert>}
    </CardShell>
  );
}

/** Demande de photos : le client répond d'un toucher (une ou plusieurs photos). */
export function PhotosRequestCard({
  message: m,
  chantierId,
  forClient,
  locked = false,
  onChange,
}: {
  message: ConversationMessage;
  chantierId: string;
  forClient: boolean;
  locked?: boolean;
  onChange: () => void;
}) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(files: File[]) {
    setBusy(true);
    setError(null);
    for (const file of files.slice(0, 10)) {
      const status = await uploadMessageAttachment(chantierId, file);
      if (status !== "ok") {
        setError(t.attachErrors[status as keyof typeof t.attachErrors] ?? t.attachErrors.failed);
        break;
      }
    }
    setBusy(false);
    onChange();
  }

  return (
    <CardShell icon={<Camera aria-hidden="true" className="size-4" />} title={t.photos.cardTitle}>
      <p className="text-[0.9375rem] leading-snug whitespace-pre-line">{m.body}</p>
      {forClient && !locked && (
        <label
          htmlFor={id}
          className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-input bg-primary-soft px-4 text-[0.9375rem] font-bold text-primary-strong has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/20"
        >
          <Camera aria-hidden="true" className="size-5" />
          {busy ? t.uploading : t.photos.reply}
          <input
            id={id}
            type="file"
            accept="image/jpeg,image/png,image/heic,image/heif"
            multiple
            disabled={busy}
            className="sr-only"
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              e.target.value = "";
              if (files.length > 0) void send(files);
            }}
          />
        </label>
      )}
      {error && <Alert tone="error">{error}</Alert>}
    </CardShell>
  );
}

export type ComposerPanel = "actions" | "templates" | "manage" | "slots" | "photos" | null;

function PanelFrame({
  title,
  onClose,
  aside,
  children,
}: {
  title: string;
  onClose: () => void;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className="flex max-h-[60vh] flex-col gap-3 overflow-y-auto rounded-card border border-border bg-background p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-lg font-extrabold tracking-tight">{title}</h2>
        <div className="flex items-center gap-1">
          {aside}
          <button
            type="button"
            onClick={onClose}
            aria-label={t.actions.close}
            className="flex size-10 items-center justify-center rounded-full text-muted-foreground hover:bg-surface focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
      </div>
      {children}
    </section>
  );
}

const tileClasses =
  "flex min-h-24 flex-col items-center justify-center gap-2 rounded-card border border-border bg-surface px-2 py-3 text-center text-[0.8125rem] font-semibold text-foreground hover:border-primary focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

/** « Ajouter au fil » : rendez-vous, photos, devis, pièce jointe, adresse, note interne. */
export function ActionsPanel({
  tools,
  attach,
  onPick,
  onAddress,
  onNote,
  onClose,
}: {
  tools: ConversationTools;
  /** Bouton de pièce jointe (champ fichier) rendu par la barre d'écriture. */
  attach: ReactNode;
  onPick: (panel: ComposerPanel) => void;
  onAddress: () => void;
  onNote: () => void;
  onClose: () => void;
}) {
  return (
    <PanelFrame title={t.actions.title} onClose={onClose}>
      <div className="grid grid-cols-3 gap-2">
        {tools.canProposeSlots && (
          <button type="button" className={tileClasses} onClick={() => onPick("slots")}>
            <CalendarDays aria-hidden="true" className="size-6 text-primary-strong" />
            {t.actions.slots}
          </button>
        )}
        <button type="button" className={tileClasses} onClick={() => onPick("photos")}>
          <Camera aria-hidden="true" className="size-6 text-primary-strong" />
          {t.actions.photos}
        </button>
        {tools.quoteHref && (
          <Link href={tools.quoteHref} className={tileClasses}>
            <FileText aria-hidden="true" className="size-6 text-primary-strong" />
            {t.actions.quote}
          </Link>
        )}
        <button
          type="button"
          className={`${tileClasses} sm:max-lg:hidden xl:hidden`}
          onClick={() => onPick("templates")}
        >
          <Zap aria-hidden="true" className="size-6 text-primary-strong" />
          {t.templates.title}
        </button>
        {attach}
        {tools.address && (
          <button type="button" className={tileClasses} onClick={onAddress}>
            <MapPin aria-hidden="true" className="size-6 text-primary-strong" />
            {t.actions.address}
          </button>
        )}
        <button
          type="button"
          className={`${tileClasses} border-warning bg-warning-soft`}
          onClick={onNote}
        >
          <Lock aria-hidden="true" className="size-6" />
          {t.actions.note}
        </button>
      </div>
    </PanelFrame>
  );
}

/** Tuile « Photo ou fichier » : même champ fichier que le trombone du particulier. */
export function AttachTile({ inputId, input }: { inputId: string; input: ReactNode }) {
  return (
    <label
      htmlFor={inputId}
      className={`${tileClasses} cursor-pointer has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60`}
    >
      <FileText aria-hidden="true" className="size-6 text-primary-strong" />
      {t.actions.attach}
      {input}
    </label>
  );
}

/** Créneaux libres de l'agenda, à cocher (3 au plus), et créneau ajouté à la main. */
export function SlotsPicker({
  chantierId,
  onDone,
  onClose,
}: {
  chantierId: string;
  onDone: () => void;
  onClose: () => void;
}) {
  const [suggestions, setSuggestions] = useState<string[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dateId = useId();
  const timeId = useId();

  useEffect(() => {
    let live = true;
    void conversationSlotSuggestions(chantierId).then((list) => {
      if (!live) return;
      setSuggestions(list);
      setPicked(list.slice(0, 2));
    });
    return () => {
      live = false;
    };
  }, [chantierId]);

  const all = [...new Set([...(suggestions ?? []), ...picked])].sort();
  function toggle(iso: string) {
    setPicked((list) =>
      list.includes(iso)
        ? list.filter((s) => s !== iso)
        : list.length < MAX_CONVERSATION_SLOTS
          ? [...list, iso].sort()
          : list,
    );
  }
  function addCustom() {
    if (!date || !time) return;
    const iso = parisLocalToDate(date, time).toISOString();
    if (!picked.includes(iso) && picked.length < MAX_CONVERSATION_SLOTS) {
      setPicked((list) => [...list, iso].sort());
    }
    setDate("");
    setTime("");
  }
  async function send() {
    setBusy(true);
    setError(null);
    const result = await proposeSlots(chantierId, picked);
    setBusy(false);
    if ("error" in result) setError(result.error);
    else onDone();
  }

  return (
    <PanelFrame title={t.slots.title} onClose={onClose}>
      <p className="text-sm text-muted-foreground">{t.slots.hint}</p>
      {suggestions === null ? (
        <p role="status" className="text-sm text-muted-foreground">
          {t.slots.loading}
        </p>
      ) : all.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t.slots.none}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {all.map((iso) => {
            const on = picked.includes(iso);
            return (
              <li key={iso}>
                <button
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggle(iso)}
                  className={`flex min-h-12 w-full items-center justify-between rounded-input border-2 px-4 text-left text-[0.9375rem] focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none ${
                    on
                      ? "border-primary bg-primary-softer font-semibold"
                      : "border-border bg-surface text-muted-foreground"
                  }`}
                >
                  {formatDayTime(iso)}
                  {on && <Check aria-hidden="true" className="size-5 text-primary-strong" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <fieldset className="flex flex-wrap items-end gap-2">
        <legend className="mb-1 text-sm font-semibold">{t.slots.custom}</legend>
        <label htmlFor={dateId} className="sr-only">
          {t.slots.customDate}
        </label>
        <input
          id={dateId}
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className={`${inputClasses} min-h-12 flex-1`}
        />
        <label htmlFor={timeId} className="sr-only">
          {t.slots.customTime}
        </label>
        <input
          id={timeId}
          type="time"
          step={900}
          value={time}
          onChange={(e) => setTime(e.target.value)}
          className={`${inputClasses} min-h-12 w-32`}
        />
        <Button
          type="button"
          variant="secondary"
          block={false}
          disabled={!date || !time || picked.length >= MAX_CONVERSATION_SLOTS}
          onClick={addCustom}
        >
          {t.slots.add}
        </Button>
      </fieldset>
      {error && <Alert tone="error">{error}</Alert>}
      <Button type="button" disabled={busy || picked.length === 0} onClick={() => void send()}>
        {t.slots.send(picked.length)}
      </Button>
    </PanelFrame>
  );
}

/** Demande de photos : texte proposé, modifiable. */
export function PhotosRequestForm({
  chantierId,
  onDone,
  onClose,
}: {
  chantierId: string;
  onDone: () => void;
  onClose: () => void;
}) {
  const id = useId();
  const [body, setBody] = useState<string>(t.photos.default);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function send() {
    setBusy(true);
    setError(null);
    const result = await requestPhotos(chantierId, body);
    setBusy(false);
    if ("error" in result) setError(result.error);
    else onDone();
  }
  return (
    <PanelFrame title={t.photos.title} onClose={onClose}>
      <label htmlFor={id} className="text-sm font-semibold">
        {t.photos.label}
      </label>
      <textarea
        id={id}
        rows={3}
        maxLength={500}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        className={`${inputClasses} min-h-24 py-2`}
      />
      {error && <Alert tone="error">{error}</Alert>}
      <Button type="button" disabled={busy || !body.trim()} onClick={() => void send()}>
        {t.photos.send}
      </Button>
    </PanelFrame>
  );
}

/** Réponses toutes faites : un toucher envoie, le crayon met le texte dans la barre d'écriture. */
export function TemplatesPanel({
  templates,
  fill,
  canManage,
  onSend,
  onEdit,
  onManage,
  onClose,
}: {
  templates: MessageTemplate[];
  fill: (body: string) => string;
  canManage: boolean;
  onSend: (body: string) => void;
  onEdit: (body: string) => void;
  onManage: () => void;
  onClose: () => void;
}) {
  return (
    <PanelFrame
      title={t.templates.title}
      onClose={onClose}
      aside={
        canManage && (
          <button
            type="button"
            onClick={onManage}
            className="min-h-10 rounded-sm px-2 text-sm font-semibold text-primary-strong hover:underline focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            {t.templates.manage}
          </button>
        )
      }
    >
      <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-card border border-border bg-surface">
        {templates.map((tpl, i) => (
          <li key={`${tpl.title}-${i}`} className="flex items-center gap-1 pr-1">
            <button
              type="button"
              onClick={() => onSend(fill(tpl.body))}
              className="flex min-h-14 flex-1 flex-col items-start gap-0.5 px-4 py-2.5 text-left hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
            >
              <span className="text-sm font-bold">{tpl.title}</span>
              <span className="text-[0.8125rem] leading-snug text-muted-foreground">
                {fill(tpl.body)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onEdit(fill(tpl.body))}
              aria-label={t.templates.edit(tpl.title)}
              className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
            >
              <Pencil aria-hidden="true" className="size-4" />
            </button>
          </li>
        ))}
      </ul>
      <p className="text-center text-xs text-muted-foreground">{t.templates.hint}</p>
    </PanelFrame>
  );
}

/** Gestion des réponses (le patron) : titre et texte, ajout, suppression, enregistrement. */
export function TemplatesManager({
  templates,
  onSaved,
  onClose,
}: {
  templates: MessageTemplate[];
  onSaved: (templates: MessageTemplate[]) => void;
  onClose: () => void;
}) {
  const [items, setItems] = useState<MessageTemplate[]>(templates);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const update = (i: number, patch: Partial<MessageTemplate>) =>
    setItems((list) => list.map((item, j) => (j === i ? { ...item, ...patch } : item)));
  const valid = items.every((i) => i.title.trim() && i.body.trim());

  async function save() {
    setBusy(true);
    setError(null);
    const clean = items.map((i) => ({ title: i.title.trim(), body: i.body.trim() }));
    const result = await saveMessageTemplates(clean);
    setBusy(false);
    if ("error" in result) setError(result.error);
    else onSaved(clean);
  }

  return (
    <PanelFrame title={t.templates.manageTitle} onClose={onClose}>
      <p className="text-sm text-muted-foreground">{t.templates.manageHint}</p>
      <ul className="flex flex-col gap-3">
        {items.map((item, i) => (
          <li
            key={i}
            className="flex flex-col gap-2 rounded-card border border-border bg-surface p-3"
          >
            <div className="flex items-center gap-2">
              <label className="sr-only" htmlFor={`tpl-title-${i}`}>
                {t.templates.itemTitle}
              </label>
              <input
                id={`tpl-title-${i}`}
                value={item.title}
                maxLength={TEMPLATE_TITLE_MAX}
                placeholder={t.templates.itemTitle}
                onChange={(e) => update(i, { title: e.target.value })}
                className={`${inputClasses} min-h-11 flex-1 font-semibold`}
              />
              <button
                type="button"
                onClick={() => setItems((list) => list.filter((_, j) => j !== i))}
                aria-label={t.templates.remove(item.title || t.templates.itemTitle)}
                className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-background hover:text-danger focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </button>
            </div>
            <label className="sr-only" htmlFor={`tpl-body-${i}`}>
              {t.templates.itemBody}
            </label>
            <textarea
              id={`tpl-body-${i}`}
              value={item.body}
              rows={2}
              maxLength={TEMPLATE_BODY_MAX}
              placeholder={t.templates.itemBody}
              onChange={(e) => update(i, { body: e.target.value })}
              className={`${inputClasses} min-h-16 py-2`}
            />
          </li>
        ))}
      </ul>
      {items.length < 20 && (
        <button
          type="button"
          onClick={() => setItems((list) => [...list, { title: "", body: "" }])}
          className="flex min-h-12 items-center justify-center gap-2 rounded-card border-2 border-dashed border-border-strong text-[0.9375rem] font-semibold text-primary-strong focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
        >
          <Plus aria-hidden="true" className="size-4" />
          {t.templates.add}
        </button>
      )}
      {error && <Alert tone="error">{error}</Alert>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" block={false} onClick={onClose}>
          {t.templates.cancel}
        </Button>
        <Button type="button" block={false} disabled={busy || !valid} onClick={() => void save()}>
          {t.templates.save}
        </Button>
      </div>
    </PanelFrame>
  );
}
