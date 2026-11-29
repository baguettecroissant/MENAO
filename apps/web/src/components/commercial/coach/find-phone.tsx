"use client";

import { formatFrenchPhone } from "@menao/core";
import { Check, Globe, LoaderCircle, Phone, Search, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { keepFoundPhone } from "@/lib/commercial/coach-actions";
import { invokeFunction } from "@/lib/project/client";
import { createClient } from "@/lib/supabase/client";

const t = fr.commercialCoach.phone;

/**
 * « Trouver le numéro » (F-198, ADR 0398) : absent du fichier des entreprises, le numéro est cherché
 * sur le site de l'entreprise puis vérifié dans la page par MENAO ; le conseiller le garde ou non.
 */
export function FindPhone({ prospectId }: { prospectId: string }) {
  const router = useRouter();
  const [found, setFound] = useState<{ phone: string; url: string } | null>(null);
  const [message, setMessage] = useState<{
    tone: "info" | "error" | "success";
    text: string;
  } | null>(null);
  const [searching, setSearching] = useState(false);
  const [saving, startSaving] = useTransition();

  async function search() {
    setSearching(true);
    setMessage(null);
    setFound(null);
    const result = await invokeFunction<{ status: string; phone?: string; url?: string }>(
      createClient(),
      "commercial-copilot",
      { action: "find_phone", prospectId },
    );
    setSearching(false);
    if (result.status === "ok" && "phone" in result && result.phone && result.url) {
      setFound({ phone: result.phone, url: result.url });
    } else if (result.status === "not_found") {
      setMessage({ tone: "info", text: t.notFound });
    } else {
      setMessage({ tone: "error", text: t.errors[result.status] ?? t.errors.unavailable ?? "" });
    }
  }

  const host = found ? new URL(found.url).hostname.replace(/^www\./, "") : "";

  return (
    <div className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
      <div className="flex items-center gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-[0.75rem] bg-background">
          <Phone aria-hidden="true" className="size-5" />
        </span>
        <span className="flex min-w-0 flex-col">
          <b className="text-[0.90625rem]">{t.title}</b>
          <span className="text-[0.8125rem] text-muted-foreground">{t.missing}</span>
        </span>
      </div>
      {!found && (
        <Button
          type="button"
          disabled={searching}
          onClick={() => void search()}
          data-demo-block="save"
        >
          {searching ? (
            <LoaderCircle aria-hidden="true" className="size-4 animate-spin" />
          ) : (
            <Search aria-hidden="true" className="size-4" />
          )}
          {searching ? t.finding : t.find}
        </Button>
      )}
      {found && (
        <div className="flex flex-col gap-2.5 rounded-card border-2 border-primary p-4">
          <span className="text-xs font-bold tracking-[0.05em] text-primary-strong uppercase">
            {t.found}
          </span>
          <b className="text-2xl tracking-wide tabular-nums">{formatFrenchPhone(found.phone)}</b>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.84375rem] text-label">
            <Globe aria-hidden="true" className="size-4" />
            {t.source(host)}
            <a
              href={found.url}
              target="_blank"
              rel="noreferrer noopener"
              className="font-semibold text-primary-strong hover:underline"
            >
              {t.view}
            </a>
          </span>
          <p className="text-[0.78125rem] text-muted-foreground">{t.check}</p>
          <div className="flex gap-2">
            <Button
              type="button"
              disabled={saving}
              onClick={() =>
                startSaving(async () => {
                  const result = await keepFoundPhone(prospectId, found.phone, found.url);
                  if (result.status === "error") {
                    setMessage({ tone: "error", text: result.message });
                    return;
                  }
                  setFound(null);
                  setMessage({ tone: "success", text: t.kept });
                  router.refresh();
                })
              }
            >
              <Check aria-hidden="true" className="size-4" />
              {t.keep}
            </Button>
            <Button type="button" variant="secondary" block={false} onClick={() => setFound(null)}>
              {t.wrong}
            </Button>
          </div>
        </div>
      )}
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <p className="flex items-start gap-2 text-[0.78125rem] text-muted-foreground">
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        {t.rule}
      </p>
    </div>
  );
}
