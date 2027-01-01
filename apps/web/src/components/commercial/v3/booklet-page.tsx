"use client";

import { Phone } from "lucide-react";
import { useEffect, useRef } from "react";
import { fr } from "@/i18n/fr";
import { openBooklet } from "@/lib/commercial/public-actions";
import { Booklet, type BookletFor } from "./booklet";

const t = fr.advisor.booklet;

/** La présentation chez l'artisan : le livret, et de quoi répondre à son conseiller. */
export function BookletPage({ token, to }: { token: string; to: BookletFor }) {
  const sent = useRef(false);
  // Comptée une fois la page vraiment affichée : l'aperçu d'une messagerie n'ouvre rien.
  useEffect(() => {
    const seen = () => {
      if (sent.current || document.visibilityState !== "visible") return;
      sent.current = true;
      void openBooklet(token).catch(() => undefined);
    };
    seen();
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [token]);
  const first = to.advisor.split(" ")[0] ?? to.advisor;
  return (
    <div className="cx pub">
      <h1 className="sr-only">{t.public.title(to.company)}</h1>
      <Booklet to={to} />
      <p className="muted">{t.public.swipe}</p>
      <div className="g2">
        {to.phone && (
          <a href={`tel:${to.phone}`} className="btn w big">
            <Phone aria-hidden="true" className="i" />
            {t.public.call(first)}
          </a>
        )}
        {to.signup && (
          <a href={to.signup} className="btn p big">
            {t.pages.end.cta(first)}
          </a>
        )}
      </div>
    </div>
  );
}
