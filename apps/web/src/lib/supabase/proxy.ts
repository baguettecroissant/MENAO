import { createServerClient } from "@supabase/ssr";
import type { Database } from "@menao/db";
import { NextResponse, type NextRequest } from "next/server";
import { env } from "@/env";

/**
 * Rafraîchit la session Supabase (cookies) et renvoie les claims vérifiés du JWT.
 * Doit être appelé avant toute autre logique dans le proxy.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet, headers) => {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
          for (const [key, value] of Object.entries(headers)) response.headers.set(key, value);
        },
      },
    },
  );

  // getClaims() vérifie la signature du JWT : ne jamais se fier à getSession() côté serveur.
  const { data } = await supabase.auth.getClaims();
  return {
    // Réponse courante : setAll la remplace quand les cookies changent (rafraîchissement,
    // déconnexion locale).
    get response() {
      return response;
    },
    claims: data?.claims ?? null,
    /**
     * Session encore ouverte côté Supabase Auth (F-261) ? Un jeton reste valide jusqu'à une heure
     * après la fermeture des sessions (connexion bloquée, « Me déconnecter partout ») : sinon on
     * le retire des cookies. Un appel réseau : seulement sur les pages invité.
     */
    async sessionClosed() {
      const { data: user, error } = await supabase.auth.getUser();
      if (user.user) return false;
      // Pas de réponse, ou panne du service : on ne sait pas, donc on ne déconnecte pas (F-417).
      if (!error?.status || error.status >= 500) return false;
      await supabase.auth.signOut({ scope: "local" });
      return true;
    },
  };
}
