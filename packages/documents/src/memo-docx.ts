/**
 * Mémoire technique d'un appel d'offres (F-401, ADR 0570), en Word : l'entreprise, le dossier, la
 * méthode de chaque lot, la réponse au CCTP et le planning. Ce que MENAO ne sait pas est écrit
 * « [À compléter : …] », surligné ; aucun prix n'y figure. Les faits viennent de `tender-memo.ts`
 * (core) ; seul ce module écrit des phrases.
 */
import type { MemoLot, MemoPlanRow, MemoRequirement, MemoStandard } from "../../core/src/index.ts";
import { formatQuantity } from "../../core/src/quote.ts";
import {
  type Cell,
  DOCX_CONTENT,
  type DocxImage,
  DocxMedia,
  buildDocx,
  linkTo,
  paragraph,
  richRuns,
  run,
  table,
} from "./docx.ts";

export type MemoData = {
  project: { name: string; client: string | null; dueOn: string | null; documents: string[] };
  company: {
    name: string;
    /** Identité : forme, SIRET, adresse, métiers, création… */
    facts: readonly (readonly [label: string, value: string])[];
    presentation: string | null;
    leader: string | null;
    contact: string[];
    /** Assurances et qualifications : intitulé, organisme et numéro, validité. */
    proofs: readonly (readonly [what: string, who: string, until: string])[];
  };
  team: { workers: number; text: string };
  equipment: readonly string[];
  references: readonly string[];
  lots: readonly (MemoLot & { days: number | null; steps: string[]; checks: string[] })[];
  planning: { rows: readonly MemoPlanRow[]; days: number };
  /** Dates en toutes lettres : premier et dernier jours, si le début est connu. */
  dates: { from: string; to: string | null } | null;
  /** Pièces lues sur les plans. */
  rooms: { count: number; area: string } | null;
  requirements: readonly MemoRequirement[];
  moreRequirements: number;
  standards: readonly MemoStandard[];
  /** Couleur des documents de l'entreprise, avec dièse, et sa teinte pâle. */
  colors: { hex: string; soft: string };
};
export type MemoAssets = { logo: DocxImage | null; photos: readonly DocxImage[] };

const plural = (count: number, one: string, many = `${one}s`) =>
  `${count.toLocaleString("fr-FR")}\u00a0${count > 1 ? many : one}`;

