import {
  frenchSpacing,
  NOTE_SHOPS,
  noteHours,
  noteQuantity,
  noteShopping,
  noteTime,
  noteToBuy,
  noteTools,
  type QuoteNote,
} from "@menao/core";
import { fr } from "@/i18n/fr";

const t = fr.proNote;
const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const safe = (text: string) => frenchSpacing(text).replace(/[&<>"]/g, (c) => ENTITIES[c] ?? c);
const list = (items: readonly string[], tag: "ul" | "ol" = "ul") =>
  items.length ? `<${tag}>${items.map((item) => `<li>${safe(item)}</li>`).join("")}</${tag}>` : "";
const line = (label: string, items: readonly string[]) =>
  items.length ? `<p class="s"><b>${label}</b> ${safe(items.join(", "))}</p>` : "";

/** La note à imprimer depuis le téléphone (F-470), sans aucun montant : elle part au chantier. */
export function technicalNoteHtml(note: QuoteNote, title: string, city: string | null): string {
  const { hoursMilli, days } = noteTime(note);
  const posts = new Map(note.posts.map((post) => [post.key, post]));
  const steps = note.order.map((step, at) => {
    const body = step.keys.flatMap((key) => {
      const post = posts.get(key);
      if (!post) return [];
      const crew = post.people > 1 ? `, ${t.people(post.people)}` : "";
      return `<article><h3>${safe(post.title)}${post.isOption ? ` ${t.option}` : ""}<span>${noteHours(post.hoursMilli)}${crew}</span></h3>
<p class="s"><b>${noteQuantity(post.quantityMilli, post.unit)}</b>${post.calculation ? ` · ${safe(post.calculation)}` : ""}</p>
${list(post.steps, "ol")}${post.drying ? `<p>${safe(post.drying)}</p>` : ""}${post.watch.length ? `<div class="w"><b>${t.watch}</b>${list(post.watch)}</div>` : ""}
${line(
  t.materials,
  post.materials.map((m) => `${m.name} (${noteQuantity(m.quantityMilli, m.unit)})`),
)}${line(t.toolsOf, post.tools)}</article>`;
    });
    // Le titre reste avec son premier poste : jamais seul en bas de page.
    const [first = "", ...rest] = body;
    return `<div class="k"><h2>${at + 1}. ${safe(step.title)}</h2>${first}</div>${rest.join("")}`;
  });
  const shopping = noteShopping(note).map(
    (group) =>
      `<h3>${safe(group.supplier ?? NOTE_SHOPS[group.shop].label)}</h3><table>${group.items
        .map(
          (item) =>
            `<tr><td>${safe(item.name)}${item.reference ? ` (${safe(t.reference(item.reference))})` : ""}</td><td>${safe(noteToBuy(item))}</td></tr>`,
        )
        .join("")}</table>`,
  );
  const tools = noteTools(note);
  return `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><style>
@page{margin:14mm}body{font:11pt/1.4 -apple-system,Roboto,sans-serif;color:#111;margin:0}
h1{font-size:20pt;margin:0}h2{font-size:14pt;margin:16pt 0 6pt}h3{font-size:11pt;margin:8pt 0 2pt;display:flex;justify-content:space-between;gap:12pt}
p{margin:2pt 0}ul,ol{margin:4pt 0;padding-left:16pt}.k{break-inside:avoid}article{break-inside:avoid;padding-bottom:6pt;border-bottom:1px solid #ddd}
.s{font-size:10pt;color:#444}.w{border:1px solid #ddd;border-radius:6pt;padding:5pt 8pt;margin:5pt 0}
table{width:100%;border-collapse:collapse}td{padding:3pt 0;border-bottom:1px solid #eee;vertical-align:top}td:last-child{text-align:right;font-weight:600;padding-left:12pt}
.c{columns:2}h2,h3{break-after:avoid}</style></head><body>
<h1>${t.title}</h1><p>${safe([title, city].filter(Boolean).join(", "))}</p>
<p><b>${t.time} : ${t.days(days)}</b> (${t.timeHint(noteHours(hoursMilli), note.crew)})</p>
${note.free ? `<p>${safe(note.free).replace(/\n/g, "<br>")}</p>` : ""}
${steps.join("")}<h2>${t.shopping}</h2>${shopping.join("") || `<p>${t.nothingToBuy}</p>`}
${tools.length ? `<h2>${t.tools}</h2><div class="c">${list(tools)}</div>` : ""}</body></html>`;
}
