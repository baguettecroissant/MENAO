/**
 * Médias lourds du site (vidéos de plus de 25 Mo, ADR 0407). Sur Cloudflare, ils sont servis
 * depuis le stockage R2 « menao-media » (media.menao.fr, sans frais de bande passante) : la
 * construction pose `NEXT_PUBLIC_MEDIA_ORIGIN`. Ailleurs (Vercel pendant la transition, local),
 * ils restent dans `public/`.
 */
export const MEDIA_ORIGIN: string | null = process.env.NEXT_PUBLIC_MEDIA_ORIGIN || null;

export const mediaUrl = (path: string) => `${MEDIA_ORIGIN ?? ""}/${path.replace(/^\//, "")}`;
