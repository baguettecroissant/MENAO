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
import type { Route } from "next";
import Link from "next/link";
import { Suspense, lazy, useState, type ReactNode } from "react";
import { agendaWeekHref } from "@/components/pro/secretary-calls";
import { fr } from "@/i18n/fr";
import { PRO_KEY } from "@/lib/artisan/agenda-queries";
import { attachSecretaryCall } from "@/lib/artisan/secretary-call-actions";
import type { CallLink, KnownCaller } from "@/lib/artisan/secretary-people";
import { useRefreshed } from "@/lib/query/use-refreshed";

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
        <Link key="devis" href={`${base}/chantiers/${chantierId}` as Route} className={className}>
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
        href={appointment ? agendaWeekHref(base, appointment) : (`${base}/agenda` as Route)}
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
              title: callQuoteTitle({ reason: callReason(call), summary: call.summary, details }),
              prefill: {
                phone: nationalCallerPhone(call.caller_phone),
                adresse: details.adresse ?? "",
                villeNom: call.city ?? "",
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

/** « Dans votre carnet · Chantier : Salle de bains » : l'appelant est reconnu à son numéro. */
export function KnownCallerLine({ caller, base }: { caller: KnownCaller; base: string }) {
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
      <span className="rounded-full bg-success-soft px-2 py-0.5 text-[0.6875rem] font-bold text-success">
        {caller.clientId ? c.known.carnet : c.known.menao}
      </span>
      {caller.chantierId && caller.title && (
        <Link
          href={`${base}/chantiers/${caller.chantierId}` as Route}
          className="min-w-0 truncate font-semibold text-primary-strong hover:underline focus-visible:underline focus-visible:outline-none"
        >
          {c.known.chantier(caller.title)}
        </Link>
      )}
    </span>
  );
}
