"use client";

import { Check, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import {
  claimHotContact,
  readAnnouncement,
  releaseHotContact,
} from "@/lib/commercial/team-actions";
import { reachStatus } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";

const t = fr.commercialTeam;

/** « Je m'en occupe », puis la fiche du contact. */
export function ClaimButton({ id }: { id: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-2">
      <Button
        type="button"
        block={false}
        size="sm"
        disabled={pending}
        data-demo-block="save"
        onClick={() =>
          start(async () => {
            setError(null);
            const result = await reachStatus(claimHotContact(id));
            if (result.status === "error") return setError(result.message);
            router.push(`/commercial/contacts-chauds/${id}` as AnyRoute);
          })
        }
        className="self-start"
      >
        {pending ? (
          <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
        ) : (
          <Check aria-hidden="true" className="size-4" />
        )}
        {pending ? t.hot.claiming : t.hot.claim}
      </Button>
      {error && <Alert tone="error">{error}</Alert>}
    </div>
  );
}

/** « Le rendre à l'équipe ». */
export function ReleaseButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      data-demo-block="save"
      onClick={() =>
        start(async () => {
          const result = await reachStatus(releaseHotContact(id));
          if (result.status === "ok") router.push("/commercial/contacts-chauds" as AnyRoute);
        })
      }
      className="self-center text-sm font-semibold text-muted-foreground hover:text-foreground"
    >
      {t.hot.release}
    </button>
  );
}

/** « Lu » sous une annonce. */
export function ReadButton({ id }: { id: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="secondary"
      block={false}
      disabled={pending}
      onClick={() => start(() => readAnnouncement(id))}
    >
      {t.announcements.read}
    </Button>
  );
}
