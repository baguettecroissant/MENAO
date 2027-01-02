"use server";

import { revalidatePath } from "next/cache";
import { refreshWorkPrices } from "./library";
import { requireTeamPermission } from "./space";

/**
 * Des prix viennent d'être repris, ou retirés (F-519) : le premier passage de la bibliothèque est
 * derrière, et les prix calculés suivent.
 */
export async function finishPriceImport(): Promise<void> {
  const { supabase } = await requireTeamPermission("money");
  await supabase.rpc("artisan_dismiss_menao_library");
  await refreshWorkPrices(supabase);
  revalidatePath("/pro/bibliotheque");
}
