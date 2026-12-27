import "server-only";
import {
  COMMON_TRADE,
  DOCUMENT_COLORS,
  DEFAULT_LIBRARY_SETTINGS,
  documentStyle,
  dpgfUnit,
  experienceYearsOf,
  firstOfMonth,
  formatSiret,
  FORMES_JURIDIQUES,
  markOptions,
  MEMO_MAX_WORKERS,
  type MemoLine,
  parisToday,
  parseCatalogue,
  type PricedCatalogueWork,
  priceCatalogue,
  searchText,
  tenderPricer,
  tradesOfRows,
} from "@menao/core";
import type { MemoData } from "@menao/documents/memo-docx";
import { phoneNumber } from "@menao/documents";
import { fr } from "@/i18n/fr";
import { documentLogoUrl } from "@/lib/documents/logo";
import type { createClient } from "@/lib/supabase/server";
import { loadLibrary, loadMenaoTrades } from "./library";
import { getTender, getTenderRooms, type TenderLine } from "./tenders";

type Client = Awaited<ReturnType<typeof createClient>>;
const t = fr.pro.tenders.memo;
const MAX_PHOTOS = 4;
const MAX_REFERENCES = 6;

/** Ce que reçoit l'écran : le dossier et l'entreprise, sans aucune mise en forme. */
export type MemoPayload = Pick<MemoData, "project" | "company" | "rooms" | "colors"> & {
  lines: MemoLine[];
  companyTrades: string[];
  settings: { workers: number; team: string; equipment: string[]; references: string };
  /** Déjà enregistrés une fois : le matériel coché est alors le sien. */
  saved: boolean;
  logoUrl: string | null;
  photoUrls: string[];
};

const dateLong = (iso: string) =>
  firstOfMonth(
    new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "Europe/Paris",
    }),
  );

/**
 * Temps de pose de chaque poste, pour une unité : celui de l'ouvrage repris (bibliothèque de
 * l'entreprise, puis MENAO). Un prix saisi à la main ou tiré d'un ancien devis n'en porte pas : on
 * prend alors le temps de l'ouvrage MENAO qui répond au poste. Un poste sans prix reste sans temps,
 * MENAO y a déjà cherché un ouvrage sans en trouver.
 */
async function hoursByLine(
  supabase: Client,
  artisanId: string,
  lines: readonly TenderLine[],
): Promise<Map<string, number>> {
  const hours = new Map<string, number>();
  const posts = lines.filter((l) => l.kind === "poste" && l.unit_price_ht_cents !== null);
  if (posts.length === 0) return hours;
  const [library, { trades, catalogue }] = await Promise.all([
    loadLibrary(supabase, { seed: false }).catch(() => null),
    loadMenaoTrades(supabase, artisanId),
  ]);
  const byWork = new Map<string, number>();
  const learn = (designation: string, hoursMilli: number) => {
    const key = searchText(designation);
    if (hoursMilli > 0 && !byWork.has(key)) byWork.set(key, hoursMilli);
  };
  for (const work of library?.works ?? []) learn(work.designation, work.pricing.labor.hoursMilli);

  // Seul le temps compte ici : un prix de l'heure à régler ne doit pas cacher les ouvrages.
  const settings = { ...(library?.settings ?? DEFAULT_LIBRARY_SETTINGS), hourPriceCents: 5000 };
  const read = new Map<string, Promise<PricedCatalogueWork[]>>();
  const worksOf = (trade: string) => {
    const known = read.get(trade);
    if (known) return known;
    const works = Promise.resolve(
      supabase.rpc("artisan_menao_catalogue", { p_trade_code: trade }),
    ).then(({ data, error }) => {
      const found = error ? [] : priceCatalogue(parseCatalogue(data, trade), settings);
      for (const work of found) learn(work.designation, work.hoursMilli);
      return found;
    });
    read.set(trade, works);
    return works;
  };
  const lineTrades = tradesOfRows(lines);
  const tradesOf = new Map(lines.map((line, at) => [line.id, lineTrades[at] ?? []]));
  const give = () => {
    for (const { id, price_reference } of posts) {
      const found = price_reference ? byWork.get(searchText(price_reference)) : undefined;
      if (found) hours.set(id, found);
    }
  };
  give();
  if (!catalogue) return hours;
  const codes = trades.map((trade) => trade.code);
  const near = new Set([...lineTrades.flat(), COMMON_TRADE]);
  const missing = () => posts.some((l) => l.price_source === "menao" && !hours.has(l.id));
  // Les métiers des lots d'abord ; les autres seulement si un ouvrage repris n'y est pas.
  for (const some of [codes.filter((c) => near.has(c)), codes.filter((c) => !near.has(c))]) {
    if (!missing()) break;
    await Promise.all([...some, COMMON_TRADE].map(worksOf));
    give();
  }
  const left = posts.filter((l) => !hours.has(l.id));
  const followed = trades.filter((trade) => trade.mine).map((trade) => trade.code);
  const found = await tenderPricer(
    [],
    followed,
    worksOf,
  )(
    left.map((l) => ({
      designation: l.designation,
      unit: dpgfUnit(l.unit_label ?? ""),
      trade: tradesOf.get(l.id),
    })),
  );
  left.forEach((line, at) => {
    const time = byWork.get(searchText(found[at]?.reference ?? ""));
    if (time) hours.set(line.id, time);
  });
  return hours;
}

