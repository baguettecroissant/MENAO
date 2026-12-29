/**
 * Photos, vidéos et documents joints à une demande faite à l'assistante (F-466, ADR 0629) : ce qui
 * est accepté, les images tirées d'une vidéo, et ce que les deux écrans affichent. Fichier sans
 * dépendance réseau : l'Edge Function artisan-agent l'importe aussi.
 */

/** Pièces d'une demande ; une vidéo compte pour une. */
export const AGENT_FILES_MAX = 8;
export const AGENT_VIDEOS_MAX = 2;
/** Images gardées d'une vidéo, et sa durée au plus. */
export const AGENT_CLIP_FRAMES = 12;
export const AGENT_VIDEO_MAX_SECONDS = 180;
/** Côté le plus long d'une photo et d'une image de vidéo, en pixels. */
export const AGENT_PHOTO_SIDE = 2000;
export const AGENT_FRAME_SIDE = 1280;
/** Lignes de fichiers d'une demande, toutes images de vidéo comprises. */
export const AGENT_FILE_ROWS_MAX = AGENT_FILES_MAX + AGENT_VIDEOS_MAX * AGENT_CLIP_FRAMES;

export type AgentFileKind = "photo" | "video" | "document";
/** Fichier tel qu'il part : une image par ligne pour une vidéo. */
export type AgentOutgoing = {
  /** Dépôt brut, dans « uploads ». */
  path: string;
  kind: AgentFileKind;
  name: string;
  /** Numéro de la vidéo dans la demande, et seconde de l'image. */
  clip?: number;
  second?: number;
  /** Aperçu sur l'appareil ; n'est pas envoyé. */
  url?: string;
};
/** Fichier d'un message du fil. */
export type AgentFile = {
  id: string;
  kind: AgentFileKind;
  clip: number | null;
  second: number | null;
  name: string;
  path: string;
  mime: string;
  /** Aperçu sur l'appareil, tant que la page reste ouverte. */
  url?: string;
};

/** Pièce en préparation dans la saisie. */
export type AgentAttachment = {
  id: string;
  kind: AgentFileKind;
  name: string;
  /** Aperçu : la photo, ou une image de la vidéo. */
  url: string | null;
  status: "envoi" | "prete" | "echec";
  /** Motif de l'échec, dit à l'artisan. */
  error?: string;
  /** Une fois prête : ses fichiers bruts. */
  files: { path: string; second?: number; url?: string }[];
  /** Ce que l'artisan dit dans sa vidéo. */
  said?: string;
  /** Durée de la vidéo, en secondes. */
  seconds?: number;
};

/** Secondes où prendre une image : réparties, sans la toute fin (souvent noire ou floue). */
export function clipSeconds(duration: number): number[] {
  if (!Number.isFinite(duration) || duration <= 0) return [0];
  const count = Math.min(AGENT_CLIP_FRAMES, Math.max(3, Math.ceil(duration / 4)));
  return Array.from(
    { length: count },
    (_, i) => Math.round(((i + 0.5) * duration * 100) / count) / 100,
  );
}

/** Fichiers des pièces prêtes, vidéos numérotées dans l'ordre. */
export function agentOutgoing(attachments: readonly AgentAttachment[]): AgentOutgoing[] {
  let clip = 0;
  return attachments
    .filter((a) => a.status === "prete")
    .flatMap((a) => {
      if (a.kind === "video") clip++;
      return a.files.map(({ path, second, url }) => ({
        path,
        kind: a.kind,
        name: a.name,
        ...(a.kind === "video" ? { clip, second: Math.round(second ?? 0) } : {}),
        ...((url ?? a.url) ? { url: (url ?? a.url) as string } : {}),
      }));
    });
}

/** Pièces d'une demande pas encore enregistrée, telles que le fil les montre. */
export const agentWaitingFiles = (files: readonly AgentOutgoing[], id = "attente"): AgentFile[] =>
  files.map((f, at) => ({
    id: `${id}-${at}`,
    kind: f.kind,
    clip: f.clip ?? null,
    second: f.second ?? null,
    name: f.name,
    path: f.path,
    mime: "",
    ...(f.url ? { url: f.url } : {}),
  }));

/** Pièces d'une demande qui n'est pas partie, remises dans la saisie. */
export function agentAttachmentsFrom(files: readonly AgentOutgoing[]): AgentAttachment[] {
  const out: (AgentAttachment & { clip?: number })[] = [];
  for (const { path, kind, name, clip, second, url } of files) {
    const file = { path, ...(second === undefined ? {} : { second }), ...(url ? { url } : {}) };
    const known = kind === "video" ? out.find((a) => a.clip === clip) : undefined;
    if (known) known.files.push(file);
    else {
      out.push({
        id: path,
        kind,
        name,
        url: url ?? null,
        status: "prete",
        files: [file],
        ...(clip === undefined ? {} : { clip }),
      });
    }
  }
  return out.map(({ clip: _clip, ...a }) => a);
}

