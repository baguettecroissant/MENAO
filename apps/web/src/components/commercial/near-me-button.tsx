"use client";

import { LocateFixed, X } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { fr } from "@/i18n/fr";
import { NEAR_ME_COOKIE } from "@/lib/commercial/near-me";

const t = fr.commercialProspects.list.nearMe;

const chip =
  "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold whitespace-nowrap focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

/**
 * « Près de moi » (ADR 0452) : demande la position au téléphone, la garde une heure dans un
 * cookie (arrondie, jamais dans l'adresse), puis recharge la liste triée par distance.
 */
export function NearMeButton({
  active,
  onHref,
  offHref,
}: {
  active: boolean;
  onHref: string;
  offHref: string;
}) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "locating" | "denied">("idle");

  if (active) {
    return (
      <Link href={offHref as Route} className={`${chip} bg-foreground text-background`}>
        <LocateFixed aria-hidden="true" className="size-4" />
        {t.active}
        <X aria-hidden="true" className="size-3.5 opacity-70" />
        <span className="sr-only">{t.off}</span>
      </Link>
    );
  }
  return (
    <>
      <button
        type="button"
        disabled={state === "locating"}
        onClick={() => {
          if (!navigator.geolocation) {
            setState("denied");
            return;
          }
          setState("locating");
          navigator.geolocation.getCurrentPosition(
            ({ coords }) => {
              const value = `${coords.latitude.toFixed(3)},${coords.longitude.toFixed(3)}`;
              document.cookie = `${NEAR_ME_COOKIE}=${value}; Max-Age=3600; Path=/commercial; SameSite=Lax; Secure`;
              setState("idle");
              router.push(onHref as Route);
            },
            () => setState("denied"),
            { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
          );
        }}
        className={`${chip} border border-border bg-surface text-foreground disabled:opacity-60`}
      >
        <LocateFixed aria-hidden="true" className="size-4 text-primary-strong" />
        {state === "locating" ? t.locating : t.label}
      </button>
      {state === "denied" && (
        <p role="status" className="basis-full text-xs text-muted-foreground">
          {t.denied}
        </p>
      )}
    </>
  );
}
