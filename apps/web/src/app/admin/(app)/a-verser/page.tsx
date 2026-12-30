import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

export const metadata: Metadata = { title: `${fr.admin.payouts.title} — ${fr.admin.title}` };

/** Ce que MENAO doit (ADR 0640) : relevés des conseillers et commissions des partenaires. */
export default async function AdminPayoutsPage({ searchParams }: PageProps<"/admin/a-verser">) {
  const space = await requireView("argent");
  return <AdminSeed space={space} kind="a-verser" searchParams={await searchParams} />;
}
