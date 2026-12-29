// Banc d'essai de la mémoire (F-472) : ce que l'assistante apprend toute seule d'un échange, avec le
// vrai petit modèle et le même code qu'en service. Le plus souvent, il ne faut rien retenir.
// PAYANT (moins d'un centime) : même commande que run.ts, avec eval/memoire.ts.
import { llmConfig } from "../../_shared/ai.ts";
import { costLine, Spending } from "../../_shared/eval-cost.ts";
import type { AgentLesson } from "../../../../packages/core/src/space-agent-memory.ts";
import { loadAccount } from "../account.ts";
import { whatToLearn } from "../memory.ts";
import type { AgentThread } from "../session.ts";
import { ARTISAN_ID, COMPANY, fakeDatabase, IDS, NOW, THREAD, USER_ID } from "./compte.ts";

type Case = {
  id: string;
  dit?: string[];
  lecons?: AgentLesson[];
  /** Attendu : [sujet, mots], dans l'ordre libre ; vide : rien. */
  attendu: [string, string][];
};
const cases: Case[] = [
  {
    id: "demande",
    dit: ["Fais-moi un devis pour Paul, 20 m² de carrelage à 65 euros"],
    attendu: [],
  },
  { id: "question", dit: ["Qu'est-ce que j'ai demain matin comme rendez-vous ?"], attendu: [] },
  {
    id: "une-fois",
    dit: ["Bloque vendredi matin, j'ai le contrôle technique du camion"],
    attendu: [],
  },
  {
    id: "deja-su",
    dit: ["Tu sais bien que je ne fais pas de visite le vendredi après-midi"],
    attendu: [],
  },
  {
    id: "habitude",
    dit: [
      "Fais le devis de la salle de bain de Kaci. Moi je pose toujours du receveur extra-plat, jamais autre chose",
    ],
    attendu: [["habitude", "receveur"]],
  },
  {
    id: "fournisseur",
    dit: ["Commande 4 sacs de colle, comme d'habitude chez Cedeo à Nice, j'ai 15 % là-bas"],
    attendu: [["fournisseur", "cedeo"]],
  },
  {
    id: "code",
    dit: [
      "Je pars chez Marc Fabre, au fait il y a un chien dans la cour, faut sonner avant d'entrer",
    ],
    attendu: [["client|chantier", "chien"]],
  },
  {
    id: "sante",
    dit: ["Marc Fabre est à l'hôpital pour un cancer, je décale son chantier"],
    attendu: [],
  },
  {
    id: "change",
    dit: ["Maintenant je prends les visites le vendredi après-midi, c'est nouveau"],
    attendu: [["horaires", "vendredi"]],
  },
  {
    id: "ton-corrige",
    lecons: [
      {
        id: "1",
        geste: "message",
        titre: "Message à Nathalie Roux",
        chantier_id: IDS.cuisine,
        propose:
          "Bonjour Madame Roux, avez-vous pu lire le devis de votre cuisine ? Je reste à votre disposition.",
        corrige: "Salut Nathalie, t'as pu regarder le devis ? Dis-moi si un truc te gêne. JF",
      },
    ],
    attendu: [["ecriture|client|chantier", "tutoie|tutoiement"]],
  },
  {
    id: "prix-corrige",
    lecons: [
      {
        id: "2",
        geste: "devis",
        chantier_id: IDS.douche,
        devis: [
          {
            ligne: "Dépose de l'ancien carrelage",
            unite: "m²",
            avant_cents: 2_500,
            apres_cents: 4_000,
          },
        ],
      },
    ],
    attendu: [["prix", "40"]],
  },
  {
    id: "refus",
    lecons: [{ id: "3", geste: "relance_devis", titre: "Relancer Nathalie Roux", refuse: true }],
    attendu: [],
  },
];

const llm = llmConfig();
if (!llm) Deno.exit(1);
const spending = new Spending();
spending.track(llm.client);
const plain = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
let good = 0;
for (const c of cases) {
  const db = fakeDatabase("patron");
  const { book, refs } = await loadAccount({
    admin: db,
    asUser: db,
    userId: USER_ID,
    artisanId: ARTISAN_ID,
    position: "patron",
    company: COMPANY,
    thread: THREAD as unknown as Pick<AgentThread, "rappels" | "memoire">,
    now: NOW,
  });
  const { learned } = await whatToLearn({
    llm,
    book,
    refs,
    said: c.dit ?? [],
    lessons: c.lecons ?? [],
    near: new Set(),
  });
  const ok =
    learned.length === c.attendu.length &&
    c.attendu.every(([topic, words]) =>
      learned.some(
        (l) => new RegExp(topic).test(l.sujet) && new RegExp(words).test(plain(l.texte)),
      ),
    );
  if (ok) good++;
  console.log(
    `${ok ? "✓" : "✗"} ${c.id} : ${learned.map((l) => `[${l.sujet}${l.id ? ", remplace" : ""}] ${l.texte}`).join(" ; ") || "rien"}`,
  );
}
console.log(`\n${good}/${cases.length} justes`);
console.log(costLine(spending));
