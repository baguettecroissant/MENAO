import type { Metadata } from "next";
import { fr } from "@/i18n/fr";
import { requireView } from "@/lib/admin/guard";
import { AdminSeed } from "@/lib/admin/views/seed";

const tl = fr.admin.launch;
const t = tl.figures;

export const metadata: Metadata = { title: `${t.title} · ${tl.title} — ${fr.admin.title}` };

/**
 * Onglet « Chiffres » du lancement (F-66, lot 2, ADR 0209) : chiffres en direct calculés en base
 * (admin_launch_figures, admin_launch_coverage), face aux cibles importées avec le plan ;
 * actualisés à chaque inscription, validation ou demande (sinon chaque minute) : l'actualisation
 * relit cette page, qui renvoie la vue au cache. Réservé aux admins.
 * Affiché par le navigateur (ADR 0419) : la page vérifie l'accès et envoie la vue au cache.
 */
export default async function AdminLaunchFiguresPage() {
  const space = await requireView("croissance");
  return <AdminSeed space={space} kind="lancement-chiffres" />;
}
