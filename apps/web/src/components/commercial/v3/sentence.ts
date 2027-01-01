/** « Plombier, Nice » : ce que l'on sait, sur une ligne. Lu aussi par les pages du serveur. */
export const sentence = (...parts: (string | null | undefined)[]) =>
  parts.filter(Boolean).join(", ") || null;
