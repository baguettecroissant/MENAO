import {
  ARTISAN_SIGNUP_FINALIZE_PATH,
  ARTISAN_WELCOME_PATH,
  SOFTWARE_OPENING_PATH,
  SOFTWARE_SIGNUP_PATH,
  homePathForRole,
  isCommercialDemoAccount,
  roleFromAppMetadata,
  signupPending,
} from "@menao/core";
import { safeRedirectPath } from "@menao/validation";
import { NextResponse, type NextRequest } from "next/server";
import { COMMERCIAL_DEMO_COOKIE } from "@/lib/commercial/demo-cookie";
import { updateSession } from "@/lib/supabase/proxy";

const PROTECTED_PREFIXES = [
  "/mon-espace",
  "/pro/onboarding",
  "/pro/charte",
  "/pro/tableau-de-bord",
  "/pro/agenda",
  "/pro/aide",
  "/pro/avis",
  "/pro/grade",
  "/pro/profil",
  "/pro/mon-profil",
  "/pro/entreprise",
  "/pro/partager",
  "/pro/demandes",
  "/pro/chantiers",
  "/pro/argent",
  "/pro/devis",
  "/pro/suivi",
  "/pro/paiements",
  "/pro/factures",
  "/pro/clients",
  "/pro/notes",
  "/pro/courriers",
  "/pro/depenses",
  "/pro/bibliotheque",
  "/pro/reprise",
  "/pro/comptable",
  "/pro/messages",
  "/pro/equipe",
  "/pro/secretaire",
  "/pro/vues",
  "/pro/acces-suspendu",
  "/pro/decouvrir",
  "/agenda",
  "/devis",
  "/factures",
  "/receptions",
  "/courriers",
  "/signalements",
  // Mon compte et échanges : renvoi vers la connexion dès l'entrée, avant l'écran de chargement
  // (ADR 0404).
  "/compte",
  "/echanges",
  "/notifications",
  "/nouveau-mot-de-passe",
  "/admin",
  "/commercial",
  "/finaliser-compte",
  ARTISAN_SIGNUP_FINALIZE_PATH,
  ARTISAN_WELCOME_PATH,
  SOFTWARE_OPENING_PATH,
];
const DEMO_LINK = "/commercial/demo";
const DEMO_PREFIXES = ["/commercial", "/pro/decouvrir"];
// Compte de démonstration de l'espace commercial (ADR 0544) : partagé pendant la formation, il ne
// change ni son adresse ni son mot de passe, et n'a ni notification ni échange.
const DEMO_ACCOUNT_CLOSED = [
  "/compte",
  "/notifications",
  "/echanges",
  "/signalements",
  "/nouveau-mot-de-passe",
];
// Compte Google ou Apple à finaliser (ADR 0108) : ramené à cette page tant que les CGU ne sont
// pas acceptées, depuis les espaces protégés et la recherche. Depuis l'inscription artisan, la
// finalisation a sa propre page (ADR 0110).
const COMPLETE_SIGNUP = "/finaliser-compte";
const SIGNUP_PAGES = [COMPLETE_SIGNUP, ARTISAN_SIGNUP_FINALIZE_PATH];
// Recherche (F-05 à F-07) : accessible avec une session anonyme (ADR 0012).
const SEARCH_PREFIX = "/recherche";
const GUEST_ONLY = ["/connexion", "/inscription", "/pro/inscription", SOFTWARE_SIGNUP_PATH];

// QR code des autocollants (F-281, ADR 0477) : adresse codée en majuscules (HTTPS://MENAO.FR/GO,
// plus courte, donc des carrés plus gros). Les redirections de next.config ignorent la casse : la
// variante en majuscules est renvoyée ici vers la page, sans toucher à la session.
const QR_LANDING = "/go";

// Devis reçu par lien par le client d'un artisan, sans compte (ADR 0480) : le jeton du lien est
// le droit, vérifié par la base. Le reste de /devis (PDF par identifiant) reste réservé aux comptes.
const QUOTE_LINK = /^\/devis\/[0-9a-f]{64}(?:\/(?:pdf|logo))?$/;

// Lien reçu par e-mail ou retour de Google et Apple : la route ouvre elle-même la nouvelle session.
// Rafraîchir ici l'ancienne (navigateur déjà connecté à un autre compte) renverrait ses cookies
// par-dessus ceux du nouveau compte : la personne invitée se retrouvait sur l'ancien (F-512).
const SESSION_OPENING = "/auth/confirm";

