"use client";

import { whatsAppShareUrl } from "@menao/core";
import {
  Check,
  ChevronRight,
  Copy,
  FileText,
  MessageCircle,
  MessageSquare,
  Printer,
  QrCode,
  Send,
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
  "flex min-h-12 items-center gap-3 rounded-2xl border border-border bg-surface px-4 text-[0.9375rem] font-semibold hover:bg-background focus-visible:ring-4 focus-visible:ring-primary/20 focus-visible:outline-none";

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
 * « Inscrire un artisan » (ADR 0452) : le lien (copier, WhatsApp, SMS) et le QR code s'ouvrent
 * ici, dans une feuille, au lieu d'une autre page ; le code reste en vue.
 */
export function ShareSheets({ code, link, qr }: { code: string; link: string; qr: QrData }) {
  const linkSheet = useRef<HTMLDialogElement>(null);
  const qrSheet = useRef<HTMLDialogElement>(null);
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
        icon={Send}
        title={hub.choices.link.title}
        hint={hub.choices.link.hint}
        onClick={() => linkSheet.current?.showModal()}
      />
      <Choice
        icon={QrCode}
        title={hub.choices.qr.title}
        hint={hub.choices.qr.hint}
        onClick={() => qrSheet.current?.showModal()}
      />
      <button
        type="button"
        onClick={() => qrSheet.current?.showModal()}
        className="flex items-center gap-3 rounded-2xl bg-foreground px-4 py-3 text-left text-white focus-visible:ring-4 focus-visible:ring-primary/30 focus-visible:outline-none"
      >
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="text-[0.78125rem] text-[#c5cce4]">{hub.code}</span>
          <b className="truncate font-display text-2xl tracking-[-0.01em]">{code}</b>
        </span>
        <span className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-white/15 px-3.5 text-sm font-semibold">
          {hub.codeOpen}
          <ChevronRight aria-hidden="true" className="size-4" />
        </span>
      </button>

      <Sheet id="feuille-lien" title={hub.choices.link.title} dialog={linkSheet}>
        <p className="rounded-input border border-border bg-background px-3 py-2.5 text-sm break-all select-all">
          {link}
        </p>
        <div className="flex flex-col gap-2">
          <a
            href={whatsAppShareUrl(message)}
            target="_blank"
            rel="noreferrer"
            className={sheetAction}
          >
            <MessageCircle aria-hidden="true" className="size-5 text-success" />
            {t.whatsapp}
          </a>
          <a href={`sms:?&body=${encodeURIComponent(message)}`} className={sheetAction}>
            <MessageSquare aria-hidden="true" className="size-5 text-primary-strong" />
            {t.sms}
          </a>
          <button type="button" onClick={copy} className={sheetAction}>
            {copied ? (
              <Check aria-hidden="true" className="size-5 text-success" />
            ) : (
              <Copy aria-hidden="true" className="size-5 text-muted-foreground" />
            )}
            {copied ? t.copied : t.copy}
          </button>
        </div>
      </Sheet>

      <Sheet id="feuille-qr" title={t.fullscreenTitle} dialog={qrSheet}>
        <div className="flex flex-col items-center gap-4 text-center">
          <QrSvg qr={qr} label={t.qrAlt} className="aspect-square w-full max-w-[18rem]" />
          <p className="font-display text-[2.25rem] leading-none font-extrabold tracking-[0.06em] break-all">
            {code}
          </p>
          <p className="text-sm text-muted-foreground">{t.fullscreenHint}</p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Link href="/commercial/cartes" className={sheetAction}>
            <Printer aria-hidden="true" className="size-5 text-muted-foreground" />
            {t.cards}
          </Link>
          <Link href="/commercial/memo" className={sheetAction}>
            <FileText aria-hidden="true" className="size-5 text-muted-foreground" />
            {t.memo}
          </Link>
        </div>
      </Sheet>
    </>
  );
}
