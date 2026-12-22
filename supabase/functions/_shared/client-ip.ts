// Adresse IP de l'appelant, pour les limites des fonctions ouvertes aux visiteurs sans compte.
/** Première adresse de X-Forwarded-For (posée par la passerelle Supabase). */
export function clientIp(req: Request): string {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "inconnue";
}

/** Empreinte SHA-256 (hexadécimal) : les adresses IP ne sont jamais stockées en clair. */
export async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}
