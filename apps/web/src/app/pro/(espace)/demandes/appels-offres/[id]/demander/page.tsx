import { DEMOLITION_LOT, type PlanTrace, tradesOfRows } from "@menao/core";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PlanChat } from "@/components/pro/plan-chat";
import { fr } from "@/i18n/fr";
import { getPlanChat } from "@/lib/artisan/plan-chat";
import { requireTeamPermission } from "@/lib/artisan/space";
import { getChatPlans, getTender, planFileLinks } from "@/lib/artisan/tenders";
import type { AnyRoute } from "@/lib/route";

const c = fr.pro.tenders.plan.chat;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const metadata: Metadata = { title: `${c.title} — MENAO` };

/**
 * « Demander à MENAO » (F-160, F-388, ADR 0557) : le chat d'un appel d'offres, DPGF reçu ou calculé
 * des plans, avec sa conversation et le nombre de questions du mois.
 */
export default async function PlanChatPage({
  params,
}: PageProps<"/pro/demandes/appels-offres/[id]/demander">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const { supabase } = await requireTeamPermission("money");
  const found = await getTender(supabase, id);
  if (!found) notFound();
  const { tender, lines, editable } = found;
  const fromPlans = tender.source_kind === "plan";
  if (!fromPlans && (!editable || lines.length === 0)) notFound();
  // Lots où ajouter un ouvrage : ceux du DPGF reçu, ou les métiers du relevé, sans la démolition.
  const trades = tender.plan_trades.filter((code) => code !== DEMOLITION_LOT);
  const [plans, chat, { data: labels }] = await Promise.all([
    fromPlans ? tender : getChatPlans(supabase, id),
    getPlanChat(supabase, id),
    fromPlans && trades.length > 0
      ? supabase.from("trades").select("code, label").in("code", trades)
      : { data: null },
  ]);
  const files = await planFileLinks(supabase, plans?.plan_files ?? [], plans?.plan_page_labels);
  const lots = fromPlans
    ? trades.map((key) => ({ key, label: labels?.find((x) => x.code === key)?.label ?? key }))
    : [...new Set(lines.flatMap((l) => (l.kind === "poste" ? [l.lot ?? ""] : [])))].map((lot) => ({
        key: lot,
        label: lot || c.changes.allPosts,
      }));
  const traces = (Array.isArray(plans?.plan_traces) ? plans.plan_traces : []) as PlanTrace[];

  return (
    <main className="flex-1">
      <div
        className={`mx-auto flex w-full ${files.length > 0 ? "max-w-app" : "max-w-4xl"} flex-col gap-4 px-4 pt-5 sm:px-6 sm:pt-8 xl:pb-6`}
      >
        <div className="flex flex-col gap-2">
          <Link
            href={`/pro/demandes/appels-offres/${id}` as AnyRoute}
            className="self-start text-sm font-semibold text-muted-foreground hover:text-foreground"
          >
            {c.back(tender.name)}
          </Link>
          <h1 className="text-[1.75rem] leading-[1.05] sm:text-[2.25rem]">{c.title}</h1>
        </div>
        <PlanChat
          tenderId={id}
          initialMessages={chat.messages}
          quota={chat.quota}
          files={files}
          traces={traces}
          lots={lots}
          fromPlans={fromPlans}
          trades={fromPlans ? trades : tradesOfRows(lines).flat()}
        />
      </div>
    </main>
  );
}
