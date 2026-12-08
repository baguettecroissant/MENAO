"use client";

import { whatsAppShareUrl } from "@menao/core";
import {
  Check,
  ChevronRight,
  Copy,
  MessageCircle,
  MessageSquare,
  Printer,
  QrCode,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { QrSvg } from "@/components/pro/share-card";
import { fr } from "@/i18n/fr";
import type { QrData } from "@/lib/qr";

const t = fr.commercialSpace.code;
const hub = fr.commercialField.hub;

const sheetAction =
  "flex min-h-[4.25rem] flex-col items-center justify-center gap-1.5 rounded-2xl border border-border bg-surface px-2 text-sm font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

/** Feuille du bas sur téléphone, fenêtre centrée sur ordinateur. */
function Sheet({
  id,
  title,
  dialog,
  children,
}: {
  id: string;
  title: string;
  dialog: React.RefObject<HTMLDialogElement | null>;
  children: ReactNode;
}) {
  return (
    <dialog
      ref={dialog}
      aria-labelledby={id}
      onClick={(event) => {
        if (event.target === event.currentTarget) event.currentTarget.close();
      }}
      className="mx-auto mt-auto mb-0 w-full max-w-none rounded-t-[1.75rem] bg-surface p-0 text-foreground backdrop:bg-foreground/50 sm:m-auto sm:w-[min(92vw,28rem)] sm:rounded-hero"
    >
      <div className="flex flex-col gap-4 px-5 pt-3 pb-[calc(1.5rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-4">
        <span aria-hidden="true" className="mx-auto h-1.5 w-10 rounded-full bg-border sm:hidden" />
        <div className="flex items-center justify-between gap-3">
          <h2 id={id} className="text-xl font-semibold tracking-tight">
            {title}
          </h2>
          <button
            type="button"
            aria-label={t.close}
            onClick={() => dialog.current?.close()}
            className="flex size-10 items-center justify-center rounded-full bg-background hover:bg-border focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none"
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

function Choice({
  icon: Icon,
  title,
  hint,
  onClick,
}: {
  icon: LucideIcon;
  title: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-3.5 rounded-[1.25rem] border border-border bg-surface p-4 text-left focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none"
    >
      <span className="flex size-[3.25rem] shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary-strong">
        <Icon aria-hidden="true" className="size-6" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <b className="text-[1.0625rem] leading-snug">{title}</b>
        <span className="text-[0.84375rem] text-muted-foreground">{hint}</span>
      </span>
      <ChevronRight aria-hidden="true" className="size-5 shrink-0 text-muted-foreground" />
    </button>
  );
}

/**
 * « Inscrire un artisan » (ADR 0452, une seule feuille depuis le lot 106, ADR 0453) : « Mon QR code
 * et mon lien » ouvre le QR code à scanner, le code, le lien et ses trois envois (copier,
 * WhatsApp, SMS), puis les cartes et le mémo à imprimer.
 */
export function ShareSheets({ code, link, qr }: { code: string; link: string; qr: QrData }) {
  const sheet = useRef<HTMLDialogElement>(null);
  const [copied, setCopied] = useState(false);
  const message = t.whatsappMessage(link);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Copie refusée par le navigateur : le lien reste sélectionnable.
    }
  }

  return (
    <>
      <Choice
        icon={QrCode}
        title={hub.choices.share.title}
        hint={hub.choices.share.hint}
        onClick={() => sheet.current?.showModal()}
      />

      <Sheet id="feuille-partage" title={hub.choices.share.title} dialog={sheet}>
        <div className="flex flex-col items-center gap-3 text-center">
          <QrSvg qr={qr} label={t.qrAlt} className="aspect-square w-full max-w-[16rem]" />
          <p className="font-display text-[2rem] leading-none font-extrabold tracking-[0.06em] break-all">
            {code}
          </p>
          <p className="text-sm text-muted-foreground">{t.fullscreenHint}</p>
        </div>
        <p className="rounded-input bg-background px-3 py-2.5 text-center text-sm break-all select-all">
          {link}
        </p>
        <div className="grid grid-cols-3 gap-2">
          <button type="button" onClick={copy} className={sheetAction}>
            {copied ? (
              <Check aria-hidden="true" className="size-5 text-success" />
            ) : (
              <Copy aria-hidden="true" className="size-5 text-muted-foreground" />
            )}
            {copied ? t.copiedShort : t.copyShort}
          </button>
          <a
            href={whatsAppShareUrl(message)}
            target="_blank"
            rel="noreferrer"
            className={sheetAction}
          >
            <MessageCircle aria-hidden="true" className="size-5 text-success" />
            {t.whatsappShort}
          </a>
          <a href={`sms:?&body=${encodeURIComponent(message)}`} className={sheetAction}>
            <MessageSquare aria-hidden="true" className="size-5 text-primary-strong" />
            {t.smsShort}
          </a>
        </div>
        <Link
          href="/commercial/cartes"
          className="inline-flex min-h-11 items-center justify-center gap-2 text-sm font-semibold text-primary-strong hover:underline"
        >
          <Printer aria-hidden="true" className="size-4" />
          {t.print}
        </Link>
      </Sheet>
    </>
  );
}
