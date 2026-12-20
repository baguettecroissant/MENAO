// Essai de la mesure à l'échelle (F-159, lot 2, ADR 0326) : le modèle trace le contour de chaque
// pièce en pixels et désigne des cotes écrites ; packages/core cale l'échelle et calcule les
// surfaces, comparées ici à des surfaces connues. Sert à chiffrer la précision avant d'écrire
// l'écran. Rien n'est enregistré en base.
//
// Appels payants : accord du responsable d'abord. Depuis supabase/functions/tender-sheet :
//   deno run --allow-net --allow-env --allow-read --allow-write eval/contours.ts
//     [--passes=2] [--cas=plain-pied] [--vrais=/dossier] [--sortie=rapport.json] [--effort=medium]
// `--vrais` : dossier de vrais plans (jamais versionnés) avec un contours.json au même format.
// `--sortie` : écrit aussi, à côté, une page HTML par lecture avec les contours sur le plan.
import {
  measureContour,
  measureGapBp,
  parseContour,
  planScaleFromAnchors,
  type PlanAnchor,
} from "../../../../packages/core/src/plan-measure.ts";
import { llmConfig, planModel, reasoningFor } from "../../_shared/ai.ts";
import { costLine, Spending } from "../../_shared/eval-cost.ts";
import { CONTOUR_SCHEMA, CONTOUR_SYSTEM, contourUserContent } from "../contours.ts";

type Case = {
  id: string;
  note: string;
  fichier: string;
  largeur: number;
  hauteur: number;
  /** Surface connue, ou null : on vérifie seulement que la pièce est tracée. */
  pieces: { nom: string; surface_m2: number | null }[];
  /** Pièces relevées sur ce plan, données au tracé (ADR 0335) ; absent : rien n'est donné. */
  releve?: string[];
  dossier: string;
};

const args = new Map(
  Deno.args.map((a) => {
    const [key, value] = a.replace(/^--/, "").split("=");
    return [key, value ?? "true"] as const;
  }),
);
const passes = Math.max(1, Number(args.get("passes") ?? 1));
const only = args.get("cas")?.split(",");
const realDir = args.get("vrais");
const outputPath = args.get("sortie");
// `--sans-releve` : tracé sans la liste des pièces relevées, pour comparer.
const withRooms = args.get("sans-releve") !== "true";
const model = args.get("modele") ?? planModel();
const effort = (args.get("effort") ?? "medium") as "low" | "medium" | "high";

const here = new URL(".", import.meta.url);
const load = async (path: string, dossier: string): Promise<Case[]> =>
  (JSON.parse(await Deno.readTextFile(path)) as Omit<Case, "dossier">[]).map((c) => ({
    ...c,
    dossier,
  }));
const cases = [
  ...(await load(new URL("contours.json", here).pathname, new URL("plans", here).pathname)),
  ...(realDir ? await load(`${realDir}/contours.json`, realDir) : []),
].filter((c) => !only || only.includes(c.id));

const plain = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const llm = llmConfig();
if (!llm) throw new Error("Variable manquante : ANTHROPIC_API_KEY");
const spending = new Spending();
spending.track(llm.client);

type Row = {
  id: string;
  pass: number;
  secondes: number;
  jetons: [number, number];
  echelle: { mmParPixel: number; cotes: number; ecartBp: number } | null;
  cotesDonnees: number;
  pieces: { nom: string; attendu: number | null; estime: number | null; ecartBp: number | null }[];
  erreur?: string;
};
const rows: Row[] = [];

