#!/usr/bin/env node
// Publie la consigne versionnée de l'assistante Vapi « Secrétaire artisan » (F-274, ADR 0470).
// Aucune dépendance. Lit `docs/vapi/consigne-secretaire-artisan.md` (blocs « Premier message » et
// « Consigne ») et met à jour l'assistante : premier message et message système du modèle. Les
// autres réglages (voix de repli, transcription, modèle, outils, Server URL) restent inchangés.
// Avec --outils : met aussi à jour, dans Vapi, la définition des outils de la secrétaire
// (`voiceToolDefinitions()` de @menao/core), retrouvés par leur nom ; ceux qui manquent sont créés et
// attachés à l'assistante (F-425).
//
// Usage (clé privée Vapi lue dans l'environnement, jamais affichée) :
//   VAPI_PRIVATE_KEY=… node scripts/vapi-publier-secretaire.mjs --id <id de l'assistante> [--outils] [--essai]
// --essai : affiche ce qui serait envoyé (sans la clé), sans rien modifier.
// --outils lit un fichier TypeScript du cœur : Node 22.18 ou plus récent (ou --experimental-strip-types).

import { readFile } from "node:fs/promises";

const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const option = (name) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 ? argv[i + 1] : undefined;
};

const id = option("id");
if (!id) throw new Error("--id <identifiant de l'assistante « Secrétaire artisan »> manquant");
const dryRun = flag("essai");
const key = process.env.VAPI_PRIVATE_KEY;
if (!key && !dryRun) throw new Error("VAPI_PRIVATE_KEY manquante");

const doc = await readFile(
  new URL("../docs/vapi/consigne-secretaire-artisan.md", import.meta.url),
  "utf8",
);

/** Contenu du premier bloc de code qui suit le titre de niveau 2 donné. */
function block(title) {
  const start = doc.indexOf(`\n## ${title}\n`);
  if (start < 0) throw new Error(`Section « ${title} » introuvable dans la consigne`);
  const match = /```[a-z]*\n([\s\S]*?)\n```/.exec(doc.slice(start));
  if (!match) throw new Error(`Bloc de code introuvable sous « ${title} »`);
  return match[1].trim();
}

const firstMessage = block("Premier message");
const systemPrompt = block("Consigne");
// Variables attendues (lot 4, F-277 : accueil, urgences, démarchage et fermeture en plus ;
// F-279 : numéro de l'appelant en paires, rendez-vous sans « mode » ni « sms »).
for (const variable of [
  "entreprise",
  "assistant_e",
  "appelant_paires",
  "rendez_vous",
  "genre",
  "accueil",
  "transfert",
  "filtre",
  "ouvert",
  "ouvert_texte",
  // F-425 : la personne reconnue par son numéro, et la date du jour.
  "client",
  "aujourdhui",
  // F-437 : la conduite à tenir pour une visite, écrite par le serveur.
  "regle_visite",
]) {
  if (!`${firstMessage}\n${systemPrompt}`.includes(`{{${variable}}}`)) {
    throw new Error(`Variable {{${variable}}} absente de la consigne`);
  }
}

const api = async (method, path, body) => {
  const response = await fetch(`https://api.vapi.ai${path}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error(`Vapi ${method} ${path} : ${response.status}`);
  return response.json();
};

if (dryRun) {
  console.log(`Premier message :\n${firstMessage}\n`);
  console.log(`Consigne : ${systemPrompt.length} caractères`);
} else {
  const current = await api("GET", `/assistant/${id}`);
  if (!current.model) throw new Error("Assistante sans modèle : rien n'est modifié");
  // Le modèle est remplacé en entier par Vapi : on garde ses réglages, seul le message système change.
  const messages = [
    { role: "system", content: systemPrompt },
    ...(current.model.messages ?? []).filter((m) => m.role !== "system"),
  ];
  await api("PATCH", `/assistant/${id}`, { firstMessage, model: { ...current.model, messages } });
  console.log("Assistante « Secrétaire artisan » mise à jour (premier message et consigne).");
}

if (flag("outils")) {
  const { voiceToolDefinitions } = await import("../packages/core/src/voice-assistant.ts");
  const wanted = voiceToolDefinitions().filter((t) => t.name.startsWith("secretaire_"));
  if (dryRun) {
    console.log(`Outils : ${wanted.map((t) => t.name).join(", ")}`);
  } else {
    const tools = await api("GET", "/tool?limit=1000");
    // Outil manquant (F-425) : créé avec les réglages de serveur d'un outil de la secrétaire déjà en
    // place (adresse, identifiant, délai), puis attaché à l'assistante.
    const model = tools.find(
      (t) => t.type === "function" && t.function?.name === "secretaire_creneaux",
    );
    const created = [];
    for (const definition of wanted) {
      const tool = tools.find((t) => t.type === "function" && t.function?.name === definition.name);
      if (!tool) {
        if (!model?.server) {
          console.log(`Outil ${definition.name} absent de Vapi : à créer à la main.`);
          continue;
        }
        const added = await api("POST", "/tool", {
          type: "function",
          async: model.async ?? false,
          server: model.server,
          function: definition,
        });
        created.push(added.id);
        console.log(`Outil ${definition.name} créé.`);
        continue;
      }
      await api("PATCH", `/tool/${tool.id}`, { function: { ...tool.function, ...definition } });
      console.log(`Outil ${definition.name} mis à jour.`);
    }
    // Transfert d'urgence (F-277, ADR 0473) : outil natif sans destination, attaché à l'assistante.
    const transfer = tools.find((t) => t.type === "transferCall" && !(t.destinations ?? []).length);
    const assistant = await api("GET", `/assistant/${id}`);
    const attached = assistant.model?.toolIds ?? [];
    if (created.length && assistant.model) {
      await api("PATCH", `/assistant/${id}`, {
        model: { ...assistant.model, toolIds: [...attached, ...created] },
      });
      console.log(`${created.length} outil(s) attaché(s) à l'assistante.`);
    }
    if (!transfer) {
      console.log(
        "Outil « Transfer Call » sans destination absent de Vapi : à créer à la main, puis à attacher.",
      );
    } else if (!attached.includes(transfer.id)) {
      console.log(
        "Outil « Transfer Call » sans destination non attaché à l'assistante : à attacher.",
      );
    }
  }
}
