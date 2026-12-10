import type { SecretaryVoice } from "@menao/core";

/**
 * Avatar rond d'une voix de la secrétaire (F-273, ADR 0469). Fichier servi tel quel (aucune
 * optimisation d'image payante, règle 13) ; texte alternatif : le prénom de la voix.
 */
export function VoiceAvatar({
  voice,
  className = "size-12",
}: {
  voice: SecretaryVoice;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- petit fichier statique, sans optimisation.
    <img
      src={voice.avatar}
      alt={voice.name}
      width={384}
      height={384}
      decoding="async"
      className={`shrink-0 rounded-full bg-primary-softer object-cover ${className}`}
    />
  );
}
