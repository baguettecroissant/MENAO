import {
  artisanTodo,
  exampleChantierRows,
  exampleInbox,
  requestsAwaitingAnswer,
  upcomingAgenda,
} from "@menao/core";

/** Chantiers, rendez-vous et « À faire » de l'espace d'exemples : l'accueil et l'assistante. */
export function exampleDay(now: Date) {
  const rows = exampleChantierRows(now).map((c) => ({
    ...c,
    appointmentAt: c.appointment_at,
    startAt: c.start_at,
    particulierId: c.particulier_id,
  }));
  const appointments = upcomingAgenda(rows, now, 8).map(({ kind, at, row }) => ({
    kind,
    chantierId: row.chantier_id,
    startsAt: at,
    title: row.title,
    place: [row.code_postal, row.ville_nom].filter(Boolean).join(" "),
    client: [row.client_first_name, row.client_last_name].filter(Boolean).join(" ") || null,
  }));
  const todo = artisanTodo(
    {
      requests: requestsAwaitingAnswer(exampleInbox(now), now).map((r) => ({
        id: r.request_id,
        expiresAt: r.expires_at,
        title: r.summary || r.trade_label,
        place: [r.code_postal, r.ville_nom].filter(Boolean).join(" "),
      })),
      appointments: appointments.map((a) => ({ ...a, at: a.startsAt })),
      // L'éditeur de devis n'a pas d'exemple : pas de « Devis à envoyer ».
      quotesToSend: [],
      documentsToRenew: [],
      urssafMissing: false,
      paymentsMissing: false,
      reviewsToAnswer: 0,
      welcomeGiftToChoose: false,
    },
    now,
  );
  return { rows, appointments, todo };
}
