import { useEffect, useState } from "react";
import { useSession } from "./session";
import { supabase } from "./supabase";
import { myArtisanKey } from "./team";

/** Nom de l'entreprise, lu une fois par compte : il est écrit sur l'onglet de la chemise. */
let cache: { userId: string; name: string } | null = null;

/** Après un changement de nom, l'onglet le relit. */
export function forgetCompanyName() {
  cache = null;
}

export function useCompanyName(active: boolean): string {
  const { session } = useSession();
  const userId = active ? (session?.user.id ?? null) : null;
  const [loaded, setLoaded] = useState(cache);
  useEffect(() => {
    if (!userId || cache?.userId === userId) return;
    let current = true;
    void (async () => {
      const { data } = await supabase
        .from("artisans")
        .select("nom_commercial, raison_sociale")
        .eq("id", await myArtisanKey())
        .maybeSingle();
      const name = data?.nom_commercial ?? data?.raison_sociale;
      if (!name) return;
      cache = { userId, name };
      if (current) setLoaded(cache);
    })();
    return () => {
      current = false;
    };
  }, [userId]);
  const known = cache ?? loaded;
  return known && known.userId === userId ? known.name : "";
}