export const MEMO_TEXTS = {
  title: "Mémoire technique",
  review:
    "[[À relire avant l'envoi. Complétez les passages en jaune, corrigez ce qui ne vous ressemble pas, puis supprimez cet encadré.]]",
  todoMark: "À compléter",
  todo: (what: string) => `[[À compléter : ${what}]]`,
  cover: {
    client: "Maître d'œuvre",
    due: "Remise des offres",
    lots: "Lots",
    company: "Entreprise",
  },
  summary: "Sommaire",
  sections: {
    company: "Notre entreprise",
    project: "Votre projet",
    means: "Équipe et matériel",
    method: "Méthode d'exécution",
    answer: "Réponse au cahier des charges",
    standards: "Règles de l'art",
    planning: "Planning",
    safety: "Sécurité, propreté et déchets",
    handover: "Réception et garanties",
    annexes: "Pièces jointes",
  },
  company: {
    presentation:
      "présentez votre entreprise en trois phrases (métier, clients, façon de travailler)",
    proofs: "Assurances et qualifications",
    proofHead: ["Document", "Organisme et numéro", "Valable jusqu'au"],
    noProofs: "assurance décennale (assureur, numéro de contrat, date de fin)",
    references: "Chantiers de référence",
    noReferences: "trois chantiers proches de celui-ci (travaux, ville, année)",
    photos: "Quelques réalisations",
  },
  project: {
    lots: (count: number, posts: number) =>
      `Notre offre porte sur ${plural(count, "lot")} et ${plural(posts, "poste")}, chiffrés d'après les pièces du dossier.`,
    documents: "Pièces étudiées",
    rooms: (count: number, area: string) =>
      `Les plans ont été mesurés pièce par pièce : ${plural(count, "pièce")}, ${area} au total.`,
    head: ["Lot", "Postes", "Principaux ouvrages"],
    constraints:
      "contraintes de ce chantier : accès, stationnement, occupation du logement, horaires",
  },
  means: {
    workers: (count: number) =>
      `${plural(count, "personne")} ${count > 1 ? "travaillent" : "travaille"} sur ce chantier.`,
    team: "nom, rôle et expérience de chaque personne",
    leader: (name: string) => `Interlocuteur unique, de la visite à la réception : ${name}.`,
    noLeader: "interlocuteur du chantier et son téléphone",
    equipment: "Matériel mobilisé",
    noEquipment: "outillage et véhicules prévus pour ce chantier",
  },
  method: {
    site: "Organisation du chantier",
    siteSteps: [
      "Visite du site avant de commencer : accès, stockage, coupures d'eau et d'électricité.",
      "État des lieux des ouvrages conservés, avec photos.",
      "Protection des sols, des circulations et des équipements en place.",
      "Présence aux réunions de chantier et réponse écrite aux demandes du maître d'œuvre.",
      "Tout changement est chiffré et accepté par écrit avant d'être exécuté.",
    ],
    head: ["Ouvrage", "Quantité", "Ce que nous posons"],
    more: (count: number) =>
      `Et ${plural(count, "autre poste", "autres postes")}, au détail dans le DPGF.`,
    steps: "Étapes",
    checks: "Nos contrôles",
    noSteps: "étapes d'exécution de ce lot",
    asDescribed: "Selon le DPGF",
    brands: "marques et gammes proposées pour ce lot",
  },
  answer: {
    intro:
      "Chaque article ci-dessous fixe une marque, une performance ou un échantillon. Nous indiquons le produit proposé.",
    head: ["Article", "Ce que demande le cahier des charges", "Notre réponse"],
    page: (page: number) => `page ${page}`,
    product: "produit, marque et référence",
    more: (count: number) =>
      `${plural(count, "autre article demande", "autres articles demandent")} aussi une réponse.`,
  },
  standards: {
    cited:
      "Les travaux suivent les textes ci-dessous et les prescriptions des fabricants. Ceux que cite le cahier des charges sont signalés.",
    usual:
      "Les travaux suivent les pièces du marché, les prescriptions des fabricants et les textes ci-dessous.",
    head: ["Texte", "Objet"],
    inSpecs: "cité au cahier des charges",
  },
  planning: {
    total: (days: number, workers: number) =>
      `Durée estimée : ${plural(days, "jour ouvré", "jours ouvrés")} avec ${plural(workers, "personne")}, un lot après l'autre.`,
    from: (from: string, to: string | null) =>
      to
        ? `Début possible le ${from}, fin prévue le ${to}, hors jours fériés et intempéries.`
        : `Début possible le ${from}.`,
    noStart: "date de début possible",
    unknown: "durée des travaux, lot par lot",
    drying: "Les temps de séchage et l'intervention des autres lots s'ajoutent à cette durée.",
    lot: "Lot",
    duration: "Durée",
    day: (day: number) => `J${day}`,
    week: (from: number) => `S${from}`,
    days: (days: number) => `${days}\u00a0j`,
    noDays: "durée",
  },
  safety: {
    title: "Sécurité",
    steps: [
      "Protections individuelles portées par toute l'équipe, selon la tâche.",
      "Échafaudages et protections collectives en place avant tout travail en hauteur.",
      "Lecture des diagnostics remis (amiante, plomb) avant toute dépose ou tout perçage.",
      "Outils de découpe et de ponçage reliés à une aspiration.",
    ],
    specific: "mesures propres à ce site",
    clean: "Propreté et déchets",
    waste: [
      "Zone de travail rangée et nettoyée chaque soir.",
      "Déchets triés sur place : gravats, bois, métaux, plâtre, cartons et plastiques.",
      "Bons de dépôt conservés et remis sur demande.",
    ],
    site: "déchèterie ou point de collecte utilisé (nom et commune)",
  },
  handover: {
    steps: [
      "Contrôle de nos ouvrages avec le maître d'œuvre avant la réception.",
      "Réserves écrites au procès-verbal et levées à la date convenue.",
      "Notices, fiches techniques et consignes d'entretien remises à la réception.",
    ],
    // Garanties légales déjà présentées aux clients à la réception (ADR 0040) : mêmes durées.
    guarantees:
      "À compter de la réception : garantie de parfait achèvement d'un an, garantie de bon fonctionnement des équipements de deux ans et garantie décennale de dix ans.",
  },
  annexes: {
    dpgf: "DPGF complété",
    sheets: "fiches techniques des produits proposés",
  },
  page: ["Page", "sur"],
} as const;
const T = MEMO_TEXTS;

const MAX_COLUMNS = 16;
/** Jusqu'à trois semaines, le planning se lit au jour. */
const DAILY = 15;

