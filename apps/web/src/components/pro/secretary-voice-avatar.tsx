import type { SecretaryVoice, SecretaryVoiceKey } from "@menao/core";
import alexandre from "@/components/objects/assets/combine-alexandre.webp";
import claire from "@/components/objects/assets/combine-claire.webp";
import lucie from "@/components/objects/assets/combine-lucie.webp";
import marcel from "@/components/objects/assets/combine-marcel.webp";

const HANDSETS: Record<SecretaryVoiceKey, string> = {
  claire: claire.src,
  lucie: lucie.src,
  marcel: marcel.src,
  alexandre: alexandre.src,
};

/**
 * Avatar rond d'une voix de la secrétaire (F-273, ADR 0469) : son combiné de téléphone, une couleur
 * par voix (F-354, ADR 0536). Texte alternatif : le prénom de la voix.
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
      src={HANDSETS[voice.key]}
      alt={voice.name}
      width={224}
      height={224}
      decoding="async"
      className={`shrink-0 rounded-full bg-[#efe3ce] object-cover ring-1 ring-foreground/5 ring-inset ${className}`}
    />
  );
}
