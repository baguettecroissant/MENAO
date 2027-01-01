import { describe, expect, it } from "vitest";
import {
  SECRETARY_CALL_ANALYSIS_JSON_SCHEMA,
  callAppointment,
  callAppointmentState,
  callMissed,
  callDurationLabel,
  callOutcome,
  callReason,
  callRequestPath,
  callRequestText,
  callTranscriptText,
  callerTurns,
  isSecretaryTodoOutcome,
  maskCallerPhone,
  mergeCallOutcome,
  nationalCallerPhone,
  outcomeAtEnd,
  outcomeFromAnalysis,
  outcomeFromMessage,
  parseCallAnalysis,
  parseCallDetails,
  parseCallTurns,
  secretaryCallPrimary,
  smsHref,
  vapiCallReport,
  vapiCallTurns,
} from "../src/secretary-calls";

describe("numéro de l'appelant", () => {
  it("masque le milieu d'un numéro français dans la liste", () => {
    expect(maskCallerPhone("+33671220842")).toBe("06 71 •• •• 42");
    expect(maskCallerPhone("+33493021901")).toBe("04 93 •• •• 01");
  });

  it("masque un numéro étranger en gardant l'indicatif et la fin", () => {
    expect(maskCallerPhone("+447700900123")).toBe("+44 •• •• 23");
  });

  it("ne montre rien sans numéro lisible", () => {
    expect(maskCallerPhone(null)).toBe("");
    expect(maskCallerPhone("inconnu")).toBe("");
  });

  it("écrit le numéro complet par paires sur la fiche", () => {
    expect(nationalCallerPhone("+33671220842")).toBe("06 71 22 08 42");
    expect(nationalCallerPhone("+447700900123")).toBe("+447700900123");
    expect(nationalCallerPhone(null)).toBe("");
  });
});

describe("issue de l'appel", () => {
  it("vient du message ou du rendez-vous pris pendant l'appel", () => {
    expect(outcomeFromMessage({ kind: "message", urgent: false })).toBe("message");
    expect(outcomeFromMessage({ kind: "rendez_vous", urgent: false })).toBe("rendez_vous");
    expect(outcomeFromMessage({ kind: "message", urgent: true })).toBe("urgent");
    expect(outcomeFromMessage({ kind: "rendez_vous", urgent: true })).toBe("urgent");
  });

  it("garde la plus forte (urgent, rendez-vous, message, démarchage, sans suite)", () => {
    expect(mergeCallOutcome("sans_suite", "message")).toBe("message");
    expect(mergeCallOutcome("rendez_vous", "message")).toBe("rendez_vous");
    expect(mergeCallOutcome("rendez_vous", "urgent")).toBe("urgent");
    expect(mergeCallOutcome("message", "demarchage")).toBe("message");
    expect(mergeCallOutcome("demarchage", "sans_suite")).toBe("demarchage");
  });

  it("lue dans l'analyse : jamais de rendez-vous inventé, valeur inconnue sans suite", () => {
    expect(outcomeFromAnalysis("urgent")).toBe("urgent");
    expect(outcomeFromAnalysis("demarchage")).toBe("demarchage");
    expect(outcomeFromAnalysis("rendez_vous")).toBe("message");
    expect(outcomeFromAnalysis("autre")).toBe("sans_suite");
    expect(outcomeFromAnalysis(undefined)).toBe("sans_suite");
  });

  it("appel non pris : à rappeler, plus fort que « sans suite », plus faible que le reste (F-423)", () => {
    expect(isSecretaryTodoOutcome("manque")).toBe(true);
    expect(mergeCallOutcome("sans_suite", "manque")).toBe("manque");
    expect(mergeCallOutcome("manque", "demarchage")).toBe("demarchage");
    expect(mergeCallOutcome("manque", "message")).toBe("message");
    // L'analyse d'une conversation ne conclut jamais « non pris ».
    expect(outcomeFromAnalysis("manque")).toBe("sans_suite");
  });

  it("à la fin de l'appel : aucun client perdu, même sans analyse (F-423)", () => {
    const end = (analysis: "urgent" | "sans_suite" | null, spoke: boolean, callerKnown: boolean) =>
      outcomeAtEnd({ analysis, spoke, callerKnown });
    expect(end("urgent", true, true)).toBe("urgent");
    expect(end("sans_suite", true, true)).toBe("sans_suite");
    // La personne a parlé mais l'analyse a échoué : message à lire.
    expect(end(null, true, true)).toBe("message");
    expect(end(null, true, false)).toBe("message");
    // Elle a raccroché sans parler : à rappeler, si le numéro est connu.
    expect(end(null, false, true)).toBe("manque");
    expect(end(null, false, false)).toBe("sans_suite");
  });

  it("à traiter : urgent, rendez-vous et message seulement", () => {
    expect(isSecretaryTodoOutcome("urgent")).toBe(true);
    expect(isSecretaryTodoOutcome("rendez_vous")).toBe(true);
    expect(isSecretaryTodoOutcome("message")).toBe(true);
    expect(isSecretaryTodoOutcome("demarchage")).toBe(false);
    expect(isSecretaryTodoOutcome("sans_suite")).toBe(false);
  });

  it("bouton principal : le rendez-vous s'il est posé, sinon rappeler", () => {
    expect(secretaryCallPrimary("rendez_vous", "2026-12-17T13:00:00Z", "+33600000001")).toBe("rdv");
    expect(secretaryCallPrimary("rendez_vous", null, "+33600000001")).toBe("rappeler");
    expect(secretaryCallPrimary("urgent", "2026-12-17T13:00:00Z", "+33600000001")).toBe("rappeler");
    expect(secretaryCallPrimary("message", null, null)).toBeNull();
  });
});

