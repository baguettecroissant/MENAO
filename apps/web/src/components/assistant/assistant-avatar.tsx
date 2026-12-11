/**
 * Avatar de Clara, l'assistante écrite de MENAO (ADR 0430, remplace la maison de l'ADR 0272) :
 * personnage fictif dessiné (style 3D des voix de la secrétaire, F-273). Image décorative ; le nom est porté par le texte
 * voisin. Fichier servi tel quel (aucune optimisation d'image payante, règle 13).
 */
export function AssistantAvatar({ className = "size-10" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- petit fichier statique, sans optimisation.
    <img
      src="/assistant/clara-avatar.webp"
      alt=""
      width={168}
      height={168}
      decoding="async"
      className={`rounded-full bg-[linear-gradient(180deg,#e9eefe,#cfd9fc)] object-cover ${className}`}
    />
  );
}
