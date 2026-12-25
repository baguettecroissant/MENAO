"use client";

import { MAX_UPLOAD_BYTES } from "@menao/core";
import { Check, ImagePlus } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { processUpload } from "@/lib/artisan/actions";
import { resizeImage, uploadRaw } from "@/lib/upload/client";

const t = fr.pro.onboarding.company.logo;
const up = fr.pro.onboarding.upload;
/** Même taille que dans « Mon entreprise » : assez pour un devis imprimé. */
const LOGO_MAX_SIDE = 600;

/**
 * Rappel du logo dans l'éditeur de devis (ADR 0300), tant que l'entreprise n'en a pas. Un seul
 * bouton (F-377) : choisir le fichier l'envoie aussitôt, par le circuit de « Mon entreprise »
 * (ADR 0038).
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

  if (sent) {
    return (
      <p
        role="alert"
        className="flex items-center gap-2 rounded-card border border-success/25 bg-success-soft px-4 py-3 text-sm font-semibold text-success"
      >
        <Check aria-hidden="true" className="size-4" strokeWidth={2.6} />
        {up.status.ok}
      </p>
    );
  }
  return (
    <section
      aria-labelledby="logo-prompt"
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-card border border-primary/25 bg-primary-softer px-3.5 py-3 sm:px-4"
    >
      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-surface text-primary-strong shadow-card">
        <ImagePlus aria-hidden="true" className="size-[1.125rem]" />
      </span>
      <div className="min-w-0 flex-1">
        <h2
          id="logo-prompt"
          className="text-sm leading-tight font-semibold text-pretty sm:text-[0.9375rem]"
        >
          {t.promptTitle}
        </h2>
        <p className="mt-0.5 text-[0.8125rem] text-label max-sm:hidden">{t.promptText}</p>
      </div>
      <Button
        type="button"
        size="sm"
        variant="outline"
        block={false}
        className="max-sm:px-3 max-sm:text-[0.8125rem]"
        disabled={sending}
        title={t.hint}
        onClick={() => input.current?.click()}
      >
        {sending ? up.sending : t.send}
      </Button>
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
      {error && (
        <p role="alert" className="w-full text-[0.8125rem] text-danger">
          {error}
        </p>
      )}
    </section>
  );
}