const turns = [
  { role: "system", message: "Consigne secrète", time: 1, secondsFromStart: 0 },
  {
    role: "bot",
    message: "Plomberie Ludovic, bonjour ! Ici Manon.",
    time: 2,
    secondsFromStart: 0.5,
  },
  {
    role: "user",
    message: "  Bonjour, j'ai une fuite sous l'évier.  ",
    time: 3,
    secondsFromStart: 4,
  },
  { role: "tool_calls", toolCalls: [], time: 4, secondsFromStart: 8 },
  { role: "tool_call_result", result: "ok", time: 5, secondsFromStart: 9 },
  { role: "assistant", message: "Je comprends.", time: 6, secondsFromStart: 10 },
  { role: "user", message: "", time: 7, secondsFromStart: 12 },
];

describe("conversation lue dans le rapport de fin d'appel de Vapi", () => {
  it("garde la secrétaire et l'appelant, sans consigne ni outils", () => {
    expect(vapiCallTurns({ artifact: { messages: turns } })).toEqual([
      { role: "secretaire", text: "Plomberie Ludovic, bonjour ! Ici Manon." },
      { role: "appelant", text: "Bonjour, j'ai une fuite sous l'évier." },
      { role: "secretaire", text: "Je comprends." },
    ]);
  });

  it("lit l'ancien emplacement (messages à la racine)", () => {
    expect(vapiCallTurns({ messages: turns.slice(1, 3) })).toHaveLength(2);
  });

  it("se replie sur la transcription texte", () => {
    expect(
      vapiCallTurns({
        artifact: { transcript: "AI: Bonjour !\nUser: Une fuite.\nbruit\nAI: D'accord." },
      }),
    ).toEqual([
      { role: "secretaire", text: "Bonjour !" },
      { role: "appelant", text: "Une fuite." },
      { role: "secretaire", text: "D'accord." },
    ]);
  });

  it("borne la longueur de chaque tour et le nombre de tours", () => {
    const long = Array.from({ length: 400 }, (_, i) => ({
      role: i % 2 ? "user" : "bot",
      message: "x".repeat(3000),
    }));
    const read = vapiCallTurns({ artifact: { messages: long } });
    expect(read).toHaveLength(200);
    expect(read[0]?.text).toHaveLength(1000);
  });

  it("rien de lisible : aucune conversation", () => {
    expect(vapiCallTurns(null)).toEqual([]);
    expect(vapiCallTurns({ artifact: { messages: "non" } })).toEqual([]);
  });

  it("rapport complet : début, résumé et données de Vapi", () => {
    const report = vapiCallReport({
      type: "end-of-call-report",
      startedAt: "2026-12-11T09:52:00.000Z",
      endedReason: "customer-ended-call",
      artifact: { messages: turns },
      analysis: { summary: "  Fuite sous l'évier.  ", structuredData: { issue: "urgent" } },
    });
    expect(report.startedAt).toBe("2026-12-11T09:52:00.000Z");
    expect(report.summary).toBe("Fuite sous l'évier.");
    expect(report.structured).toEqual({ issue: "urgent" });
    expect(report.turns).toHaveLength(3);
  });

  it("début lu sur l'appel, sinon absent ; résumé vide ignoré", () => {
    expect(
      vapiCallReport({
        call: { startedAt: "2026-12-11T09:52:00.000Z" },
        analysis: { summary: " " },
      }),
    ).toMatchObject({ startedAt: "2026-12-11T09:52:00.000Z", summary: null, structured: null });
    expect(vapiCallReport({ startedAt: "pas une date" }).startedAt).toBeNull();
  });

  it("compte les tours de l'appelant", () => {
    expect(callerTurns(vapiCallTurns({ artifact: { messages: turns } }))).toBe(1);
  });

  it("met la conversation en texte pour le résumé, bornée", () => {
    const text = callTranscriptText([
      { role: "secretaire", text: "Bonjour" },
      { role: "appelant", text: "Une fuite" },
    ]);
    expect(text).toBe("Secrétaire : Bonjour\nAppelant : Une fuite");
    expect(
      callTranscriptText([{ role: "appelant", text: "y".repeat(1000) }], 50).length,
    ).toBeLessThanOrEqual(50);
  });
});

