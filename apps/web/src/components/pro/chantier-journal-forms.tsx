"use client";

import { Camera, ImagePlus, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useActionState, useCallback, useEffect, useId, useState } from "react";
import { DictationButton, type DictationState } from "@/components/project/dictation-button";
import { Alert, Button, FieldError, Hint, buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { addChantierMessage } from "@/lib/artisan/chantier-actions";
import { selectChantierPhotos, uploadChantierPhoto } from "@/lib/artisan/chantier-photos";
import { initialFormState } from "@/lib/auth/form";
import { PHOTO_ACCEPT } from "@/lib/project/photos";
import { useActionSuccess } from "@/lib/use-action-success";
import { QUICK_ICON, QUICK_TILE } from "./sheet";

const t = fr.pro.followUp;

/**
 * « Ajouter une photo » (F-22, plusieurs à la fois) : photos réduites dans le navigateur, envoyées
 * une à une à process-upload, puis le journal est rafraîchi.
 */
export function PhotoUpload({
  chantierId,
  label = t.addPhoto,
  variant = "button",
  purpose = "chantier_photo",
}: {
  chantierId: string;
  label?: string;
  /** Photo du fil (F-22) ou de la visite (F-270). */
  purpose?: "chantier_photo" | "visit_photo";
  /**
   * Bouton à contour, lien (tiroir de fin de chantier), rond à côté du champ des nouvelles, ou gros
   * bouton en tête de la fiche (F-454) : leur compte rendu s'affiche alors en bas de l'écran.
   */
  variant?: "button" | "link" | "round" | "tile";
}) {
  const id = useId();
  const router = useRouter();
  // Messages propres aux photos de la visite (F-270), lus ici : une page serveur ne peut pas passer
  // de fonction à ce composant.
  const visit = purpose === "visit_photo" ? fr.pro.appointment : null;
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function send(files: File[]) {
    const { accepted, tooLarge, tooMany } = selectChantierPhotos(files);
    const problems = tooLarge.map(t.photoErrors.tooLarge);
    if (tooMany) problems.push(t.photoErrors.tooMany);
    setNotice(null);
    let added = 0;
    let failed = 0;
    for (const [i, file] of accepted.entries()) {
      setProgress({ done: i + 1, total: accepted.length });
      const status = await uploadChantierPhoto(chantierId, file, purpose);
      if (status === "ok") {
        added += 1;
      } else if (status === "limit" || status === "rate_limited") {
        problems.push(status === "limit" && visit ? visit.visitPhotosLimit : t.photoErrors[status]);
        break;
      } else {
        failed += 1;
      }
    }
    setProgress(null);
    if (failed) problems.push(t.photoErrors.failed(failed));
    const lines = [
      ...(added ? [(visit?.visitPhotosAdded ?? t.photosAdded)(added)] : []),
      ...problems,
    ];
    if (lines.length) {
      setNotice({ tone: problems.length ? "error" : "success", text: lines.join(" ") });
    }
    if (added) router.refresh();
  }
  // Compte rendu posé en bas de l'écran : il s'efface seul ; une erreur reste le temps d'être lue.
  useEffect(() => {
    if (!notice || (variant !== "round" && variant !== "tile")) return;
    const timer = window.setTimeout(() => setNotice(null), notice.tone === "error" ? 9000 : 4000);
    return () => window.clearTimeout(timer);
  }, [notice, variant]);

  const icon = variant === "round" || variant === "tile";
  const busy = progress !== null;
  return (
    <div className={`flex flex-col gap-2 ${variant === "link" ? "items-center" : ""}`}>
      <label
        htmlFor={id}
        title={variant === "round" ? label : undefined}
        className={`${
          variant === "link"
            ? "inline-flex min-h-touch items-center gap-2 rounded-md px-2 text-sm font-medium text-primary-strong hover:underline"
            : variant === "round"
              ? "grid size-12 place-items-center rounded-full bg-primary-soft text-ink transition-colors hover:bg-primary hover:text-primary-foreground"
              : variant === "tile"
                ? `${QUICK_TILE} rounded-[1.125rem]`
                : buttonClasses({ variant: "outline" })
        } cursor-pointer has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 has-[:focus-visible]:ring-4 has-[:focus-visible]:ring-primary/20`}
      >
        {variant === "tile" ? (
          <>
            <span className={QUICK_ICON}>
              {busy ? (
                <LoaderCircle aria-hidden="true" className="size-6 animate-spin" />
              ) : (
                <Camera aria-hidden="true" className="size-6" />
              )}
            </span>
            {label}
          </>
        ) : variant === "round" ? (
          <>
            {busy ? (
              <LoaderCircle aria-hidden="true" className="size-5 animate-spin" />
            ) : (
              <Camera aria-hidden="true" className="size-5" />
            )}
            <span className="sr-only">{label}</span>
          </>
        ) : (
          <>
            {label}
            <ImagePlus aria-hidden="true" className="size-4" />
          </>
        )}
        <input
          id={id}
          type="file"
          accept={PHOTO_ACCEPT}
          multiple
          disabled={progress !== null}
          className="sr-only"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            if (files.length) void send(files);
          }}
        />
      </label>
      {variant === "button" && <Hint>{t.photosHint}</Hint>}
      {(progress || notice) && (
        <div
          className={
            icon
              ? "fixed inset-x-4 bottom-[calc(5.75rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md rounded-2xl bg-surface shadow-raised lg:bottom-6"
              : "contents"
          }
        >
          {progress && (
            <p
              role="status"
              className={`text-sm text-muted-foreground ${icon ? "px-4 py-3 text-center" : ""}`}
            >
              {t.uploading(progress.done, progress.total)}
            </p>
          )}
          {notice && <Alert tone={notice.tone}>{notice.text}</Alert>}
        </div>
      )}
    </div>
  );
}

