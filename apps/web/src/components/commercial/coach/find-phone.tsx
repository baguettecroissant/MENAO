"use client";

import { formatFrenchPhone, sireneDisplayName } from "@menao/core";
import { Check, ExternalLink, Globe, LoaderCircle, Phone, Search, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { keepFoundPhone } from "@/lib/commercial/coach-actions";
import { invokeFunction } from "@/lib/project/client";
import { createClient } from "@/lib/supabase/client";
import { reachStatus } from "@/lib/reach-server";

const t = fr.commercialCoach.phone;

/**
 * « Trouver le numéro » (F-198, ADR 0398 ; recherche élargie, ADR 0510) : absent du fichier des
 * entreprises, le numéro est cherché sur le web (site, fiche Google, Pages Jaunes…) puis relu dans
 * la page par MENAO ; le conseiller le garde ou non. Rien de fiable : recherche Google ou Pages
 * Jaunes préremplie, en un toucher.
 */
export function FindPhone({
  prospectId,
  name,
  commune,
}: {
  prospectId: string;
  name: string;
  commune: string | null;
}) {
  const router = useRouter();
  const [found, setFound] = useState<{ phone: string; url: string; verified: boolean } | null>(
    null,
  );
  const [notFound, setNotFound] = useState(false);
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
    setNotFound(false);
    const result = await invokeFunction<{
      status: string;
      phone?: string;
      url?: string;
      verified?: boolean;
    }>(createClient(), "commercial-copilot", { action: "find_phone", prospectId });
    setSearching(false);
    if (result.status === "ok" && "phone" in result && result.phone && result.url) {
      setFound({ phone: result.phone, url: result.url, verified: result.verified !== false });
    } else if (result.status === "not_found") {
      setNotFound(true);
      setMessage({ tone: "info", text: t.notFound });
    } else {
      setMessage({ tone: "error", text: t.errors[result.status] ?? t.errors.unavailable ?? "" });
    }
  }

  const host = found ? new URL(found.url).hostname.replace(/^www\./, "") : "";
  const words = [sireneDisplayName(name), sireneDisplayName(commune)].filter(Boolean).join(" ");
  const searches = [
    {
      label: t.searchGoogle,
      href: `https://www.google.com/search?q=${encodeURIComponent(`${words} téléphone`)}`,
    },
    {
      label: t.searchPagesJaunes,
      href: `https://www.pagesjaunes.fr/annuaire/chercherlespros?quoiqui=${encodeURIComponent(
        sireneDisplayName(name),
      )}&ou=${encodeURIComponent(sireneDisplayName(commune))}`,
    },
  ];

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
            {found.verified ? t.found : t.foundUnchecked}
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
          <p className="text-[0.78125rem] text-muted-foreground">
            {found.verified ? t.check : t.checkUnchecked}
          </p>
          <div className="flex gap-2">
            <Button
              type="button"
              disabled={saving}
              onClick={() =>
                startSaving(async () => {
                  const result = await reachStatus(
                    keepFoundPhone(prospectId, found.phone, found.url),
                  );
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
      {notFound && (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-bold tracking-[0.05em] text-label uppercase">
            {t.searchYourself}
          </span>
          <div className="flex flex-wrap gap-2">
            {searches.map((s) => (
              <a
                key={s.label}
                href={s.href}
                target="_blank"
                rel="noreferrer noopener"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-border bg-surface px-4 text-sm font-semibold text-primary-strong hover:bg-primary-softer"
              >
                <ExternalLink aria-hidden="true" className="size-4" />
                {s.label}
              </a>
            ))}
          </div>
        </div>
      )}
      <p className="flex items-start gap-2 text-[0.78125rem] text-muted-foreground">
        <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        {t.rule}
      </p>
    </div>
  );
}
