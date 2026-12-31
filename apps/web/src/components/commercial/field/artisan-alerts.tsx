"use client";

import {
  alertDaysLeft,
  relanceMessage,
  trialEndMessage,
  wholeDaysBetween,
  type CommercialAlertKind,
} from "@menao/core";
import { AlarmClock, MessageCircle, Phone, Send, X } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { DictationArea } from "@/components/commercial/dictation-area";
import { Alert } from "@/components/ui";
import { fr } from "@/i18n/fr";
import { snoozeAlert } from "@/lib/commercial/alert-actions";
import { reachStatus } from "@/lib/reach-server";

const t = fr.commercialField.moments;
const STEPS = fr.admin.stalled.steps as Record<string, string>;

export type ArtisanAlert = {
  kind: CommercialAlertKind;
  subject: string;
  entreprise: string;
  first_name: string | null;
  phone: string | null;
  at: string;
  steps: string[];
};

const smsHref = (phone: string, body: string) => `sms:${phone}?&body=${encodeURIComponent(body)}`;
const waHref = (phone: string, body: string) =>
  `https://wa.me/${phone.replace(/^\+/, "")}?text=${encodeURIComponent(body)}`;

/** Fenêtre « Relancer » : message prêt selon l'étape, modifiable ; SMS, WhatsApp, appel, report. */
function RelanceSheet({
  alert,
  message,
  onClose,
}: {
  alert: ArtisanAlert;
  message: string;
  onClose: () => void;
}) {
  const [body, setBody] = useState(message);
  const [snoozed, setSnoozed] = useState(false);
  const [pending, startTransition] = useTransition();
  const days = wholeDaysBetween(alert.at);
  const step = alert.steps[0] ? (STEPS[alert.steps[0]] ?? alert.steps[0]) : null;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col">
          <h3 className="text-lg font-semibold">{t.relance.title(alert.entreprise)}</h3>
          {alert.kind === "bloque" && (
            <p className="text-[0.8125rem] text-muted-foreground">{t.relance.since(days, step)}</p>
          )}
        </div>
        <button
          type="button"
          aria-label={t.relance.close}
          onClick={onClose}
          className="inline-flex size-9 items-center justify-center rounded-full text-muted-foreground hover:bg-background"
        >
          <X aria-hidden="true" className="size-4" />
        </button>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-bold tracking-wide text-muted-foreground uppercase">
          {t.relance.ready}
        </span>
        <DictationArea
          aria-label={t.relance.ready}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={5}
        />
      </div>
      <p className="text-xs text-muted-foreground">{t.relance.hint}</p>
      {alert.phone ? (
        <div className="grid grid-cols-3 gap-2">
          <a
            href={smsHref(alert.phone, body)}
            className="flex flex-col items-center gap-1 rounded-input bg-primary p-3 text-sm font-bold text-primary-foreground"
          >
            <Send aria-hidden="true" className="size-5" />
            {t.relance.sms}
          </a>
          <a
            href={waHref(alert.phone, body)}
            target="_blank"
            rel="noreferrer"
            className="flex flex-col items-center gap-1 rounded-input border border-border-strong p-3 text-sm font-bold"
          >
            <MessageCircle aria-hidden="true" className="size-5" />
            {t.relance.whatsapp}
          </a>
          <a
            href={`tel:${alert.phone}`}
            className="flex flex-col items-center gap-1 rounded-input border border-border-strong p-3 text-sm font-bold"
          >
            <Phone aria-hidden="true" className="size-5" />
            {t.relance.call}
          </a>
        </div>
      ) : (
        <Alert tone="info">{t.relance.noPhone}</Alert>
      )}
      {snoozed ? (
        <Alert tone="success">{t.relance.snoozed}</Alert>
      ) : (
        <button
          type="button"
          data-demo-block="save"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await reachStatus(snoozeAlert(alert.subject));
              if (result.status === "ok") setSnoozed(true);
            })
          }
          className="inline-flex items-center justify-center gap-2 text-sm font-semibold text-muted-foreground"
        >
          <AlarmClock aria-hidden="true" className="size-4" />
          {t.relance.snooze}
        </button>
      )}
    </div>
  );
}

/**
 * Fenêtre « Relancer » d'un artisan (F-196, ADR 0396), ouverte depuis la liste « À faire » de
 * l'accueil (ADR 0453) : message prêt selon le cas (fin d'essai ou dossier bloqué), envoyé depuis
 * le téléphone du conseiller.
 */
export function RelanceDialog({
  alert,
  advisor,
  onClose,
}: {
  alert: ArtisanAlert | null;
  advisor: string;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (alert && !dialog.current?.open) dialog.current?.showModal();
  }, [alert]);
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) dialog.current?.close();
      }}
      className="m-auto mb-0 w-full max-w-lg rounded-t-card border-0 bg-surface p-5 text-foreground shadow-raised backdrop:bg-[#0b1230]/45 sm:mb-auto sm:rounded-card"
    >
      {alert && (
        <RelanceSheet
          key={alert.subject}
          alert={alert}
          message={
            alert.kind === "fin_essai"
              ? trialEndMessage({
                  artisanFirstName: alert.first_name,
                  advisor,
                  days: alertDaysLeft(alert.at),
                })
              : relanceMessage({
                  steps: alert.steps,
                  artisanFirstName: alert.first_name,
                  advisor,
                })
          }
          onClose={() => dialog.current?.close()}
        />
      )}
    </dialog>
  );
}
