import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const tl = fr.admin.launch;
const c = tl.codes;

export const metadata: Metadata = { title: `${c.title} · ${tl.title} — ${fr.admin.title}` };

/**
 * Codes de suivi /p/<code> (F-66, lot 2, ADR 0209) : liste (lien d'inscription et QR code), puis
 * création d'un code. Réservé aux admins.
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminLaunchCodesPage({
  searchParams,
}: PageProps<"/admin/lancement/codes">) {
  const space = await requireView("croissance");
  return <AdminSeed space={space} kind="lancement-codes" searchParams={await searchParams} />;
}
