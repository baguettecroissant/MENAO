/** Une scène change de lumière sans que la page défile : l'en-tête relit alors ce qu'il survole. */
const RELIT = "menao:lumiere";

export function sceneRelit(): void {
  window.dispatchEvent(new Event(RELIT));
}

export function onSceneRelit(read: () => void): () => void {
  addEventListener(RELIT, read);
  return () => removeEventListener(RELIT, read);
}