describe("analyse de l'appel", () => {
  it("lit le résumé, l'issue et les détails, sans champ vide", () => {
    expect(
      parseCallAnalysis({
        resume: " Fuite sous l'évier, eau coupée. ",
        issue: "urgent",
        nom: "Mme Martin",
        commune: "Cagnes-sur-Mer",
        metier: "Plomberie · fuite",
        adresse: "14 av. de la Gare, Cagnes",
        souhait: "",
      }),
    ).toEqual({
      summary: "Fuite sous l'évier, eau coupée.",
      outcome: "urgent",
      callerName: "Mme Martin",
      city: "Cagnes-sur-Mer",
      details: { metier: "Plomberie · fuite", adresse: "14 av. de la Gare, Cagnes" },
    });
  });

  it("dit si c'est un client, et pour quelle société (F-509)", () => {
    expect(
      parseCallAnalysis({ issue: "message", client: true, societe: " Syndic  des Pins " })?.details,
    ).toEqual({ client: true, societe: "Syndic des Pins" });
    expect(parseCallAnalysis({ issue: "message", client: false, societe: null })?.details).toEqual({
      client: false,
    });
    // Ancienne analyse, ou valeur illisible : on ne sait pas, rien n'est deviné.
    expect(parseCallAnalysis({ issue: "message", client: "oui" })?.details).toEqual({});
    expect(parseCallDetails({ societe: "Syndic des Pins", client: true })).toEqual({
      societe: "Syndic des Pins",
    });
  });

  it("prend le résumé de Vapi quand les données n'en ont pas", () => {
    expect(parseCallAnalysis({ issue: "message" }, "Rappeler pour un devis.")).toMatchObject({
      summary: "Rappeler pour un devis.",
      outcome: "message",
    });
  });

  it("refuse une réponse sans issue ou illisible", () => {
    expect(parseCallAnalysis({ resume: "Bonjour" })).toBeNull();
    expect(parseCallAnalysis("texte")).toBeNull();
    expect(parseCallAnalysis(null)).toBeNull();
  });

  it("borne les textes", () => {
    const parsed = parseCallAnalysis({
      resume: "r".repeat(2000),
      issue: "message",
      nom: "n".repeat(200),
    });
    expect(parsed?.summary).toHaveLength(1000);
    expect(parsed?.callerName).toHaveLength(80);
  });

  it("schéma de sortie : tous les champs requis, rien d'autre", () => {
    expect(SECRETARY_CALL_ANALYSIS_JSON_SCHEMA.required).toEqual(
      Object.keys(SECRETARY_CALL_ANALYSIS_JSON_SCHEMA.properties),
    );
    expect(SECRETARY_CALL_ANALYSIS_JSON_SCHEMA.additionalProperties).toBe(false);
  });
});

describe("fiche d'appel", () => {
  it("durée lisible", () => {
    expect(callDurationLabel(160)).toBe("2\u00a0min\u00a040");
    expect(callDurationLabel(120)).toBe("2\u00a0min");
    expect(callDurationLabel(42)).toBe("42\u00a0s");
    expect(callDurationLabel(null)).toBe("");
  });

  it("texte de la demande : résumé, sinon motif, avec la commune", () => {
    expect(
      callRequestText({ summary: "Fuite sous l'évier.", reason: "Fuite", city: "Antibes" }),
    ).toBe("Fuite sous l'évier. (Antibes)");
    expect(callRequestText({ summary: null, reason: "Chauffe-eau", city: null })).toBe(
      "Chauffe-eau",
    );
    expect(callRequestText({ summary: null, reason: null, city: null })).toBe("");
    expect(callRequestText({ summary: "z".repeat(900), reason: null, city: null })).toHaveLength(
      500,
    );
  });

  it("lien de demande directe vers l'artisan, sans nom ni numéro du client", () => {
    const path = callRequestPath(
      "c2191000-0000-4000-8000-000000000001",
      "Plomberie & fils",
      "Fuite",
    );
    expect(path).toBe(
      "/recherche?fiche=c2191000-0000-4000-8000-000000000001&nom=Plomberie+%26+fils&q=Fuite",
    );
  });
});

