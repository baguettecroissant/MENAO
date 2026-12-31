import type { SecretaryVoice } from "@menao/core";
import { PORTRAITS } from "@/components/pro/portraits";

/** Le visage d'une voix (F-273, F-495). Texte alternatif : son prénom. */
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
      src={PORTRAITS[voice.key]}
      alt={voice.name}
      width={256}
      height={256}
      decoding="async"
      className={`shrink-0 rounded-full object-cover ${className}`}
    />
  );
}
