"use client";

import { Check, Share2 } from "lucide-react";
import { useState } from "react";
import { buttonClasses } from "@/components/ui";
import { fr } from "@/i18n/fr";

const t = fr.pro.publicProfile.board;

/**
 * « Partager ma fiche » (lot 103, ADR 0445) : feuille de partage du téléphone ou de l'ordinateur
 * quand elle existe, sinon le lien est copié.
 */
export function ShareProfileButton({ href }: { href: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        const url = new URL(href, window.location.origin).toString();
        if (navigator.share) {
          await navigator.share({ url }).catch(() => undefined);
          return;
        }
        await navigator.clipboard.writeText(url);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }}
      className={`${buttonClasses({ variant: "secondary", size: "sm", block: false })} gap-2`}
    >
      {copied ? (
        <Check aria-hidden="true" className="size-4" />
      ) : (
        <Share2 aria-hidden="true" className="size-4" />
      )}
      <span aria-live="polite">{copied ? t.shared : t.share}</span>
    </button>
  );
}
