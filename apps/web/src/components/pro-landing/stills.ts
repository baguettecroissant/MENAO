export const delay = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/**
 * Photo chargée (son adresse, ou l'image de la page), prête à s'afficher ; au plus tard après quatre
 * secondes. Une scène trop lente laisse sa place aux photos fixes : elle garde sa dernière image à
 * l'écran jusque-là.
 */
export async function pictured(photo: string | HTMLImageElement): Promise<void> {
  const image = typeof photo === "string" ? new Image() : photo;
  if (typeof photo === "string") image.src = photo;
  else image.loading = "eager";
  await Promise.race([image.decode().catch(() => undefined), delay(4000)]);
}