/** Colonnes du planning : un jour, une semaine, ou plusieurs quand le chantier est long. */
export function memoScale(days: number): { columns: number; span: number } {
  if (days <= DAILY) return { columns: Math.max(1, days), span: 1 };
  const weeks = Math.ceil(days / 5);
  const each = Math.ceil(weeks / MAX_COLUMNS);
  return { columns: Math.ceil(weeks / each), span: each * 5 };
}

/** Le fichier Word, et le nombre de passages laissés à l'artisan. */
export function renderMemoDocx(
  data: MemoData,
  assets: MemoAssets,
): { bytes: Uint8Array; todos: number } {
  const { company, project, lots } = data;
  const primary = data.colors.hex.replace("#", "").toUpperCase();
  const soft = data.colors.soft.replace("#", "").toUpperCase();
  const border = "DDE1E8";
  const media = new DocxMedia();
  const body: string[] = [];
  const sections: { name: string; anchor: string }[] = [];
  let lists = 0;

  const text = (value: string, options: Parameters<typeof paragraph>[1] = {}) =>
    body.push(paragraph(richRuns(value), options));
  const todo = (what: string) => text(T.todo(what));
  const bullets = (items: readonly string[]) => {
    for (const item of items) text(item, { bullet: true });
  };
  const numbered = (items: readonly string[]) => {
    const list = ++lists + 1;
    for (const item of items) text(item, { numbered: list });
  };
  const heading = (name: string) => {
    const anchor = `partie${sections.length + 1}`;
    body.push(
      paragraph(run(`${sections.length + 1}. ${name}`), {
        style: "Heading1",
        // La couverture garde sa page.
        pageBreakBefore: sections.length === 0,
        bookmark: { id: sections.length + 1, name: anchor },
      }),
    );
    sections.push({ name, anchor });
  };
  const sub = (name: string) => body.push(paragraph(run(name), { style: "Heading2" }));
  const label = (name: string) =>
    body.push(paragraph(run(name, { bold: true }), { keepNext: true, before: 160, after: 60 }));
  const gap = () => body.push(paragraph("", { after: 60 }));
  const cell = (
    value: string,
    style: Parameters<typeof run>[1] = {},
    more: Partial<Cell> = {},
  ) => ({
    content: paragraph(richRuns(value, style), { style: "Cell" }),
    ...more,
  });
  const share = (...parts: number[]) => {
    const total = parts.reduce((sum, p) => sum + p, 0);
    return parts.map((p) => Math.floor((DOCX_CONTENT * p) / total));
  };
  const grid = (head: readonly string[], rows: readonly (readonly Cell[])[], widths: number[]) => {
    body.push(
      table(
        [head.map((h) => cell(h, { bold: true, color: "FFFFFF" }, { fill: primary })), ...rows],
        {
          widths,
          border,
          header: true,
        },
      ),
    );
    gap();
  };

  // ------------------------------------------------------------------ 1. l'entreprise
  heading(T.sections.company);
  if (company.presentation) text(company.presentation);
  else todo(T.company.presentation);
  body.push(
    table(
      company.facts.map(([label, value]) => [
        cell(label, { bold: true }, { fill: soft }),
        cell(value),
      ]),
      { widths: share(3, 7), border },
    ),
  );
  gap();
  sub(T.company.proofs);
  if (company.proofs.length > 0) {
    grid(
      T.company.proofHead,
      company.proofs.map(([what, who, until]) => [
        cell(what, { bold: true }),
        cell(who),
        cell(until),
      ]),
      share(4, 4, 2.4),
    );
  } else todo(T.company.noProofs);
  sub(T.company.references);
  if (data.references.length > 0) bullets(data.references);
  else todo(T.company.noReferences);
  if (assets.photos.length > 0) {
    sub(T.company.photos);
    // Photos de téléphone, en hauteur : quatre par ligne ; sinon deux, plus grandes.
    const columns = assets.photos.every((p) => p.height > p.width) ? 4 : 2;
    const widths = share(...Array.from({ length: columns }, () => 1));
    const box = { width: (widths[0] ?? 0) - 200, height: 3600 };
    const cells = assets.photos.map((photo, i): Cell => ({
      content: paragraph(media.image(photo, box, `${T.company.photos} ${i + 1}`), {
        style: "Cell",
        align: "center",
      }),
      middle: true,
    }));
    const rows: Cell[][] = [];
    for (let i = 0; i < cells.length; i += columns) {
      rows.push(widths.map((_, at) => cells[i + at] ?? cell("")));
    }
    body.push(table(rows, { widths }));
    gap();
  }

  // -------------------------------------------------------------------- 2. le projet
  heading(T.sections.project);
  text(
    T.project.lots(
      lots.length,
      lots.reduce((sum, lot) => sum + lot.posts, 0),
    ),
  );
  if (data.rooms) text(T.project.rooms(data.rooms.count, data.rooms.area));
  if (project.documents.length > 0) {
    sub(T.project.documents);
    bullets(project.documents);
  }
  grid(
    T.project.head,
    lots.map((lot) => [
      cell(lot.name || T.sections.project, { bold: true }),
      cell(String(lot.posts)),
      cell(
        lot.works
          .slice(0, 3)
          .map((w) => w.designation)
          .join(" · "),
      ),
    ]),
    share(3.4, 1.2, 5.4),
  );
  todo(T.project.constraints);

  // ------------------------------------------------------------- 3. équipe et matériel
  heading(T.sections.means);
  text(T.means.workers(data.team.workers), { after: 60 });
  if (data.team.text.trim()) bullets(data.team.text.split("\n").filter((line) => line.trim()));
  else todo(T.means.team);
  if (company.leader) {
    text(T.means.leader([company.leader, ...company.contact].join(", ")));
  } else todo(T.means.noLeader);
  sub(T.means.equipment);
  if (data.equipment.length > 0) bullets(data.equipment);
  else todo(T.means.noEquipment);

  // ---------------------------------------------------------------------- 4. méthode
  heading(T.sections.method);
  sub(T.method.site);
  bullets(T.method.siteSteps);
  for (const lot of lots) {
    sub(lot.name || T.sections.method);
    // Colonne « Ce que nous posons » : seulement si un ouvrage en dit plus que le DPGF.
    const detailed = lot.works.some((work) => work.work);
    grid(
      detailed ? T.method.head : T.method.head.slice(0, 2),
      lot.works.map((work) => [
        cell(work.designation),
        cell(
          work.quantityMilli === null
            ? "—"
            : [formatQuantity(work.quantityMilli), work.unitLabel].filter(Boolean).join("\u00a0"),
        ),
        ...(detailed ? [cell(work.work ?? T.method.asDescribed)] : []),
      ]),
      detailed ? share(4.4, 1.5, 4.1) : share(8, 2),
    );
    if (lot.more > 0) text(T.method.more(lot.more));
    // Sans CCTP, rien d'autre dans le mémoire ne dit les produits posés.
    if (data.requirements.length === 0) todo(T.method.brands);
    label(T.method.steps);
    if (lot.steps.length > 0) numbered(lot.steps);
    else todo(T.method.noSteps);
    if (lot.checks.length > 0) {
      label(T.method.checks);
      bullets(lot.checks);
    }
  }

  // --------------------------------------------------------------- 5. réponse au CCTP
  if (data.requirements.length > 0) {
    heading(T.sections.answer);
    text(T.answer.intro);
    grid(
      T.answer.head,
      data.requirements.map((r) => [
        {
          content:
            paragraph(run(r.article, { bold: true }), { style: "Cell" }) +
            (r.page === null
              ? ""
              : paragraph(run(T.answer.page(r.page), { color: "5B6472" }), { style: "Cell" })),
        },
        {
          content: r.asks.map((ask) => paragraph(run(ask), { style: "Cell", after: 40 })).join(""),
        },
        cell(T.todo(T.answer.product)),
      ]),
      share(2.8, 4.6, 2.6),
    );
    if (data.moreRequirements > 0) text(T.answer.more(data.moreRequirements));
  }

  // ------------------------------------------------------------------ règles de l'art
  if (data.standards.length > 0) {
    const cited = data.standards.some((s) => s.cited);
    heading(T.sections.standards);
    text(cited ? T.standards.cited : T.standards.usual);
    grid(
      T.standards.head,
      data.standards.map((s) => [
        cell(s.number, { bold: true }),
        cell([s.title, s.cited ? T.standards.inSpecs : null].filter(Boolean).join(" · ")),
      ]),
      share(2.6, 7.4),
    );
  }

  // --------------------------------------------------------------------- planning
  heading(T.sections.planning);
  const { days } = data.planning;
  if (days > 0) {
    text(T.planning.total(days, data.team.workers), { after: 60 });
    if (data.dates) text(T.planning.from(data.dates.from, data.dates.to));
    else todo(T.planning.noStart);
    const { columns, span } = memoScale(days);
    const weeks = span / 5;
    const unknown = data.planning.rows.some((row) => row.days === null);
    const [name = 0, length = 0, rest = 0] = share(3, unknown ? 1.6 : 1, 6);
    const width = Math.floor(rest / Math.max(columns, 5));
    const center = (value: string, style: Parameters<typeof run>[1]) =>
      paragraph(run(value, style), { style: "Cell", align: "center" });
    const head = { bold: true, color: "FFFFFF" };
    body.push(
      table(
        [
          [
            cell(T.planning.lot, head, { fill: primary, middle: true }),
            cell(T.planning.duration, head, { fill: primary, middle: true }),
            ...Array.from({ length: columns }, (_, i): Cell => ({
              content: center(span === 1 ? T.planning.day(i + 1) : T.planning.week(i * weeks + 1), {
                ...head,
                size: 14,
              }),
              fill: primary,
              middle: true,
            })),
          ],
          ...data.planning.rows.map((row): Cell[] => [
            cell(row.name, { bold: true }, { middle: true }),
            row.days === null
              ? cell(T.todo(T.planning.noDays), { size: 15 }, { middle: true })
              : cell(T.planning.days(row.days), {}, { middle: true }),
            ...Array.from({ length: columns }, (_, i): Cell => {
              const busy =
                row.start !== null &&
                row.days !== null &&
                row.start < (i + 1) * span &&
                row.start + row.days > i * span;
              return { content: center("", {}), ...(busy ? { fill: primary } : {}) };
            }),
          ]),
        ],
        {
          widths: [name, length, ...Array.from({ length: columns }, () => width)],
          border,
          header: true,
          padding: [60, 60],
          height: 420,
        },
      ),
    );
    gap();
    text(T.planning.drying);
  } else {
    todo(T.planning.unknown);
    if (data.dates) text(T.planning.from(data.dates.from, null));
    else todo(T.planning.noStart);
  }

  // ----------------------------------------------------- sécurité, propreté et déchets
  heading(T.sections.safety);
  sub(T.safety.title);
  bullets(T.safety.steps);
  text(T.todo(T.safety.specific), { bullet: true });
  sub(T.safety.clean);
  bullets(T.safety.waste);
  text(T.todo(T.safety.site), { bullet: true });

  // -------------------------------------------------------------- réception, garanties
  heading(T.sections.handover);
  bullets(T.handover.steps);
  text(T.handover.guarantees);

  // ------------------------------------------------------------------- pièces jointes
  heading(T.sections.annexes);
  bullets([T.annexes.dpgf, ...company.proofs.map(([what]) => what), T.todo(T.annexes.sheets)]);

  // -------------------------------------------------- couverture, écrite en dernier
  const cover: string[] = [];
  cover.push(
    paragraph(
      assets.logo
        ? media.image(assets.logo, { width: 3400, height: 1300 }, company.name)
        : run(company.name, { bold: true, size: 32 }),
      { after: 700 },
    ),
  );
  cover.push(
    table(
      [
        [
          {
            content:
              paragraph(run(T.title, { color: "FFFFFF" }), { style: "Title" }) +
              paragraph(run(project.name, { color: "FFFFFF" }), { style: "Subtitle" }),
            fill: primary,
          },
        ],
      ],
      { widths: [DOCX_CONTENT], padding: [420, 400] },
    ),
    paragraph("", { after: 120 }),
  );
  const facts = (
    [
      [T.cover.client, project.client],
      [T.cover.due, project.dueOn],
      [
        T.cover.lots,
        lots
          .map((lot) => lot.name)
          .filter(Boolean)
          .join(" · "),
      ],
      [T.cover.company, [company.name, ...company.contact].join(" · ")],
    ] as const
  ).filter(([, value]) => value);
  cover.push(
    table(
      facts.map(([label, value]) => [
        cell(label, { bold: true }, { fill: soft }),
        cell(value ?? ""),
      ]),
      { widths: share(3, 7), border },
    ),
    paragraph("", { after: 120 }),
    table([[cell(T.review)]], { widths: [DOCX_CONTENT], border: "E0B100", padding: [120, 160] }),
    paragraph(run(T.summary, { bold: true, size: 24 }), { before: 360, after: 120 }),
    ...sections.map(({ name, anchor }, i) =>
      paragraph(linkTo(anchor, run(`${i + 1}.  ${name}`)), { after: 60 }),
    ),
  );

  const written = [...cover, ...body].join("");
  const bytes = buildDocx({
    body: written,
    media,
    primary,
    lists,
    title: `${T.title} : ${project.name}`,
    author: company.name,
    header: `${company.name} · ${T.title} · ${project.name}`,
    page: T.page,
  });
  return { bytes, todos: written.split(`[${T.todoMark}`).length - 1 };
}
