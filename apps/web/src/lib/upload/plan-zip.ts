import { sortArchive, type SortedArchive, zipEntryName } from "@menao/core";

/**
 * Dossier reçu en ZIP (F-411, ADR 0580), ouvert dans le navigateur : rien d'autre que les fichiers
 * retenus ne quitte l'ordinateur.
 */

/** Au-delà, l'ordinateur ou le téléphone peinerait à l'ouvrir. */
const MAX_ZIP_BYTES = 300 * 1024 * 1024;

/** Type du fichier sorti du ZIP : sans lui, le stockage le refuse. */
const TYPES: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

export const isZip = (file: File) => /\.zip$/i.test(file.name);

/** Un ZIP ouvert : ses fichiers, et chacun à la demande. */
export type ZipFiles = {
  /** Noms lisibles, accents remis. */
  names: string[];
  /** Fichier sorti du ZIP ; null s'il est abîmé ou protégé. */
  extract: (path: string) => Promise<File | null>;
};
export type OpenZip = SortedArchive & Pick<ZipFiles, "extract">;

/** Contenu d'un ZIP ; null s'il ne s'ouvre pas. */
export async function readZip(zip: File): Promise<ZipFiles | null> {
  if (zip.size > MAX_ZIP_BYTES) return null;
  try {
    const { unzipSync } = await import("fflate");
    const bytes = new Uint8Array(await zip.arrayBuffer());
    // Nom lisible → nom écrit dans le ZIP, pour retrouver le fichier.
    const written = new Map<string, string>();
    unzipSync(bytes, {
      filter: ({ name }) => {
        written.set(zipEntryName(name), name);
        return false;
      },
    });
    return {
      names: [...written.keys()],
      extract: async (path) => {
        // Un fichier à la fois, en laissant l'écran respirer entre deux.
        await new Promise((done) => setTimeout(done));
        try {
          const raw = written.get(path);
          const data = raw && unzipSync(bytes, { filter: ({ name }) => name === raw })[raw];
          if (!data) return null;
          const name = path.split("/").at(-1) ?? path;
          const extension = name.toLowerCase().split(".").at(-1) ?? "";
          return new File([Uint8Array.from(data)], name, { type: TYPES[extension] ?? "" });
        } catch {
          return null;
        }
      },
    };
  } catch {
    return null;
  }
}

/** Contenu d'un dossier de consultation, trié ; null s'il ne s'ouvre pas. */
export async function openZip(zip: File): Promise<OpenZip | null> {
  const files = await readZip(zip);
  return files && { ...sortArchive(files.names), extract: files.extract };
}
