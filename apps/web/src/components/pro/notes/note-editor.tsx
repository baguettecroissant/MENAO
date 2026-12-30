"use client";

import {
  appendDictation,
  ARTISAN_NOTE_MAX_LENGTH,
  type ArtisanNote,
  type ArtisanNoteLink,
} from "@menao/core";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, FolderInput, HardHat, UserRound, X } from "lucide-react";
import { useEffect, useId, useImperativeHandle, useRef, useState, type Ref } from "react";
import { useProSpace } from "@/components/pro/app/space-context";
import { DictationButton, type DictationState } from "@/components/project/dictation-button";
import { Alert, Button, focusRing } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { notesKey, pickNotePhotos, saveNote } from "@/lib/artisan/notes-data";
import { PHOTO_ACCEPT } from "@/lib/project/photos";
import { createClient } from "@/lib/supabase/client";
import { NoteLinkPicker } from "./note-link-picker";

const t = fr.pro.notes;
const TOOL = `inline-flex h-11 items-center gap-2 rounded-full bg-background px-3.5 text-[0.9375rem] font-semibold text-foreground transition-colors hover:bg-border has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/20 ${focusRing}`;

/** Brouillon d'une note pas encore gardée : il survit à un changement de page. */
const DRAFT_KEY = "menao:note";
const readDraft = (): string => {
  try {
    return window.sessionStorage.getItem(DRAFT_KEY) ?? "";
  } catch {
    return "";
  }
};
const writeDraft = (text: string) => {
  try {
    if (text) window.sessionStorage.setItem(DRAFT_KEY, text);
    else window.sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    // Stockage refusé par le navigateur : la note reste dans la page.
  }
};

/** `leave` : fermer en gardant ce qui a changé ; faux si l'enregistrement n'est pas passé. */
export type NoteEditorHandle = { focus(): void; leave(): Promise<boolean> };

type NewPhoto = { file: File; url: string };

/**
 * Écrire une note (F-481) : le clavier, la dictée, des photos, et avec quoi la ranger. Sert à la
 * nouvelle note de la page et à celle qu'on rouvre dans le tiroir.
 */
