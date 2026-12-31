import type { SecretaryVoice, SecretaryVoiceKey } from "@menao/core";
import { Image, type ImageSourcePropType } from "react-native";

const PORTRAITS: Record<SecretaryVoiceKey, ImageSourcePropType> = {
  lucie: require("../../../assets/objects/marie.webp"),
  claire: require("../../../assets/objects/manon.webp"),
  marcel: require("../../../assets/objects/manon-homme.webp"),
  alexandre: require("../../../assets/objects/baptiste.webp"),
};

/** Le visage d'une voix, comme sur le site (F-273, F-495). Texte alternatif : son prénom. */
export function VoiceAvatar({ voice, size }: { voice: SecretaryVoice; size: number }) {
  return (
    <Image
      source={PORTRAITS[voice.key]}
      alt={voice.name}
      accessibilityIgnoresInvertColors
      style={{ width: size, height: size, borderRadius: size / 2 }}
    />
  );
}
