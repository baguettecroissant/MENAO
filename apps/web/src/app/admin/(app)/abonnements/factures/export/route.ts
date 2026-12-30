import { exportMonth, menaoExportCsv, type MenaoExportRow } from "@menao/core";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";

const t = fr.admin.menaoInvoices;

/**
 * Export du mois des factures de MENAO (lot F, ADR 0507) : ventes (factures et avoirs Stripe
 * envoyés) et achats (factures reçues des fournisseurs), CSV pour le comptable. Réservé aux admins.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const month =
    exportMonth(url.searchParams.get("mois")) ??
    new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" }).format(new Date()).slice(0, 7);
  const [y, m] = month.split("-").map(Number) as [number, number];
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  const { supabase } = await requireView("argent");
  const [{ data: sent }, { data: received }] = await Promise.all([
    supabase
      .from("menao_invoices_out")
      .select(
        "kind, numero, issued_on, total_ht_cents, total_tva_cents, total_ttc_cents, state, artisan:artisans(raison_sociale, nom_commercial, siren)",
      )
      .gte("issued_on", `${month}-01`)
      .lt("issued_on", `${next}-01`)
      .order("issued_on")
      .limit(5000),
    supabase
      .from("menao_invoices_in")
      .select(
        "is_credit_note, numero, issued_on, supplier_name, supplier_siren, total_ht_cents, total_tva_cents, total_ttc_cents, status",
      )
      .gte("issued_on", `${month}-01`)
      .lt("issued_on", `${next}-01`)
      .order("issued_on")
      .limit(5000),
  ]);
  const rows: MenaoExportRow[] = [
    ...(sent ?? []).map((r) => {
      const a = Array.isArray(r.artisan) ? r.artisan[0] : r.artisan;
      return {
        direction: "envoyee" as const,
        numero: r.numero,
        issued_on: r.issued_on,
        party: a?.raison_sociale ?? a?.nom_commercial ?? t.noArtisan,
        siren: a?.siren ?? null,
        avoir: r.kind === "avoir",
        total_ht_cents: r.total_ht_cents,
        total_tva_cents: r.total_tva_cents,
        total_ttc_cents: r.total_ttc_cents,
        state: t.states[r.state] ?? r.state,
      };
    }),
    ...(received ?? []).map((r) => ({
      direction: "recue" as const,
      numero: r.numero,
      issued_on: r.issued_on,
      party: r.supplier_name,
      siren: r.supplier_siren,
      avoir: r.is_credit_note,
      total_ht_cents: r.total_ht_cents,
      total_tva_cents: r.total_tva_cents,
      total_ttc_cents: r.total_ttc_cents,
      state: t.received[r.status as "prise_en_charge" | "refusee"] ?? r.status,
    })),
  ];
  // BOM : accents corrects à l'ouverture dans un tableur.
  return new Response(`\uFEFF${menaoExportCsv(rows)}`, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="menao-factures-${month}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
