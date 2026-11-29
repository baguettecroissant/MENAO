#!/usr/bin/env node
// Assistante Vapi « Entraînement conseiller » (F-198, ADR 0398), idempotente. Aucune dépendance.
// Elle joue l'artisan pendant l'entraînement à voix haute des conseillers : la consigne du
// personnage (`persona_prompt`) et son premier mot (`premier_mot`) sont donnés par la fonction
// commercial-copilot à chaque appel. Voix et transcription reprises d'une assistante existante
// (Manon) ; aucun enregistrement, aucun outil, aucun serveur.
//
// Usage :
//   VAPI_PRIVATE_KEY=… node scripts/vapi-training-assistant.mjs --source <id de Manon> [--id <id existant>]
// Affiche l'identifiant à poser dans les secrets Supabase : VAPI_TRAINING_ASSISTANT_ID.

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .reduce(
      (acc, cur, i, all) => (cur.startsWith("--") ? [...acc, [cur.slice(2), all[i + 1]]] : acc),
      [],
    ),
);
const key = process.env.VAPI_PRIVATE_KEY;
if (!key) throw new Error("VAPI_PRIVATE_KEY manquante");
if (!args.source) throw new Error("--source <id de l'assistante dont reprendre la voix> manquant");

const api = async (method, path, body) => {
  const response = await fetch(`https://api.vapi.ai${path}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error(`Vapi ${method} ${path} : ${response.status}`);
  return response.json();
};

const source = await api("GET", `/assistant/${args.source}`);
const config = {
  name: "Entraînement conseiller",
  firstMessage: "{{premier_mot}}",
  firstMessageMode: "assistant-speaks-first",
  voice: source.voice,
  transcriber: source.transcriber,
  model: {
    provider: source.model?.provider ?? "anthropic",
    model: source.model?.model,
    temperature: 0.7,
    messages: [{ role: "system", content: "{{persona_prompt}}" }],
  },
  maxDurationSeconds: 600,
  silenceTimeoutSeconds: 30,
  endCallPhrases: ["au revoir", "bonne journée"],
  artifactPlan: { recordingEnabled: false, transcriptPlan: { enabled: false } },
  hipaaEnabled: false,
};
const result = args.id
  ? await api("PATCH", `/assistant/${args.id}`, config)
  : await api("POST", "/assistant", config);
console.log(`VAPI_TRAINING_ASSISTANT_ID=${result.id}`);