/**
 * « Donner des nouvelles » (F-454) : écrire ou dicter une nouvelle, ajouter des photos, sans rien
 * ouvrir. Une nouvelle dictée s'écrit dans le champ : l'artisan la relit, puis la publie.
 */
export function JournalComposer({ chantierId }: { chantierId: string }) {
  const [text, setText] = useState("");
  const [mic, setMic] = useState<DictationState>("idle");
  const [micError, setMicError] = useState<string | null>(null);
  const [state, formAction, pending] = useActionState(
    addChantierMessage.bind(null, chantierId),
    initialFormState,
  );
  const clear = useCallback(() => setText(""), []);
  useActionSuccess(state, clear);
  const error = state.fieldErrors?.message?.[0] ?? state.error ?? micError;
  const ready = text.trim().length > 0;
  return (
    <form action={formAction} className="flex flex-col gap-2.5" noValidate>
      <div className="flex items-end gap-2.5">
        <div className="flex min-h-12 min-w-0 flex-1 items-end rounded-[1.5rem] border border-border bg-input transition-colors focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15">
          <textarea
            name="message"
            rows={1}
            maxLength={2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={t.messagePlaceholder}
            aria-label={t.messageLabel}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "chantier-message-error" : undefined}
            hidden={mic !== "idle"}
            className="field-sizing-content max-h-48 min-h-[2.875rem] min-w-0 flex-1 resize-none bg-transparent py-[0.6875rem] pr-1 pl-4.5 text-base placeholder:text-muted-foreground focus:outline-none"
          />
          <span className="ml-auto flex min-h-[2.875rem] items-center pr-1">
            <DictationButton
              look="field"
              labels={t.dictation}
              onError={setMicError}
              onStateChange={setMic}
              onText={(said) => setText((v) => (v.trim() ? `${v.trim()} ${said}` : said))}
            />
          </span>
        </div>
        <PhotoUpload chantierId={chantierId} variant="round" />
      </div>
      {error && <FieldError id="chantier-message-error">{error}</FieldError>}
      {state.success && !ready && <Alert tone="success">{state.success}</Alert>}
      {ready && mic === "idle" && (
        <Button type="submit" disabled={pending}>
          {t.messageSubmit}
        </Button>
      )}
    </form>
  );
}
