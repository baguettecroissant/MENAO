"use client";

import { LocateFixed, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { fr } from "@/i18n/fr";
import { NEAR_ME_COOKIE } from "@/lib/commercial/near-me";
import type { AnyRoute } from "@/lib/route";

const t = fr.commercialProspects.list.nearMe;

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
      <Link href={offHref as AnyRoute} className="chip" aria-current="page">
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
              router.push(onHref as AnyRoute);
            },
            () => setState("denied"),
            { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
          );
        }}
        className="chip"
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
