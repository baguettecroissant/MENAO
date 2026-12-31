"use client";

import { MAX_MESSAGE_FILES, uploadBatch } from "@menao/core";
import { useId, useState, type ReactNode } from "react";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { ATTACHMENT_ACCEPT, uploadMessageAttachment } from "@/lib/messages/attachments";

const t = fr.messages;

/**
 * Photos et PDF d'une conversation (F-40, F-491) : 10 au plus par envoi, l'un après l'autre et dans
 * l'ordre. Ce qui n'est pas parti (réseau, surplus) attend ici, avec un bouton pour l'envoyer.
 */
export function useAttachments(
  chantierId: string,
  onDone: () => void,
  accept: string = ATTACHMENT_ACCEPT,
) {
  const inputId = useId();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [left, setLeft] = useState<File[]>([]);
  const [failed, setFailed] = useState(false);
  const busy = progress !== null;

  async function send(files: File[]) {
    const batch = files.slice(0, MAX_MESSAGE_FILES);
    setErrors([]);
    setLeft([]);
    setProgress({ done: 1, total: batch.length });
    const result = await uploadBatch(
      batch,
      (file) => uploadMessageAttachment(chantierId, file),
      (done, total) => setProgress({ done, total }),
    );
    setProgress(null);
    const over = result.stopped === "limit" || result.stopped === "locked";
    const rest = over ? [] : files.slice(MAX_MESSAGE_FILES);
    const known = (status: string | null) =>
      status ? t.attachErrors[status as keyof typeof t.attachErrors] : undefined;
    setErrors([
      ...(result.stopped ? [known(result.stopped) ?? t.attachErrors.failed] : []),
      ...(result.refused === 1 && result.left.length === 0
        ? [known(result.last) ?? t.attachRefused(1)]
        : result.refused > 0
          ? [t.attachRefused(result.refused)]
          : []),
      ...(result.left.length > 0 && !result.stopped ? [t.attachLeft(result.left.length)] : []),
      ...(rest.length > 0 ? [t.attachMax(MAX_MESSAGE_FILES)] : []),
    ]);
    setFailed(result.left.length > 0);
    setLeft([...result.left, ...rest]);
    if (result.added > 0) onDone();
  }

  const input = (
    <input
      id={inputId}
      type="file"
      accept={accept}
      multiple
      disabled={busy}
      className="sr-only"
      onChange={(e) => {
        const files = [...(e.target.files ?? [])];
        e.target.value = "";
        // Ce qui attendait part d'abord : rien n'est écarté.
        if (files.length > 0) void send([...left, ...files]);
      }}
    />
  );
  const status: ReactNode = (
    <>
      {progress && (
        <p role="status" className="text-xs text-muted-foreground">
          {progress.total > 1 ? t.uploadingMany(progress.done, progress.total) : t.uploading}
        </p>
      )}
      {errors.length > 0 && <Alert tone="error">{errors.join(" ")}</Alert>}
      {left.length > 0 && (
        <Button
          type="button"
          variant="secondary"
          size="sm"
          block={false}
          className="self-start"
          onClick={() => void send(left)}
        >
          {failed ? t.attachRetry(left.length) : t.attachRest(left.length)}
        </Button>
      )}
    </>
  );
  return { inputId, input, status, busy };
}
