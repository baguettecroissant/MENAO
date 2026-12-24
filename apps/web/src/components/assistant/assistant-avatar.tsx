import metre from "./assets/metre.webp";

/**
 * Signe de l'assistant (F-348, remplace le personnage de l'ADR 0430) : la photo d'un mètre ruban
 * MENAO, le logo imprimé sur sa pastille. Décoratif ; le nom est porté par le texte voisin.
 */
export function AssistantAvatar({ className = "size-10" }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- fichier du site déjà compressé (règle 13)
    <img
      src={metre.src}
      alt=""
      width={metre.width}
      height={metre.height}
      decoding="async"
      draggable={false}
      className={className}
    />
  );
}
