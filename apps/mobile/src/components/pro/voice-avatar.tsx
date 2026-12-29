import type { SecretaryVoice, SecretaryVoiceGender } from "@menao/core";
import { Image, type ImageSourcePropType } from "react-native";

const PORTRAITS: Record<SecretaryVoiceGender, ImageSourcePropType> = {
  f: require("../../../assets/objects/manon.webp"),
  m: require("../../../assets/objects/manon-homme.webp"),
};

/**
 * Avatar rond d'une voix de la secrétaire (F-273) : le portrait de femme (celui de Manon) ou
 * d'homme, selon la voix choisie, comme sur le site (F-457, ADR 0618). Texte alternatif : le prénom
 * de la voix.
 */
export function VoiceAvatar({ voice, size }: { voice: SecretaryVoice; size: number }) {
  return (
    <Image
      source={PORTRAITS[voice.gender]}
      alt={voice.name}
      accessibilityIgnoresInvertColors
      style={{ width: size, height: size, borderRadius: size / 2 }}
    />
  );
}
