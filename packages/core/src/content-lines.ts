/**
 * Lignes de contenu communes aux fichiers d'agenda (.ics, RFC 5545) et de contact (.vcf, RFC 2426) :
 * textes échappés, lignes repliées, fins de ligne CRLF. Usage interne au paquet.
 */

export function escapeText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");
}

/** Replie une ligne en segments de 75 octets au plus, sans couper un caractère UTF-8. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const out: string[] = [];
  let current = "";
  let bytes = 0;
  for (const char of line) {
    const size = encoder.encode(char).length;
    // Les lignes de continuation commencent par une espace, comptée dans les 75 octets.
    const limit = out.length === 0 ? 75 : 74;
    if (bytes + size > limit) {
      out.push(current);
      current = "";
      bytes = 0;
    }
    current += char;
    bytes += size;
  }
  out.push(current);
  return out.join("\r\n ");
}

/** Fichier complet : une ligne repliée par élément. */
export const serialize = (lines: string[]) => lines.map(fold).join("\r\n") + "\r\n";