export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === SESSION_OPENING) return NextResponse.next();
  if (request.nextUrl.pathname.toLowerCase() === QR_LANDING) {
    if (request.nextUrl.pathname === QR_LANDING) return NextResponse.next();
    return NextResponse.redirect(new URL(QR_LANDING, request.url), 308);
  }
  const session = await updateSession(request);
  const { claims: sessionClaims } = session;
  const { pathname, search } = request.nextUrl;
  // Une session anonyme ne vaut pas compte : espaces protégés fermés, pages invité ouvertes.
  const claims = sessionClaims?.is_anonymous ? null : sessionClaims;

  if (pathname.startsWith(`${SEARCH_PREFIX}/`) && !sessionClaims) {
    return redirectWithSession(new URL("/", request.url), session.response);
  }

  // Démo de l'espace commercial (ADR 0344) : le lien est ouvert à tous ; avec son cookie, l'espace
  // commercial et la démo artisan s'ouvrent sans compte (chaque page revérifie la clé).
  const demoLink = pathname === DEMO_LINK || pathname.startsWith(`${DEMO_LINK}/`);
  const demo =
    !claims &&
    !!request.cookies.get(COMMERCIAL_DEMO_COOKIE)?.value &&
    DEMO_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  const isProtected =
    !demoLink &&
    !demo &&
    !QUOTE_LINK.test(pathname) &&
    PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
  if (isProtected && !claims) {
    const url = new URL("/connexion", request.url);
    url.searchParams.set("next", safeRedirectPath(pathname + search));
    return redirectWithSession(url, session.response);
  }

  if (
    claims &&
    isCommercialDemoAccount(claims.app_metadata) &&
    DEMO_ACCOUNT_CLOSED.some((p) => pathname === p || pathname.startsWith(`${p}/`))
  ) {
    return redirectWithSession(new URL("/commercial/journee", request.url), session.response);
  }

  if (
    claims &&
    signupPending(claims.app_metadata) &&
    !SIGNUP_PAGES.includes(pathname) &&
    (isProtected || pathname.startsWith(`${SEARCH_PREFIX}/`))
  ) {
    const url = new URL(COMPLETE_SIGNUP, request.url);
    url.searchParams.set("next", safeRedirectPath(pathname + search));
    return redirectWithSession(url, session.response);
  }

  if (claims && GUEST_ONLY.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    // Session fermée entre-temps (connexion bloquée par l'équipe, déconnexion partout, F-261) :
    // le jeton encore valide ne renvoie plus vers l'accueil, la connexion s'affiche avec une
    // explication.
    if (await session.sessionClosed()) {
      if (pathname === "/connexion" && !request.nextUrl.searchParams.has("erreur")) {
        const url = new URL(request.url);
        url.searchParams.set("erreur", "session-fermee");
        return redirectWithSession(url, session.response);
      }
      return session.response;
    }
    const home = homePathForRole(roleFromAppMetadata(claims.app_metadata));
    return redirectWithSession(new URL(home, request.url), session.response);
  }

  return session.response;
}

/**
 * Redirige en conservant les cookies de session éventuellement rafraîchis par
 * updateSession : sans eux, le refresh token déjà utilisé serait rejoué et la
 * session révoquée.
 */
function redirectWithSession(url: URL, sessionResponse: NextResponse) {
  const redirect = NextResponse.redirect(url);
  for (const cookie of sessionResponse.cookies.getAll()) redirect.cookies.set(cookie);
  const cacheControl = sessionResponse.headers.get("cache-control");
  if (cacheControl) redirect.headers.set("cache-control", cacheControl);
  return redirect;
}

// Limité aux routes qui ont besoin de la session : les pages publiques restent
// statiques et ne déclenchent aucune fonction (maîtrise des coûts, spec §4.4).
export const config = {
  matcher: [
    "/GO",
    "/mon-espace/:path*",
    "/connexion/:path*",
    "/inscription/:path*",
    "/auth/:path*",
    "/pro/inscription",
    "/logiciel/inscription",
    "/logiciel/ouverture",
    "/logiciel/reglement",
    "/pro/finaliser",
    "/pro/bienvenue",
    "/pro/onboarding/:path*",
    "/pro/charte",
    "/pro/tableau-de-bord",
    "/pro/agenda/:path*",
    "/pro/aide",
    "/pro/avis",
    "/pro/grade",
    "/pro/profil/:path*",
    "/pro/mon-profil",
    "/pro/entreprise/:path*",
    "/pro/partager",
    "/pro/demandes/:path*",
    "/pro/chantiers/:path*",
    "/pro/argent",
    "/pro/devis/:path*",
    "/pro/suivi",
    "/pro/paiements",
    "/pro/decouvrir/:path*",
    "/pro/factures/:path*",
    "/pro/clients/:path*",
    "/pro/notes/:path*",
    "/pro/courriers/:path*",
    "/pro/depenses/:path*",
    "/pro/bibliotheque",
    "/pro/bibliotheque/:path*",
    "/pro/reprise/:path*",
    "/pro/comptable/:path*",
    "/pro/messages/:path*",
    "/pro/equipe",
    "/pro/secretaire",
    "/pro/vues",
    "/pro/acces-suspendu",
    "/agenda/:path*",
    "/devis/:path*",
    "/factures/:path*",
    "/receptions/:path*",
    "/courriers/:path*",
    "/signalements/:path*",
    "/compte/:path*",
    "/echanges/:path*",
    "/notifications",
    "/nouveau-mot-de-passe",
    "/admin/:path*",
    "/commercial/:path*",
    "/recherche/:path*",
    "/demande-preparee/:path*",
    "/finaliser-compte",
  ],
};