/** Assurances vérifiées par MENAO, qualifications RGE et certifications, en cours de validité. */
async function proofsOf(supabase: Client, artisanId: string, today: string) {
  const [documents, rge, certifications] = await Promise.all([
    supabase
      .from("artisan_documents")
      .select("type, assureur, numero, date_fin")
      .eq("artisan_id", artisanId)
      .in("type", ["decennale", "rc_pro"])
      .eq("status", "valide")
      .order("type"),
    supabase
      .from("artisan_rge_qualifications")
      .select("nom_qualification, organisme, date_fin")
      .eq("artisan_id", artisanId)
      .gte("date_fin", today)
      .order("nom_qualification"),
    supabase
      .from("certifications")
      .select("type, numero, date_fin")
      .eq("artisan_id", artisanId)
      .not("verified_at", "is", null),
  ]);
  const numbered = (who: string | null, number: string | null) =>
    [who, number && t.number(number)].filter(Boolean).join(", ");
  const until = (date: string | null) => (date ? dateLong(date) : "");
  const current = <T extends { date_fin: string | null }>(rows: readonly T[] | null) =>
    (rows ?? []).filter((row) => !row.date_fin || row.date_fin >= today);
  const seen = new Set<string>();
  return [
    ...current(documents.data).map((d) => [
      d.type === "decennale" ? t.proofs.decennale : t.proofs.rcPro,
      numbered(d.assureur, d.numero),
      until(d.date_fin),
    ]),
    ...current(rge.data).map((q) => [
      t.proofs.rge(q.nom_qualification ?? ""),
      q.organisme ?? "",
      until(q.date_fin),
    ]),
    ...current(certifications.data).map((c) => [
      fr.certificationTypes[c.type],
      numbered(null, c.numero),
      until(c.date_fin),
    ]),
  ]
    .map(([what = "", who = "", date = ""]) => [what, who, date] as const)
    .filter((row) => !seen.has(row.join("|")) && seen.add(row.join("|")));
}

/** Chantiers terminés dans MENAO : travaux, ville et année, jamais le nom du client. */
async function finishedSites(supabase: Client, artisanId: string): Promise<string> {
  const { data } = await supabase
    .from("chantiers")
    .select("title, ville_nom, start_at")
    .eq("artisan_id", artisanId)
    .in("status", ["receptionne", "cloture"])
    .not("title", "is", null)
    .order("start_at", { ascending: false, nullsFirst: false })
    .limit(MAX_REFERENCES);
  const lines = (data ?? []).map((c) =>
    [c.title, c.ville_nom, c.start_at?.slice(0, 4)].filter(Boolean).join(", "),
  );
  return [...new Set(lines)].join("\n");
}