export function NoteEditor({
  note = null,
  urls = {},
  defaultLink = null,
  keepDraft = false,
  onSaved,
  onPhoto,
  ref,
}: {
  note?: ArtisanNote | null;
  urls?: Record<string, string>;
  /** Depuis une fiche : la note est déjà rangée avec ce chantier ou ce client. */
  defaultLink?: ArtisanNoteLink | null;
  keepDraft?: boolean;
  onSaved?: () => void;
  /** Voir une photo en grand. */
  onPhoto?: (urls: string[], at: number) => void;
  ref?: Ref<NoteEditorHandle>;
}) {
  const id = useId();
  const { artisanId } = useProSpace();
  const queryClient = useQueryClient();
  const [supabase] = useState(createClient);
  const field = useRef<HTMLTextAreaElement>(null);
  // Une première partie enregistrée (photos refusées) : la suite corrige la même note.
  const [savedId, setSavedId] = useState(note?.id ?? null);
  const [text, setText] = useState(note?.text ?? "");
  const [link, setLink] = useState<ArtisanNoteLink | null>(note?.link ?? defaultLink);
  const [added, setAdded] = useState<NewPhoto[]>([]);
  const [removed, setRemoved] = useState<string[]>([]);
  const [picking, setPicking] = useState(false);
  const [mic, setMic] = useState<DictationState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!keepDraft) return;
    const draft = readDraft();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- brouillon lu une fois dans le navigateur
    if (draft) setText((current) => current || draft);
  }, [keepDraft]);
  const write = (next: string) => {
    setText(next);
    if (keepDraft) writeDraft(next);
  };

  const kept = (note?.photos ?? []).filter((p) => !removed.includes(p.id));
  const photos = [
    ...kept.map((p) => ({
      key: p.id,
      url: urls[p.path] ?? null,
      drop: () => setRemoved((r) => [...r, p.id]),
    })),
    ...added.map((p) => ({
      key: p.url,
      url: p.url,
      drop: () => {
        URL.revokeObjectURL(p.url);
        setAdded((list) => list.filter((x) => x.url !== p.url));
      },
    })),
  ];
  const filled = text.trim() !== "" || photos.length > 0;
  const dirty =
    text.trim() !== (note?.text ?? "").trim() ||
    link?.id !== (note?.link ?? defaultLink)?.id ||
    added.length > 0 ||
    removed.length > 0;

  async function save(): Promise<boolean> {
    setSaving(true);
    setError(null);
    let saved;
    try {
      saved = await saveNote(supabase, {
        id: savedId,
        text,
        link,
        added: added.map((p) => p.file),
        removed,
      });
    } catch {
      saved = { id: savedId, failed: added.map((p) => p.file), error: fr.errors.generic };
    }
    const left = added.filter((p) => saved.failed.includes(p.file));
    for (const p of added) if (!left.includes(p)) URL.revokeObjectURL(p.url);
    if (!saved.error || saved.id !== savedId) {
      await queryClient.invalidateQueries({ queryKey: notesKey(artisanId) });
    }
    setSaving(false);
    setAdded(left);
    if (saved.error) {
      setSavedId(saved.id);
      setError(saved.error);
      return false;
    }
    if (keepDraft) writeDraft("");
    if (!note) {
      setSavedId(null);
      setText("");
      setLink(defaultLink);
    }
    setRemoved([]);
    onSaved?.();
    return true;
  }

  useImperativeHandle(ref, () => ({
    focus: () => field.current?.focus(),
    leave: async () => (dirty && filled ? save() : true),
  }));

  const LinkIcon = link?.kind === "client" ? UserRound : HardHat;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (filled && !saving) void save();
      }}
      noValidate
    >
      <label htmlFor={`${id}-texte`} className="sr-only">
        {t.fieldLabel}
      </label>
      <textarea
        ref={field}
        id={`${id}-texte`}
        rows={note ? 6 : 2}
        maxLength={ARTISAN_NOTE_MAX_LENGTH}
        value={text}
        onChange={(e) => write(e.target.value)}
        placeholder={t.placeholder}
        className="field-sizing-content max-h-[60dvh] min-h-14 w-full resize-none bg-transparent text-[1.0625rem] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground"
      />

      {photos.length > 0 && (
        <ul className="flex flex-wrap gap-2.5">
          {photos.map((p, at) => (
            <li key={p.key} className="relative">
              <button
                type="button"
                onClick={() =>
                  onPhoto?.(
                    photos.flatMap((x) => (x.url ? [x.url] : [])),
                    at,
                  )
                }
                aria-label={t.seePhoto(at + 1)}
                className={`block rounded-xl ${focusRing}`}
              >
                {p.url ? (
                  // eslint-disable-next-line @next/next/no-img-element -- URL signée temporaire, sans optimisation payante (règle 13)
                  <img src={p.url} alt="" className="size-24 rounded-xl object-cover" />
                ) : (
                  <span className="block size-24 rounded-xl bg-background" />
                )}
              </button>
              <button
                type="button"
                onClick={p.drop}
                aria-label={t.removePhoto(at + 1)}
                className={`absolute -top-2 -right-2 grid size-8 place-items-center rounded-full border border-border bg-surface shadow-card ${focusRing}`}
              >
                <X aria-hidden="true" className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {link && (
        <span className="inline-flex max-w-full items-center gap-2 self-start rounded-full bg-primary-soft py-1 pr-1 pl-3.5 text-[0.9375rem] font-semibold text-ink">
          <LinkIcon aria-hidden="true" className="size-4 shrink-0" />
          <span className="truncate">{[link.title, link.detail].filter(Boolean).join(", ")}</span>
          <button
            type="button"
            onClick={() => setLink(null)}
            aria-label={t.unlink}
            className={`grid size-9 shrink-0 place-items-center rounded-full hover:bg-surface ${focusRing}`}
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        </span>
      )}
      {error && <Alert tone="error">{error}</Alert>}

      <div className="flex flex-wrap items-center gap-2">
        <DictationButton
          look="field"
          labels={t.dictation}
          onError={setError}
          onStateChange={setMic}
          onText={(said) => write(appendDictation(text, said))}
        />
        {mic === "idle" && (
          <>
            <label className={`${TOOL} cursor-pointer`}>
              <Camera aria-hidden="true" className="size-5" />
              {t.photo}
              <input
                type="file"
                accept={PHOTO_ACCEPT}
                multiple
                className="sr-only"
                onChange={(e) => {
                  const picked = pickNotePhotos(Array.from(e.target.files ?? []), photos.length);
                  e.target.value = "";
                  setError(picked.error || null);
                  setAdded((list) => [
                    ...list,
                    ...picked.files.map((file) => ({ file, url: URL.createObjectURL(file) })),
                  ]);
                }}
              />
            </label>
            <button type="button" onClick={() => setPicking(true)} className={TOOL}>
              <FolderInput aria-hidden="true" className="size-5" />
              {link ? t.linkChange : t.link}
            </button>
            {(filled || note) && (
              <Button
                type="submit"
                block={false}
                disabled={!filled || saving || (note !== null && !dirty)}
                className="ml-auto max-sm:w-full"
              >
                {saving ? t.saving : t.save}
              </Button>
            )}
          </>
        )}
      </div>
      {picking && (
        <NoteLinkPicker
          current={link}
          onClose={() => setPicking(false)}
          onPick={(next) => {
            setLink(next);
            setPicking(false);
          }}
        />
      )}
    </form>
  );
}
