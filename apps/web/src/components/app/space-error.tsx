"use client";

import * as Sentry from "@sentry/nextjs";
import { catchError } from "next/error";
import { useEffect } from "react";
import { RealObject } from "@/components/objects/objects";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";

const t = fr.errorPage;

/**
 * Erreur d'un écran d'un espace connecté (F-491), souvent un réseau coupé : le menu reste en place
 * et « Réessayer » relit la page. L'erreur est transmise à Sentry (sans données personnelles).
 */
export function SpaceError({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <div
      role="alert"
      className="flex flex-1 flex-col items-center justify-center gap-4 px-4 py-16 text-center"
    >
      <RealObject name="carnet" className="size-28" />
      <h1 className="text-[1.75rem] leading-tight sm:text-[2rem]">{t.title}</h1>
      <p className="max-w-md text-[0.9375rem] text-label">{t.spaceText}</p>
      <Button type="button" block={false} onClick={retry}>
        {t.retry}
      </Button>
    </div>
  );
}

/**
 * La même garde autour d'un écran affiché par le navigateur (`ScreenSwitch`) : il est hors de la
 * page du serveur, `error.tsx` ne le couvre pas. Redirections et pages absentes passent.
 */
export const ScreenGuard = catchError((_: Record<string, unknown>, { error, retry }) => (
  <SpaceError error={error} retry={retry} />
));