/** Tout ce que MENAO sait pour écrire un mémoire technique (F-401, ADR 0570). */
export async function loadMemo(supabase: Client, id: string): Promise<MemoPayload | null> {
  const found = await getTender(supabase, id);
  if (!found) return null;
  const { tender, lines } = found;
  const artisanId = tender.artisan_id;
  const today = parisToday();
  const [
    { data: artisan },
    { data: trades },
    { data: style },
    { data: photos },
    { data: documents },
    { data: link },
    { data: members },
    // La table arrive avec la migration de F-401 : lue à part, son absence ne bloque rien.
    { data: own },
    {
      data: { user },
    },
    hours,
    proofs,
    references,
  ] = await Promise.all([
    supabase
      .from("artisans")
      .select(
        "user_id, raison_sociale, nom_commercial, forme_juridique_code, siret, adresse_ligne, adresse_code_postal, adresse_commune, date_creation_entreprise, experience_years, presentation, logo_path",
      )
      .eq("id", artisanId)
      .maybeSingle(),
    supabase.from("artisan_trades").select("trade_code, trades(label)").eq("artisan_id", artisanId),
    supabase
      .from("artisan_pricing_settings")
      .select("document_template, document_color")
      .maybeSingle(),
    supabase
      .from("artisan_photos")
      .select("storage_path")
      .eq("artisan_id", artisanId)
      .order("sort_order")
      .limit(MAX_PHOTOS),
    supabase.from("tender_documents").select("name").eq("tender_id", id).order("created_at"),
    supabase.from("tenders").select("plan_tender_id").eq("id", id).maybeSingle(),
    supabase
      .from("artisan_members")
      .select("id")
      .eq("artisan_id", artisanId)
      .is("suspended_at", null),
    supabase
      .from("artisan_memo_settings")
      .select("workers, team, equipment, site_references")
      .maybeSingle(),
    supabase.auth.getUser(),
    hoursByLine(supabase, artisanId, lines),
    proofsOf(supabase, artisanId, today),
    finishedSites(supabase, artisanId),
  ]);
  if (!artisan) return null;
  const planId = tender.source_kind === "plan" ? id : link?.plan_tender_id;
  const owner = user && user.id === artisan.user_id;
  const [rooms, plan, { data: profile }, logoUrl] = await Promise.all([
    planId ? getTenderRooms(supabase, planId) : [],
    planId && planId !== id
      ? supabase.from("tenders").select("plan_files").eq("id", planId).maybeSingle()
      : { data: tender },
    // Un chef d'équipe ne lit pas le contact du patron : il l'ajoute dans Word.
    owner
      ? supabase
          .from("profiles")
          .select("first_name, last_name, phone")
          .eq("user_id", user.id)
          .maybeSingle()
      : { data: null },
    documentLogoUrl(supabase, artisan.logo_path),
  ]);
  const name = artisan.nom_commercial ?? artisan.raison_sociale ?? "";
  const leader = [profile?.first_name, profile?.last_name].filter(Boolean).join(" ") || null;
  const years = experienceYearsOf(
    artisan.experience_years,
    artisan.date_creation_entreprise,
    today,
  );
  const address = [
    artisan.adresse_ligne,
    [artisan.adresse_code_postal, artisan.adresse_commune].filter(Boolean).join(" "),
  ]
    .filter(Boolean)
    .join(", ");
  const labels = (trades ?? []).flatMap((row) => row.trades?.label ?? []);
  const facts: [string, string | null][] = [
    [t.facts.legalName, artisan.raison_sociale === name ? null : artisan.raison_sociale],
    [t.facts.form, FORMES_JURIDIQUES[artisan.forme_juridique_code ?? ""] ?? null],
    [t.facts.siret, artisan.siret && formatSiret(artisan.siret)],
    [t.facts.address, address || null],
    [t.facts.trades, labels.join(", ") || null],
    [t.facts.since, artisan.date_creation_entreprise?.slice(0, 4) ?? null],
    [t.facts.experience, years ? t.facts.years(years) : null],
  ];
  const area = rooms.reduce((sum, room) => sum + (room.area_cm2 ?? 0), 0);
  const planFiles = Array.isArray(plan.data?.plan_files) ? plan.data.plan_files : [];
  const names = [
    tender.source_kind === "plan" ? null : tender.source_name,
    ...(documents ?? []).map((d) => d.name),
    ...planFiles.map((f) => (f as { name?: string } | null)?.name ?? null),
  ].filter((n): n is string => !!n);
  const { color } = documentStyle({
    template: style?.document_template,
    color: style?.document_color,
  });
  return {
    project: {
      name: tender.name,
      client: tender.client_name,
      dueOn: tender.due_on && dateLong(tender.due_on),
      documents: [...new Set(names)],
    },
    company: {
      name,
      facts: facts.filter((fact): fact is [string, string] => !!fact[1]),
      presentation: artisan.presentation?.trim() || null,
      leader,
      contact: [profile?.phone && phoneNumber(profile.phone), owner ? user.email : null].filter(
        (c): c is string => !!c,
      ),
      proofs,
    },
    companyTrades: (trades ?? []).map((row) => row.trade_code),
    // Le mémoire décrit l'offre de base : ni ouvrage ni durée pour une option (F-414).
    lines: markOptions(lines)
      .filter((l) => !l.isOption)
      .map((l) => ({
        id: l.id,
        kind: l.kind,
        lot: l.lot,
        code: l.code,
        designation: l.designation,
        unitLabel: l.unit_label,
        quantityMilli: l.quantity_milli,
        unitPriceHtCents: l.unit_price_ht_cents,
        work: l.price_source === "devis" ? null : l.price_reference,
        hoursMilli: hours.get(l.id) ?? null,
      })),
    rooms:
      area > 0
        ? {
            count: rooms.length,
            area: t.area((area / 10_000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })),
          }
        : null,
    settings: {
      workers: own?.workers ?? Math.min(MEMO_MAX_WORKERS, 1 + (members ?? []).length),
      team: own?.team || (leader ? t.leaderLine(leader) : ""),
      equipment: own?.equipment ?? [],
      references: own?.site_references || references,
    },
    saved: !!own,
    colors: DOCUMENT_COLORS[color],
    logoUrl,
    photoUrls: (photos ?? []).map(
      (p) => supabase.storage.from("portfolio").getPublicUrl(p.storage_path).data.publicUrl,
    ),
  };
}
