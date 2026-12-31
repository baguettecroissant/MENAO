import type { SecretaryVoiceKey } from "@menao/core";
import baptiste from "@/components/objects/assets/baptiste.webp";
import julien from "@/components/objects/assets/manon-homme.webp";
import manon from "@/components/objects/assets/manon.webp";
import marie from "@/components/objects/assets/marie.webp";

/** Un visage par voix (F-495, ADR 0656) : le même à l'écrit, au téléphone et chez le client. */
export const PORTRAITS: Record<SecretaryVoiceKey, string> = {
  lucie: marie.src,
  claire: manon.src,
  marcel: julien.src,
  alexandre: baptiste.src,
};
