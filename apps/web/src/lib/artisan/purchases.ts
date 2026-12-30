import "server-only";
import {
  dpgfUnit,
  type DpgfUnit,
  lotTrades,
  markOptions,
  paidPrices,
  parseSupplierLines,
  priceOrigin,
  type PurchaseItem,
  purchaseLine,
  purchaseList,
  type PurchaseList,
  roleFromAppMetadata,
  type SupplierPrice,
  teamCan,
  tradesOfRows,
} from "@menao/core";
import { createClient } from "@/lib/supabase/server";
import { mustRead } from "@/lib/supabase/must-read";
import { quoteLineCosts, tradeLabels } from "./library";
import { type AskedLine, worksOfLines } from "./line-works";
import { teamContext } from "./space";
import { getTender } from "./tenders";

type Client = Awaited<ReturnType<typeof createClient>>;

/** Ce que reçoit l'écran « Fournitures à commander » (F-421). */
export type PurchasesPayload = Omit<PurchaseList, "items"> & {
  /** `paid` : ce qu'il a déjà payé pour cet article, le moins cher d'abord (F-486). */
  items: (PurchaseItem & { paid: SupplierPrice[] })[];
  title: string;
  /** Libellés des métiers présents dans la liste. */
  trades: Record<string, string>;
};

type Counted = AskedLine & { quantityMilli: number };

async function payloadOf(
  supabase: Client,
  artisanId: string,
  title: string,
  lines: readonly Counted[],
  /** Lignes que MENAO n'a pas su chiffrer : aucune ressemblance à y chercher. */
  unknown: readonly Counted[] = [],
): Promise<PurchasesPayload> {
  const [works, labels, invoiced] = await Promise.all([
    worksOfLines(supabase, artisanId, lines, { near: true }),
    tradeLabels(supabase),
    // Le patron seul lit ses factures d'achat ; pour l'équipe, la liste reste entière sans elles.
    supabase.rpc("my_supplier_lines"),
  ]);
  const paid = paidPrices(parseSupplierLines(invoiced.data));
  const list = purchaseList([
    ...lines.map((line, at) => purchaseLine(line, works[at] ?? null)),
    ...unknown.map((line) => purchaseLine(line, null)),
  ]);
  const used = new Set(list.items.map((item) => item.trade));
  return {
    ...list,
    items: list.items.map((item) => ({
      ...item,
      paid: paid({
        ...item,
        cents:
          item.totalCents === null || item.quantityMilli <= 0
            ? null
            : Math.round((item.totalCents * 1000) / item.quantityMilli),
      }),
    })),
    title,
    trades: Object.fromEntries(
      labels.filter((l) => used.has(l.code)).map((l) => [l.code, l.label]),
    ),
  };
}

/** Fournitures d'un chantier : son devis signé et ses avenants signés, options exclues. */
async function chantierPurchases(supabase: Client, artisanId: string, id: string) {
  const [chantier, quote, amended] = await Promise.all([
    mustRead(() => supabase.from("chantiers").select("title").eq("id", id).maybeSingle()),
    mustRead(() =>
      supabase
        .from("quotes")
        .select("id, quote_lines(position, designation, unit, quantity_milli, section, is_option)")
        .eq("chantier_id", id)
        .eq("artisan_id", artisanId)
        .eq("status", "signe")
        .order("version", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ),
    mustRead(() =>
      supabase
        .from("quote_amendments")
        .select("quote_amendment_lines(position, designation, unit, quantity_milli, direction)")
        .eq("chantier_id", id)
        .eq("status", "signe")
        .order("signed_at"),
    ),
  ]);
  if (!chantier || !quote) return null;
  const costs = await quoteLineCosts(supabase, quote.id);
  const lines = quote.quote_lines
    .filter((line) => !line.is_option)
    .sort((a, b) => a.position - b.position)
    .map((line): Counted => {
      const cost = costs.get(line.position);
      return {
        designation: line.designation,
        unit: line.unit as DpgfUnit,
        quantityMilli: line.quantity_milli,
        workId: cost?.workId ?? null,
        origin: cost?.origin ?? null,
        trades: lotTrades(line.section),
      };
    });
  const byName = new Map(lines.map((line) => [line.designation, line]));
  const changes = (amended ?? []).flatMap((a) =>
    [...a.quote_amendment_lines]
      .sort((x, y) => x.position - y.position)
      .map((line): Counted => ({
        // Une ligne retirée ou augmentée garde l'ouvrage de celle du devis.
        ...byName.get(line.designation),
        designation: line.designation,
        unit: line.unit as DpgfUnit,
        quantityMilli: line.direction === "moins" ? -line.quantity_milli : line.quantity_milli,
      })),
  );
  return payloadOf(supabase, artisanId, chantier.title, [...lines, ...changes]);
}

/** Fournitures d'un appel d'offres : les postes de l'offre de base qui ont une quantité. */
async function tenderPurchases(supabase: Client, artisanId: string, id: string) {
  const read = await getTender(supabase, id);
  if (!read) return null;
  const trades = tradesOfRows(read.lines);
  const posts = markOptions(read.lines).flatMap((line, at) => {
    const quantityMilli = line.quantity_milli ?? 0;
    if (line.kind !== "poste" || line.isOption || quantityMilli <= 0) return [];
    const post: Counted = {
      designation: line.designation,
      unit: dpgfUnit(line.unit_label ?? ""),
      quantityMilli,
      origin: priceOrigin(line.price_source, line.price_reference),
      trades: trades[at],
    };
    return [{ post, priced: line.unit_price_ht_cents !== null }];
  });
  return payloadOf(
    supabase,
    artisanId,
    read.tender.name,
    posts.flatMap(({ post, priced }) => (priced ? [post] : [])),
    posts.flatMap(({ post, priced }) => (priced ? [] : [post])),
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Réponse des deux adresses « fournitures », pour ceux qui voient l'argent de l'entreprise. */
export async function purchasesResponse(
  of: "chantier" | "tender",
  params: Promise<{ id: string }>,
): Promise<Response> {
  const { id } = await params;
  if (!UUID.test(id)) return new Response(null, { status: 404 });
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const team = await teamContext();
  if (
    !auth ||
    roleFromAppMetadata(auth.claims.app_metadata) !== "artisan" ||
    !team?.artisanId ||
    !teamCan(team.position, "money")
  ) {
    return new Response(null, { status: 403 });
  }
  const read = of === "chantier" ? chantierPurchases : tenderPurchases;
  const payload = await read(supabase, team.artisanId, id);
  if (!payload) return new Response(null, { status: 404 });
  return Response.json(payload, { headers: { "cache-control": "private, no-store" } });
}
