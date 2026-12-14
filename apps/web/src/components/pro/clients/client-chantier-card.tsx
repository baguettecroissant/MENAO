"use client";

import type { ArtisanChantierDetail } from "@menao/validation";
import { Building2, Check, Copy, Eye, Mail, Phone, Send, Share2 } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState, useSyncExternalStore, useTransition } from "react";
import { Alert, Button } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { quoteLinkUrl, resendQuoteEmail } from "@/lib/artisan/clients-actions";
import { formatDayTime } from "@/lib/format";
import { SheetSection } from "../sheet";

const t = fr.pro.clients.card;

const noSubscribe = () => () => {};
/** Partage du téléphone (feuille de partage) : connu seulement dans le navigateur. */
const useCanShare = () =>
  useSyncExternalStore(
    noSubscribe,
    () => typeof navigator.share === "function",
    () => false,
  );

/**
 * Carte « Mon client » de la fiche d'un chantier du carnet (F-285, ADR 0480) : le client, le lien
 * personnel du devis (copier, partager, renvoyer par e-mail) et son suivi d'ouverture.
 */
export function ClientChantierCard({
  c,
  example = false,
}: {
  c: ArtisanChantierDetail;
  example?: boolean;
}) {
  const carnet = c.carnet;
  const liens = c.liens;
  const [copied, setCopied] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const canShare = useCanShare();
  const status = c.chantier.status;
  // Lien utile tant que le client a un devis à lire (envoyé, signé ou à revoir).
  const linkOpen =
    liens !== null &&
    !example &&
    ["devis_envoye", "devis_en_revision", "devis_signe", "devis_refuse"].includes(status);
  // « Pas encore ouvert » seulement tant qu'une réponse est attendue : un devis signé sur place
  // (lot 111 D) n'est jamais ouvert par le lien.
  const opened = liens !== null && liens.open_count > 0 && !!liens.last_opened_at;
  const awaitingReply = status === "devis_envoye" || status === "devis_en_revision";
  const canResend = liens !== null && !example && status === "devis_envoye" && !!c.client.email;

  function withLink(use: (url: string) => Promise<void> | void) {
    if (!liens) return;
    setMessage(null);
    start(async () => {
      const r = await quoteLinkUrl(liens.quote_id);
      if (!r.ok) setMessage({ tone: "error", text: r.error ?? fr.errors.generic });
      else await use(r.url);
    });
  }

  const copy = () =>
    withLink(async (url) => {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    });
  const share = () =>
    withLink(async (url) => {
      try {
        await navigator.share({ title: t.shareText(c.chantier.title), url });
      } catch {
        // Partage annulé : rien à dire.
      }
    });
  const resend = () => {
    if (!liens) return;
    setMessage(null);
    start(async () => {
      const r = await resendQuoteEmail(liens.quote_id);
      setMessage(
        r.ok
          ? { tone: "success", text: t.resent }
          : { tone: "error", text: r.error ?? fr.errors.generic },
      );
    });
  };

  return (
    <SheetSection
      id="mon-client"
      title={t.title}
      action={
        carnet && (
          <Link
            href={"/pro/clients" as Route}
            className="text-sm font-semibold text-primary-strong hover:underline"
          >
            {fr.pro.clients.title}
          </Link>
        )
      }
    >
      <div className="flex items-center gap-3">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-strong">
          {carnet?.kind === "pro" ? (
            <Building2 aria-hidden="true" className="size-5" />
          ) : (
            <span className="text-sm font-semibold">
              {(carnet?.display_name ?? "?").slice(0, 1).toUpperCase()}
            </span>
          )}
        </span>
        <span className="flex min-w-0 flex-col">
          <span className="truncate font-semibold">{carnet?.display_name}</span>
          {carnet?.siren && (
            <span className="text-sm text-muted-foreground tabular-nums">
              SIREN {carnet.siren.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3")}
            </span>
          )}
        </span>
      </div>
      {(c.client.phone || c.client.email) && (
        <div className="flex flex-wrap gap-2">
          {c.client.phone && (
            <a
              href={`tel:${c.client.phone}`}
              className="inline-flex min-h-10 items-center gap-2 rounded-pill border border-border px-3.5 text-sm font-semibold hover:bg-background"
            >
              <Phone aria-hidden="true" className="size-4" />
              {t.call}
            </a>
          )}
          {c.client.email && (
            <a
              href={`mailto:${c.client.email}`}
              className="inline-flex min-h-10 items-center gap-2 rounded-pill border border-border px-3.5 text-sm font-semibold hover:bg-background"
            >
              <Mail aria-hidden="true" className="size-4" />
              {t.mail}
            </a>
          )}
        </div>
      )}

      {liens && (
        <div className="flex flex-col gap-3 rounded-[1.25rem] bg-background p-4">
          {(opened || awaitingReply) && (
            <div className="flex items-start gap-2.5">
              <Eye aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <p className="text-sm">
                {opened && liens.last_opened_at ? (
                  <span className="font-semibold">
                    {t.opened(liens.open_count, formatDayTime(liens.last_opened_at))}
                  </span>
                ) : (
                  <span className="text-muted-foreground">{t.notOpened}</span>
                )}
              </p>
            </div>
          )}
          {linkOpen && (
            <>
              <p className="text-[0.8125rem] text-muted-foreground">{t.linkHint}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  block={false}
                  disabled={pending}
                  onClick={copy}
                >
                  {copied ? (
                    <Check aria-hidden="true" className="size-4" />
                  ) : (
                    <Copy aria-hidden="true" className="size-4" />
                  )}
                  {copied ? t.copied : t.copy}
                </Button>
                {canShare && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    block={false}
                    disabled={pending}
                    onClick={share}
                  >
                    <Share2 aria-hidden="true" className="size-4" />
                    {t.share}
                  </Button>
                )}
                {canResend && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    block={false}
                    disabled={pending}
                    onClick={resend}
                  >
                    <Send aria-hidden="true" className="size-4" />
                    {t.resend}
                  </Button>
                )}
              </div>
              {!c.client.email && (
                <p className="text-[0.8125rem] text-muted-foreground">{t.noEmail}</p>
              )}
            </>
          )}
        </div>
      )}
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
    </SheetSection>
  );
}
