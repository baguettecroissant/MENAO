"use client";

import { MAX_UPLOAD_BYTES } from "@menao/core";
import { Image as ImageIcon } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { fr } from "@/i18n/fr";
import { processUpload } from "@/lib/artisan/actions";
import { resizeImage, uploadRaw } from "@/lib/upload/client";
import { FoldLine, FoldRow } from "./fold";

const t = fr.pro.onboarding.company.logo;
const up = fr.pro.onboarding.upload;
/** Même taille que dans « Mon entreprise » : assez pour un devis imprimé. */
const LOGO_MAX_SIDE = 600;

/**
 * Rappel du logo dans l'éditeur de devis (ADR 0300 ; en une ligne depuis F-454), tant que
 * l'entreprise n'en a pas : choisir le fichier l'envoie aussitôt, par le circuit de « Mon
 * entreprise » (ADR 0038).
 */
export function LogoPrompt({ userId, onSent }: { userId: string; onSent: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [sending, startSending] = useTransition();

  function send(file: File) {
    setError(null);
    if (file.size > MAX_UPLOAD_BYTES) return setError(up.fileTooLarge);
    startSending(async () => {
      // Seul un JPEG reste un JPEG : le reste garde sa transparence.
      const type = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
      const image = await resizeImage(file, LOGO_MAX_SIDE, { type }).catch(() => null);
      if (!image) return setError(up.status.invalid_type);
      const path = await uploadRaw(userId, image);
      if (!path) return setError(up.uploadFailed);
      const data = new FormData();
      data.set("purpose", "logo");
      data.set("path", path);
      const result = await processUpload({}, data);
      if (result.error) return setError(result.error);
      setSent(true);
      onSent();
    });
  }

  if (sent) return <FoldLine icon={ImageIcon} title={t.rowTitle} detail={up.status.ok} />;
  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        accept="image/png,image/jpeg,image/webp"
        aria-label={t.file}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Le même fichier peut être choisi de nouveau après une erreur.
          event.target.value = "";
          if (file) send(file);
        }}
      />
      <FoldRow
        icon={ImageIcon}
        title={t.rowTitle}
        detail={
          error ? (
            <span role="alert" className="text-danger">
              {error}
            </span>
          ) : sending ? (
            up.sending
          ) : (
            t.rowMissing
          )
        }
        onClick={() => {
          if (!sending) input.current?.click();
        }}
      />
    </>
  );
}
