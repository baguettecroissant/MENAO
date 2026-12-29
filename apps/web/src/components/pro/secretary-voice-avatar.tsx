import type { SecretaryVoice, SecretaryVoiceGender } from "@menao/core";
import femme from "@/components/objects/assets/manon.webp";
import homme from "@/components/objects/assets/manon-homme.webp";

const PORTRAITS: Record<SecretaryVoiceGender, string> = { f: femme.src, m: homme.src };

/**
 * Avatar rond d'une voix de la secrétaire (F-273, ADR 0469) : le portrait de femme (celui de Manon)
 * ou d'homme, selon la voix choisie (F-457, ADR 0618). Texte alternatif : le prénom de la voix.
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
      src={PORTRAITS[voice.gender]}
      alt={voice.name}
      width={256}
      height={256}
      decoding="async"
      className={`shrink-0 rounded-full object-cover ${className}`}
    />
  );
}
