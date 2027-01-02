"use client";

import {
  callAppointment,
  callOutcome,
  callQuoteTitle,
  callReason,
  isSecretaryTodoOutcome,
  nationalCallerPhone,
  parseCallDetails,
  type SecretaryCallRow,
} from "@menao/core";
import { CalendarDays, CalendarPlus, FileText, FolderOpen, UserPlus } from "lucide-react";
import Link from "next/link";
import { Suspense, lazy, useState, useTransition, type ReactNode } from "react";
import { agendaWeekHref } from "@/components/pro/secretary-calls";
import { fr } from "@/i18n/fr";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import { attachSecretaryCall, removeCallClient } from "@/lib/artisan/secretary-call-actions";
import type { CallLink, KnownCaller } from "@/lib/artisan/secretary-people";
import { useRefreshed } from "@/lib/query/use-refreshed";
import { reachServer } from "@/lib/reach-server";
import type { AnyRoute } from "@/lib/route";

const c = fr.pro.secretaryCalls;
const NewQuoteDrawer = lazy(() =>
  import("@/components/pro/clients/new-quote-drawer").then((m) => ({ default: m.NewQuoteDrawer })),
);
const SecretaryBookDrawer = lazy(() =>
  import("@/components/pro/secretary-book-drawer").then((m) => ({
    default: m.SecretaryBookDrawer,
  })),
);

/** Ce que la page sait de l'artisan pour proposer la suite d'un appel. */
export type CallContext = {
  company: string;
  base: string;
  /** Devis et carnet : le patron seulement. */
  patron: boolean;
  visitMinutes: number;
  /** La base sait poser un rendez-vous depuis un appel. */
  canBook: boolean;
};

/**
 * « Et maintenant ? » d'un appel (F-424, ADR 0592) : créer le devis, ajouter le client au carnet
 * ou poser un rendez-vous, avec ce que la secrétaire a déjà noté. Mêmes boutons sur la fiche et
 * dans le détail à droite de la liste.
 */
export function SecretaryCallNext({
  call,
  caller,
  link,
  context,
  onHold,
  className,
  iconClassName = "size-4 shrink-0",
}: {
  call: SecretaryCallRow;
  caller: KnownCaller | undefined;
  link: CallLink | undefined;
  context: CallContext;
  /** Tiroir ouvert ou refermé : la liste garde cet appel sous les yeux en attendant. */
  onHold?: (held: boolean) => void;
  className: string;
  iconClassName?: string;
}) {
  const { base, patron, company, visitMinutes, canBook } = context;
  const [open, setOpened] = useState<"devis" | "client" | "rdv" | null>(null);
  const setOpen = (drawer: typeof open) => {
    setOpened(drawer);
    onHold?.(drawer !== null);
  };
  // Client, chantier ou rendez-vous né de l'appel : tout l'espace se relit, accueil et agenda compris.
  const refreshed = useRefreshed(PRO_KEY);
  if (!isSecretaryTodoOutcome(callOutcome(call))) return null;

  const details = parseCallDetails(call.details);
  const appointment = callAppointment(call);
  const clientId = link?.clientId ?? caller?.clientId ?? null;
  // Chantier né de cet appel ; un client MENAO n'a pas de fiche au carnet, son chantier suffit.
  const chantierId = link?.chantierId ?? (clientId ? null : (caller?.chantierId ?? null));
  const buttons: ReactNode[] = [];

  if (patron) {
    buttons.push(
      chantierId ? (
        <Link
          key="devis"
          href={`${base}/chantiers/${chantierId}` as AnyRoute}
          className={className}
        >
          <FolderOpen aria-hidden="true" className={iconClassName} />
          {c.openChantier}
        </Link>
      ) : (
        <button key="devis" type="button" onClick={() => setOpen("devis")} className={className}>
          <FileText aria-hidden="true" className={iconClassName} />
          {c.createQuote}
        </button>
      ),
    );
  }
  buttons.push(
    appointment || !canBook || !call.caller_phone ? (
      <Link
        key="rdv"
        href={appointment ? agendaWeekHref(base, appointment) : (`${base}/agenda` as AnyRoute)}
        className={className}
      >
        <CalendarDays aria-hidden="true" className={iconClassName} />
        {appointment ? c.sheet.seeAppointment : c.bookAppointment}
      </Link>
    ) : (
      <button key="rdv" type="button" onClick={() => setOpen("rdv")} className={className}>
        <CalendarPlus aria-hidden="true" className={iconClassName} />
        {c.bookAppointment}
      </button>
    ),
  );
  if (patron && !clientId && !chantierId) {
    buttons.push(
      <button key="client" type="button" onClick={() => setOpen("client")} className={className}>
        <UserPlus aria-hidden="true" className={iconClassName} />
        {c.addClient}
      </button>,
    );
  }

  return (
    <>
      {buttons}
      <Suspense fallback={null}>
        {(open === "devis" || open === "client") && (
          <NewQuoteDrawer
            clientId={open === "devis" ? clientId : null}
            onClose={() => setOpen(null)}
            call={{
              name: call.caller_name ?? "",
              company: details.societe,
              title: callQuoteTitle({ reason: callReason(call), summary: call.summary, details }),
              prefill: {
                phone: nationalCallerPhone(call.caller_phone),
                // Pour une société, l'adresse des travaux n'est pas celle de la facture.
                adresse: details.societe ? "" : (details.adresse ?? ""),
                villeNom: details.societe ? "" : (call.city ?? ""),
              },
              clientOnly: open === "client",
              onAttach: async (client, chantier) => {
                await attachSecretaryCall(call.id, client, chantier);
                await refreshed(chantier ? "later" : "now");
              },
            }}
          />
        )}
        {open === "rdv" && call.caller_phone && (
          <SecretaryBookDrawer
            call={{
              id: call.id,
              phone: call.caller_phone,
              place: [details.adresse, call.city]
                .filter((part, i, all) => part && (i === 0 || !all[0]?.includes(part)))
                .join(", "),
              minutes: visitMinutes,
            }}
            company={company}
            base={base}
            onClose={(booked) => {
              setOpen(null);
              // L'appel est traité : la liste se relit une fois la confirmation refermée.
              if (booked) void refreshed();
            }}
          />
        )}
      </Suspense>
    </>
  );
}