const COUNTED: Record<AgentFileKind, [string, string]> = {
  photo: ["une photo", "photos"],
  video: ["une vidéo", "vidéos"],
  document: ["un document", "documents"],
};
/** « Voici 2 photos et un document. » : la demande quand rien n'est écrit. */
export function agentFilesSentence(
  files: readonly { kind: AgentFileKind; clip?: number | null }[],
): string {
  const said = (["photo", "video", "document"] as const).flatMap((kind) => {
    const list = files.filter((f) => f.kind === kind);
    const n = kind === "video" ? new Set(list.map((f) => f.clip)).size : list.length;
    return n === 0 ? [] : [n === 1 ? COUNTED[kind][0] : `${n} ${COUNTED[kind][1]}`];
  });
  return `Voici ${said.length > 1 ? `${said.slice(0, -1).join(", ")} et ${said.at(-1)}` : (said[0] ?? "un fichier")}.`;
}

/** Demande complète : ce qui est écrit, puis ce qui est dit dans les vidéos. */
export function agentQuestionWith(text: string, attachments: readonly AgentAttachment[]): string {
  const ready = attachments.filter((a) => a.status === "prete");
  const said = ready.flatMap((a) =>
    a.said?.trim() ? [`Dans la vidéo, je dis : « ${a.said.trim()} »`] : [],
  );
  return [
    text.trim() || (ready.length > 0 ? agentFilesSentence(agentOutgoing(ready)) : ""),
    ...said,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Vignette d'un message : une vidéo n'en fait qu'une. */
export type AgentFileTile = {
  key: string;
  kind: AgentFileKind;
  name: string;
  files: AgentFile[];
};
export function agentFileTiles(files: readonly AgentFile[] | undefined): AgentFileTile[] {
  const tiles: AgentFileTile[] = [];
  for (const file of files ?? []) {
    const known =
      file.kind === "video"
        ? tiles.find((t) => t.kind === "video" && t.files[0]?.clip === file.clip)
        : undefined;
    if (known) known.files.push(file);
    else tiles.push({ key: file.id, kind: file.kind, name: file.name, files: [file] });
  }
  return tiles;
}

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const KINDS: readonly AgentFileKind[] = ["photo", "video", "document"];
/** Nom affiché : une ligne courte, sans caractère qui pourrait refermer la situation du modèle. */
export const agentFileName = (name: unknown, kind: AgentFileKind): string => {
  const clean =
    typeof name === "string"
      ? name
          .replace(/[\p{C}<>[\]]+/gu, " ")
          .replace(/\s+/g, " ")
          .trim()
      : "";
  return clean.slice(0, 120) || { photo: "Photo", video: "Vidéo", document: "Document" }[kind];
};

/**
 * Pièces annoncées par une demande, contrôlées par la fonction : `null` si une seule est mal formée,
 * vient du dossier d'une autre personne, ou s'il y en a trop.
 */
export function readAgentOutgoing(raw: unknown, userId: string): AgentOutgoing[] | null {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > AGENT_FILE_ROWS_MAX) return null;
  const mine = new RegExp(`^${userId}/${UUID}$`);
  const out: AgentOutgoing[] = [];
  for (const item of raw) {
    const f = (item ?? {}) as Record<string, unknown>;
    const kind = KINDS.find((k) => k === f.kind);
    if (!kind || typeof f.path !== "string" || !mine.test(f.path)) return null;
    const clip = kind === "video" ? Number(f.clip) : undefined;
    const second = kind === "video" ? Number(f.second) : undefined;
    if (clip !== undefined && !(Number.isInteger(clip) && clip >= 1 && clip <= AGENT_VIDEOS_MAX)) {
      return null;
    }
    if (second !== undefined && !(second >= 0 && second <= 3600)) return null;
    out.push({
      path: f.path,
      kind,
      name: agentFileName(f.name, kind),
      ...(clip === undefined ? {} : { clip, second: Math.round(second ?? 0) }),
    });
  }
  const single = out.filter((f) => f.kind !== "video").length;
  const clips = new Set(out.flatMap((f) => (f.clip === undefined ? [] : [f.clip])));
  const paths = new Set(out.map((f) => f.path));
  return single + clips.size > AGENT_FILES_MAX || paths.size < out.length ? null : out;
}
