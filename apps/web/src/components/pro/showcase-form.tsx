"use client";

import {
  appendDictation,
  SHOWCASE_BODY_MAX,
  SHOWCASE_TITLE_MAX,
  showcaseError,
  showcaseMessage,
  showcasePhotos,
  showcaseTitle,
} from "@menao/core";
import { Check, ImageOff } from "lucide-react";
import { useId, useState, type FormEvent } from "react";
import { Drawer, DrawerFooter } from "@/components/drawer";
import { ShowcaseImage } from "@/components/objects/before-after";
import { DictationButton } from "@/components/project/dictation-button";
import { Alert, Button, CheckboxField, Field, focusRing, inputClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { askShowcase, type ShownPhoto } from "@/lib/chantier/showcase";
import { formatDayMonth } from "@/lib/format";
import { createClient } from "@/lib/supabase/client";

const t = fr.showcase;
const DICTATION = { ...fr.pro.notes.dictation, ...t.dictation };
const LABEL = "text-sm font-medium text-foreground in-[.app-nette]:font-semibold";

/** Choisir les deux photos, dire ce qui a été fait, et demander son accord au client (F-490). */
export function ShowcaseForm({
  chantierId,
  chantierTitle,
  client,
  declares,
  photos,
  onClose,
  onDone,
}: {
  chantierId: string;
  chantierTitle: string;
  client: string | null;
  /** Client du carnet, sans espace MENAO : l'artisan certifie son accord. */
  declares: boolean;
  photos: ShownPhoto[];
  onClose: () => void;
  onDone: () => Promise<unknown>;
}) {
  const [supabase] = useState(createClient);
  const ids = useId();
  const [start] = useState(() => showcasePhotos(photos));
  const [before, setBefore] = useState(start.before);
  const [after, setAfter] = useState(start.after);
  const [title, setTitle] = useState(() => showcaseTitle(chantierTitle));
  const [body, setBody] = useState("");
  const [message, setMessage] = useState(() => showcaseMessage(client));
  const [agreed, setAgreed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const urlOf = (path: string | null) => photos.find((p) => p.path === path)?.url ?? null;
  const afterUrl = urlOf(after);

  async function send(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const wrong = showcaseError({ title, body, before, after, declares, agreed });
    if (wrong || !after) return setError(t.errors[wrong ?? "photo"]);
    if (!declares && !message.trim()) return setError(t.errors.message);
    setSaving(true);
    setError(null);
    const failure = await askShowcase(supabase, {
      chantierId,
      title,
      body,
      before,
      after,
      message,
      agreed: declares,
    }).catch(() => ({ message: null }));
    if (failure?.message) {
      setSaving(false);
      return setError(failure.message);
    }
    // Copie des photos interrompue : la demande existe, la ligne propose de réessayer.
    await onDone();
    onClose();
  }

  const strip = (
    label: string,
    chosen: string | null,
    other: string | null,
    choose: (path: string | null) => void,
    none = false,
  ) => (
    <fieldset className="flex min-w-0 flex-col gap-2">
      <legend className={`${LABEL} mb-2`}>{label}</legend>
      <div className="-mx-5 flex gap-2.5 overflow-x-auto px-5 pt-1 pb-2 sm:-mx-6 sm:px-6">
        {none && (
          <button
            type="button"
            aria-pressed={chosen === null}
            onClick={() => choose(null)}
            className={`flex size-24 shrink-0 flex-col items-center justify-center gap-1 rounded-xl border-2 text-center text-xs font-semibold text-label ${chosen === null ? "border-primary bg-primary-softer" : "border-dashed border-border-strong"} ${focusRing}`}
          >
            <ImageOff aria-hidden="true" className="size-5" />
            {t.noBefore}
          </button>
        )}
        {start.all.map((photo, i) => (
          <button
            key={photo.path}
            type="button"
            disabled={photo.path === other}
            aria-pressed={photo.path === chosen}
            aria-label={t.photo(i + 1, formatDayMonth(photo.at))}
            onClick={() => choose(photo.path)}
            className={`relative size-24 shrink-0 overflow-hidden rounded-xl border-2 disabled:opacity-35 ${photo.path === chosen ? "border-primary" : "border-transparent"} ${focusRing}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire */}
            <img src={photo.url} alt="" className="size-full object-cover" />
            <span className="absolute inset-x-0 bottom-0 bg-[#0b1230]/60 py-0.5 text-center text-[0.6875rem] font-medium text-white">
              {formatDayMonth(photo.at)}
            </span>
            {photo.path === chosen && (
              <span className="absolute top-1 right-1 grid size-6 place-items-center rounded-full bg-primary text-white">
                <Check aria-hidden="true" className="size-4" strokeWidth={3} />
              </span>
            )}
          </button>
        ))}
      </div>
    </fieldset>
  );

  return (
    <Drawer
      open
      onClose={onClose}
      title={t.formTitle}
      backLabel={fr.appShell.close}
      side="wide"
      keepText
    >
      <form onSubmit={(e) => void send(e)} className="flex flex-1 flex-col gap-5">
        {afterUrl && (
          <ShowcaseImage before={urlOf(before)} after={afterUrl} title={title || t.fold} />
        )}
        {strip(t.before, before, after, setBefore, true)}
        {strip(t.after, after, before, setAfter)}
        <Field
          label={t.titleLabel}
          name={`${ids}titre`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={SHOWCASE_TITLE_MAX}
          autoComplete="off"
        />
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={`${ids}texte`} className={LABEL}>
              {t.bodyLabel}
            </label>
            <DictationButton
              look="field"
              labels={DICTATION}
              onError={setError}
              onText={(said) =>
                setBody((v) => appendDictation(v, said).slice(0, SHOWCASE_BODY_MAX))
              }
            />
          </div>
          <textarea
            id={`${ids}texte`}
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={t.bodyHint}
            maxLength={SHOWCASE_BODY_MAX}
            className={`${inputClasses} py-3 leading-relaxed`}
          />
        </div>
        {declares ? (
          <CheckboxField
            name={`${ids}accord`}
            checked={agreed}
            onChange={(e) => setAgreed(e.target.checked)}
          >
            {t.declare}
          </CheckboxField>
        ) : (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${ids}message`} className={LABEL}>
              {t.messageLabel(client)}
            </label>
            <textarea
              id={`${ids}message`}
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={1000}
              className={`${inputClasses} py-3 leading-relaxed`}
            />
          </div>
        )}
        {error && <Alert tone="error">{error}</Alert>}
        <DrawerFooter>
          <Button type="submit" size="lg" disabled={saving}>
            {saving ? t.sending : declares ? t.publish : t.ask}
          </Button>
        </DrawerFooter>
      </form>
    </Drawer>
  );
}