/**
 * « Dans votre carnet · Chantier : Salle de bains » : l'appelant est reconnu à son numéro. Fiche mise
 * au carnet par la secrétaire à la fin de cet appel (F-509) : on le dit, et elle se retire d'un geste.
 */
export function KnownCallerLine({
  caller,
  base,
  callId,
  link,
}: {
  caller: KnownCaller;
  base: string;
  callId: string;
  link: CallLink | undefined;
}) {
  const refreshed = useRefreshed(PRO_KEY);
  const [removing, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const added = caller.clientId !== null && link?.createdClientId === caller.clientId;
  const textLink =
    "-my-2.5 py-2.5 font-semibold text-primary-strong hover:underline focus-visible:underline focus-visible:outline-none";
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
      <span className="rounded-full bg-success-soft px-2 py-0.5 text-[0.6875rem] font-bold text-success">
        {added ? c.known.added : caller.clientId ? c.known.carnet : c.known.menao}
      </span>
      {caller.clientId && (
        <Link href={`${base}/clients?client=${caller.clientId}` as AnyRoute} className={textLink}>
          {c.known.open}
        </Link>
      )}
      {added && !caller.chantierId && (
        <button
          type="button"
          disabled={removing}
          onClick={() =>
            start(async () => {
              setError(null);
              const failed = await reachServer(removeCallClient(callId));
              if (failed) setError(typeof failed === "string" ? failed : fr.errors.generic);
              else await refreshed("now");
            })
          }
          className="-my-2.5 py-2.5 font-semibold text-label hover:underline focus-visible:underline focus-visible:outline-none disabled:opacity-60"
        >
          {removing ? c.known.removing : c.known.remove}
        </button>
      )}
      {error && (
        <span role="alert" className="w-full text-danger">
          {error}
        </span>
      )}
      {caller.chantierId && caller.title && (
        <Link
          href={`${base}/chantiers/${caller.chantierId}` as AnyRoute}
          className={`min-w-0 truncate ${textLink}`}
        >
          {c.known.chantier(caller.title)}
        </Link>
      )}
    </span>
  );
}
