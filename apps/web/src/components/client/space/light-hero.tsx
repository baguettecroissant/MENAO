import type { ClientHeroMood } from "@menao/core";

/**
 * Le logo MENAO en verre, une lumière chaude entre le toit et le sourire (lot 97, ADR 0436).
 * Quatre états (`clientHeroMood`) pour trois visuels : la lumière douce sert à l'accueil et aux
 * chantiers en cours, la lueur orangée à l'urgence, les éclats dorés au chantier terminé.
 * Images pré-générées et compressées (public/images/espace), sans optimisation payante (spec §4.4).
 */
const visual = (mood: ClientHeroMood) => (mood === "en_cours" ? "accueil" : mood);

/** Centre de la lueur dans le bandeau, une fois le visuel recadré (object-position 50 % 42 %). */
const GLOW = { left: "74.9%", top: "50%" } as const;

/**
 * Grand écran : le visuel paysage en fond du bandeau, logo à droite, lueur qui s'allume à
 * l'ouverture. Le texte du bandeau reste sur la moitié gauche, la plus calme.
 */
export function LightBackdrop({ mood }: { mood: ClientHeroMood }) {
  const name = visual(mood);
  return (
    <span aria-hidden="true" className="pointer-events-none absolute inset-0 hidden lg:block">
      {/* eslint-disable-next-line @next/next/no-img-element -- images précompressées, sans optimisation payante (spec §4.4) */}
      <img
        src={`/images/espace/lumiere-${name}-1536.webp`}
        srcSet={`/images/espace/lumiere-${name}-960.webp 960w, /images/espace/lumiere-${name}-1536.webp 1536w`}
        sizes="(min-width: 1152px) 1152px, 100vw"
        alt=""
        fetchPriority="high"
        className="absolute inset-0 size-full animate-menao-light-settle object-cover object-[50%_42%]"
      />
      <span
        style={GLOW}
        className="absolute size-72 -translate-x-1/2 -translate-y-1/2 animate-menao-light-glow rounded-full bg-[radial-gradient(closest-side,rgba(255,214,107,0.55),rgba(255,214,107,0))] opacity-35 mix-blend-screen"
      />
    </span>
  );
}

/**
 * Le logo seul, détouré en fondu, posé sur le dégradé bleu du bandeau : petits écrans et
 * bandeaux bas (accueil avec chantiers).
 */
export function LightMark({ mood, className = "" }: { mood: ClientHeroMood; className?: string }) {
  return (
    <span aria-hidden="true" className={`relative block shrink-0 ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- images précompressées, sans optimisation payante (spec §4.4) */}
      <img
        src={`/images/espace/lumiere-${visual(mood)}-objet.webp`}
        alt=""
        width={560}
        height={508}
        className="h-auto w-full animate-menao-light-settle"
      />
      <span className="absolute top-[52%] left-1/2 size-1/2 -translate-x-1/2 -translate-y-1/2 animate-menao-light-glow rounded-full bg-[radial-gradient(closest-side,rgba(255,214,107,0.55),rgba(255,214,107,0))] opacity-35 mix-blend-screen" />
    </span>
  );
}
