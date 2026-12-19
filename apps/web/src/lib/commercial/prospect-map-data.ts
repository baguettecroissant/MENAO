/**
 * Carte des prospects (ADR 0510) : réponse de `commercial_prospect_map`, relue sans confiance.
 * Mes prospects arrivent un par un ; les autres sont regroupés en pastilles au-delà de 600 dans le
 * cadre (`kind: "cluster"`, sans identifiant, `n` entreprises).
 */
export type ProspectPointKind = "mine" | "free" | "other";
export type ProspectMapPoint = {
  id: string | null;
  nom: string | null;
  lon: number;
  lat: number;
  kind: ProspectPointKind | "cluster";
  n: number;
};
export type ProspectMapData = {
  box: [number, number, number, number];
  counts: Record<ProspectPointKind, number>;
  points: ProspectMapPoint[];
};
export type ProspectMapQuery = { filter: string; q: string | null; metier: string | null };

const KINDS = new Set(["mine", "free", "other", "cluster"]);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function parseProspectMap(raw: unknown): ProspectMapData | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const box = Array.isArray(r.box) ? r.box.map(num) : [];
  if (box.length !== 4 || box.some((v) => v === null)) return null;
  const counts = (r.counts ?? {}) as Record<string, unknown>;
  const points = (Array.isArray(r.points) ? r.points : []).flatMap((p): ProspectMapPoint[] => {
    if (!p || typeof p !== "object") return [];
    const x = p as Record<string, unknown>;
    const lon = num(x.lon);
    const lat = num(x.lat);
    const kind = typeof x.kind === "string" && KINDS.has(x.kind) ? x.kind : null;
    if (lon === null || lat === null || !kind) return [];
    return [
      {
        id: typeof x.id === "string" ? x.id : null,
        nom: typeof x.nom === "string" ? x.nom : null,
        lon,
        lat,
        kind: kind as ProspectMapPoint["kind"],
        n: Math.max(1, num(x.n) ?? 1),
      },
    ];
  });
  return {
    box: box as [number, number, number, number],
    counts: {
      mine: num(counts.mine) ?? 0,
      free: num(counts.free) ?? 0,
      other: num(counts.other) ?? 0,
    },
    points,
  };
}
