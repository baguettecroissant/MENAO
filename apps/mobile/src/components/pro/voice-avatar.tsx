import type { SecretaryVoice, SecretaryVoiceKey } from "@menao/core";
import { Image, StyleSheet, type ImageSourcePropType } from "react-native";

const HANDSETS: Record<SecretaryVoiceKey, ImageSourcePropType> = {
  claire: require("../../../assets/objects/combine-claire.webp"),
  lucie: require("../../../assets/objects/combine-lucie.webp"),
  marcel: require("../../../assets/objects/combine-marcel.webp"),
  alexandre: require("../../../assets/objects/combine-alexandre.webp"),
};

/**
 * Avatar rond d'une voix de la secrétaire (F-273) : son combiné de téléphone, une couleur par voix,
 * comme sur le site (F-354, ADR 0536). Texte alternatif : le prénom de la voix.
 */
export function VoiceAvatar({ voice, size }: { voice: SecretaryVoice; size: number }) {
  return (
    <Image
      source={HANDSETS[voice.key]}
      alt={voice.name}
      accessibilityIgnoresInvertColors
      style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}
    />
  );
}

const styles = StyleSheet.create({ avatar: { backgroundColor: "#efe3ce" } });