describe("lien SMS", () => {
  it("numéro seul, ou avec un texte encodé", () => {
    expect(smsHref("+33671220842")).toBe("sms:+33671220842");
    expect(smsHref("+33671220842", "Bonjour & merci")).toBe(
      "sms:+33671220842?&body=Bonjour%20%26%20merci",
    );
  });
});

describe("lignes lues par l'espace de l'artisan", () => {
  const row = {
    outcome: "rendez_vous",
    secretary_messages: [
      { kind: "message", reason: "Rappel après 18 h", appointment_at: null, urgent: false },
      {
        kind: "rendez_vous",
        reason: "Devis chauffe-eau",
        appointment_at: "2026-12-17T13:00:00Z",
        urgent: false,
      },
    ],
  };

  it("issue connue, rendez-vous et motif", () => {
    expect(callOutcome(row)).toBe("rendez_vous");
    expect(callOutcome({ outcome: "bizarre" })).toBe("sans_suite");
    expect(callAppointment(row)).toBe("2026-12-17T13:00:00Z");
    expect(callAppointment({ secretary_messages: [] })).toBeNull();
    expect(callReason(row)).toBe("Rappel après 18 h");
    expect(callReason({ secretary_messages: [] })).toBeNull();
  });

  it("rendez-vous déplacé ou retiré de l'agenda depuis l'appel (F-423)", () => {
    const posed = (slot?: { starts_at: string } | null) => ({
      secretary_messages: [
        {
          kind: "rendez_vous",
          reason: "Devis",
          appointment_at: "2026-12-17T13:00:00+00:00",
          urgent: false,
          ...(slot === undefined ? {} : { artisan_blocked_slots: slot }),
        },
      ],
    });
    expect(callAppointmentState(posed())).toEqual({
      state: "pose",
      at: "2026-12-17T13:00:00+00:00",
    });
    expect(callAppointmentState(posed({ starts_at: "2026-12-17T13:00:00Z" }))?.state).toBe("pose");
    const moved = posed({ starts_at: "2026-12-18T08:00:00+00:00" });
    expect(callAppointmentState(moved)).toEqual({
      state: "deplace",
      at: "2026-12-18T08:00:00+00:00",
    });
    expect(callAppointment(moved)).toBe("2026-12-18T08:00:00+00:00");
    expect(callAppointmentState(posed(null))).toEqual({
      state: "retire",
      at: "2026-12-17T13:00:00+00:00",
    });
    // Changé par le client en rappelant (F-425).
    const changed = (row: ReturnType<typeof posed>, change: object) => ({
      secretary_messages: row.secretary_messages.map((m) => ({ ...m, ...change })),
    });
    const cancelled = changed(posed(null), { cancelled_at: "2026-12-16T09:00:00+00:00" });
    expect(callAppointmentState(cancelled)).toEqual({
      state: "annule",
      at: "2026-12-17T13:00:00+00:00",
    });
    expect(callAppointment(cancelled)).toBeNull();
    const movedByClient = changed(posed({ starts_at: "2026-12-17T13:00:00Z" }), {
      moved_from: "2026-12-16T09:00:00+00:00",
    });
    expect(callAppointmentState(movedByClient)?.state).toBe("deplace");
    // Retiré : plus rien à voir dans l'agenda, on rappelle.
    expect(callAppointment(posed(null))).toBeNull();
    expect(callAppointmentState({ secretary_messages: [] })).toBeNull();
  });

  it("pourquoi un appel n'a pas été pris, et combien de fois (F-423)", () => {
    const missed = (details: unknown) => callMissed({ outcome: "manque", details });
    expect(missed({ raison: "pause" })).toEqual({ reason: "pause", times: 1 });
    expect(missed({ raison: "non_inclus", fois: 3 })).toEqual({ reason: "non_inclus", times: 3 });
    expect(missed({})).toEqual({ reason: "raccroche", times: 1 });
    expect(missed(null)).toEqual({ reason: "raccroche", times: 1 });
    expect(callMissed({ outcome: "message", details: { raison: "pause" } })).toBeNull();
  });

  it("détails et conversation lus défensivement", () => {
    expect(parseCallDetails({ metier: " Plomberie ", adresse: 3, autre: "x" })).toEqual({
      metier: "Plomberie",
    });
    expect(parseCallDetails(null)).toEqual({});
    expect(
      parseCallTurns([
        { role: "secretaire", text: "Bonjour" },
        { role: "robot", text: "?" },
        { role: "appelant", text: "" },
        "texte",
      ]),
    ).toEqual([{ role: "secretaire", text: "Bonjour" }]);
    expect(parseCallTurns({})).toEqual([]);
  });
});
