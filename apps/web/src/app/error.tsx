"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import Link from "next/link";
import { EdgeBands } from "@/components/auth/edge-bands";
import { LostScene } from "@/components/site-decors/lost/lost-scene";
import { Button } from "@/components/ui";
import { fr } from "@/i18n/fr";

const t = fr.errorPage;

/**
 * Erreur inattendue (limite d'erreur de l'application) : page MENAO en français, « Réessayer » et
 * retour à l'accueil. L'erreur est transmise à Sentry (sans données personnelles, règle 11).
 */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <>
      <LostScene
        alone
        title={t.title}
        text={t.text}
        actions={
          <>
            <Button type="button" size="lg" block={false} onClick={reset}>
              {t.retry}
            </Button>
            <Link href="/" className="sd-quiet">
              {t.home}
            </Link>
          </>
        }
      />
      <EdgeBands />
    </>
  );
}