for (let pass = 1; pass <= passes; pass++) {
  for (const c of cases) {
    const bytes = await Deno.readFile(`${c.dossier}/${c.fichier}`);
    const started = Date.now();
    const row: Row = {
      id: c.id,
      pass,
      secondes: 0,
      jetons: [0, 0],
      echelle: null,
      cotesDonnees: 0,
      pieces: [],
    };
    try {
      const reasoning = reasoningFor(model);
      const response = await llm.client.messages.create(
        {
          model,
          max_tokens: 16000,
          thinking: reasoning.thinking,
          system: [{ type: "text", text: CONTOUR_SYSTEM }],
          messages: [
            {
              role: "user",
              content: contourUserContent(
                bytes,
                c.largeur,
                c.hauteur,
                withRooms ? (c.releve ?? []) : [],
              ),
            },
          ],
          output_config: {
            ...(reasoning.effort ? { effort } : {}),
            format: { type: "json_schema", schema: CONTOUR_SCHEMA },
          },
        },
        { timeout: 140_000, maxRetries: 0 },
      );
      row.jetons = [response.usage?.input_tokens ?? 0, response.usage?.output_tokens ?? 0];
      const text = response.content.find((b) => b.type === "text")?.text ?? "";
      const data = JSON.parse(text) as {
        cotes: { x1: number; y1: number; x2: number; y2: number; valeur_cm: number }[];
        pieces: { nom: string; contour: string }[];
      };
      const anchors: PlanAnchor[] = data.cotes.map((k) => ({
        a: { x: k.x1, y: k.y1 },
        b: { x: k.x2, y: k.y2 },
        mm: Math.round(k.valeur_cm * 10),
      }));
      row.cotesDonnees = anchors.length;
      const scale = planScaleFromAnchors(anchors);
      row.echelle = scale
        ? {
            mmParPixel: Math.round(scale.mmPerPx * 1000) / 1000,
            cotes: scale.anchors,
            ecartBp: scale.spreadBp,
          }
        : null;
      const traced = data.pieces.map((p) => {
        const points = parseContour(p.contour, c.largeur, c.hauteur);
        const measured = points && scale ? measureContour(points, scale) : null;
        return { nom: p.nom, points, m2: measured ? measured.areaCm2 / 10_000 : null };
      });
      const free = [...traced];
      for (const expected of c.pieces) {
        const i = free.findIndex((t) => plain(t.nom) === plain(expected.nom));
        const found = i < 0 ? null : free.splice(i, 1)[0]!;
        row.pieces.push({
          nom: expected.nom,
          attendu: expected.surface_m2,
          estime: found?.m2 ?? null,
          ecartBp:
            found?.m2 != null && expected.surface_m2 !== null
              ? measureGapBp(found.m2, expected.surface_m2)
              : null,
        });
      }
      for (const extra of free) {
        row.pieces.push({ nom: extra.nom, attendu: null, estime: extra.m2, ecartBp: null });
      }
      if (outputPath) {
        // Contours sur le plan, pour les relire à l'œil.
        const polys = traced
          .filter((t) => t.points)
          .map(
            (t) =>
              `<polygon points="${t.points!.map((p) => `${p.x},${p.y}`).join(" ")}" fill="rgba(245,158,11,0.25)" stroke="#b45309" stroke-width="4"/><text x="${t.points![0]!.x + 12}" y="${t.points![0]!.y + 34}" font-size="28" font-family="Arial" fill="#b45309">${t.nom} ${t.m2 ?? "?"} m²</text>`,
          )
          .join("");
        const lines = anchors
          .map(
            (k) =>
              `<line x1="${k.a.x}" y1="${k.a.y}" x2="${k.b.x}" y2="${k.b.y}" stroke="#15803d" stroke-width="6"/><text x="${k.a.x}" y="${k.a.y - 10}" font-size="26" font-family="Arial" fill="#15803d">${k.mm / 10} cm</text>`,
          )
          .join("");
        await Deno.writeTextFile(
          outputPath.replace(/\.json$/, `-${c.id}-${pass}.html`),
          `<html><body style="margin:0"><div style="position:relative;width:${c.largeur}px;height:${c.hauteur}px"><img src="file://${c.dossier}/${c.fichier}" width="${c.largeur}" height="${c.hauteur}"><svg style="position:absolute;inset:0" width="${c.largeur}" height="${c.hauteur}">${polys}${lines}</svg></div></body></html>`,
        );
      }
    } catch (error) {
      row.erreur = error instanceof Error ? error.message.slice(0, 200) : String(error);
    }
    row.secondes = Math.round((Date.now() - started) / 1000);
    rows.push(row);
    const gaps = row.pieces
      .filter((p) => p.ecartBp !== null)
      .map((p) => Math.abs(p.ecartBp!) / 100);
    console.log(
      `${c.id} (passe ${pass}) : échelle ${row.echelle ? `${row.echelle.mmParPixel} mm/px sur ${row.echelle.cotes}/${row.cotesDonnees} cotes (écart ${row.echelle.ecartBp / 100} %)` : `non calée (${row.cotesDonnees} cotes)`} — ${row.pieces.map((p) => `${p.nom} ${p.estime ?? "—"}${p.attendu !== null ? `/${p.attendu}${p.ecartBp !== null ? ` (${p.ecartBp > 0 ? "+" : ""}${p.ecartBp / 100} %)` : ""}` : ""}`).join(" ; ")} — écart moyen ${gaps.length ? (gaps.reduce((a, b) => a + b, 0) / gaps.length).toFixed(1) : "?"} % — ${row.secondes} s${row.erreur ? ` — ${row.erreur}` : ""}`,
    );
  }
}
console.log(costLine(spending));
if (outputPath)
  await Deno.writeTextFile(outputPath, JSON.stringify({ modele: model, effort, rows }, null, 2));
