// Un relevé DWD est une archive zip d'un seul fichier : le navigateur sait la décompresser, sans
// bibliothèque. La taille vient du répertoire central, toujours juste.
const LIMIT = 8_000_000;

export async function unzipFirst(zip: Uint8Array): Promise<Uint8Array> {
  const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  let end = zip.length - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("archive illisible");
  const entry = view.getUint32(end + 16, true);
  if (view.getUint32(entry, true) !== 0x02014b50) throw new Error("archive illisible");
  const method = view.getUint16(entry + 10, true);
  const size = view.getUint32(entry + 20, true);
  const plain = view.getUint32(entry + 24, true);
  const local = view.getUint32(entry + 42, true);
  if (plain > LIMIT) throw new Error("relevé trop lourd");
  const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
  const body = zip.slice(start, start + size);
  if (method === 0) return body;
  if (method !== 8) throw new Error("compression inconnue");
  const stream = new Blob([body]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
