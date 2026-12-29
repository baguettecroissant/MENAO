import {
  AGENT_FILES_MAX,
  AGENT_FRAME_SIDE,
  AGENT_PHOTO_SIDE,
  AGENT_VIDEO_MAX_SECONDS,
  AGENT_VIDEOS_MAX,
  agentFileName,
  clipSeconds,
  DICTATION_SAMPLE_RATE,
  downmixAndResample,
  encodeWav,
  isSilent,
  MAX_UPLOAD_BYTES,
  peakRms,
  toBase64,
  type AgentAttachment,
  type AgentFileKind,
} from "@menao/core";
import { fr } from "@/i18n/fr";
import { createClient } from "@/lib/supabase/client";
import { resizeImage, uploadRaw } from "@/lib/upload/client";
import { invokeFunction } from "@/lib/project/client";

/**
 * Pièces jointes à une demande faite à l'assistante (F-466, ADR 0629), préparées dans le navigateur :
 * photo réduite, vidéo changée en quelques images et en texte (elle-même n'est jamais envoyée), PDF
 * tel quel. Tout passe par le dépôt brut, contrôlé ensuite par la fonction.
 */

const t = fr.pro.agent.files;

/** Son d'une vidéo décodé en mémoire : au-delà, un téléphone peut fermer la page. */
const SOUND_MAX_BYTES = 150 * 1024 * 1024;
/** Un morceau de son par transcription, sous la limite de la fonction. */
const SOUND_SECONDS = 110;
/** Attente au plus d'une image de vidéo. */
const FRAME_MS = 10_000;

/** Refus dit à l'artisan. */
class Refused extends Error {}

const kindOf = (file: File): AgentFileKind | null =>
  file.type === "application/pdf" || /\.pdf$/i.test(file.name)
    ? "document"
    : file.type.startsWith("image/") || /\.(heic|heif)$/i.test(file.name)
      ? "photo"
      : file.type.startsWith("video/")
        ? "video"
        : null;

type Change = (change: (now: readonly AgentAttachment[]) => readonly AgentAttachment[]) => void;

/** Ajoute des fichiers à la demande ; rend ce qui n'a pas pu l'être. */
export function attachFiles(
  files: readonly File[],
  now: readonly AgentAttachment[],
  change: Change,
): string | null {
  let refused: string | null = null;
  let count = now.length;
  let videos = now.filter((a) => a.kind === "video").length;
  for (const file of files) {
    const kind = kindOf(file);
    if (!kind) refused = t.errors.type;
    else if (count >= AGENT_FILES_MAX) refused = t.errors.many(AGENT_FILES_MAX);
    else if (kind === "video" && videos >= AGENT_VIDEOS_MAX) {
      refused = t.errors.videos(AGENT_VIDEOS_MAX);
    } else if (kind === "document" && file.size > MAX_UPLOAD_BYTES) refused = t.errors.heavy;
    else {
      count++;
      if (kind === "video") videos++;
      void prepare(file, kind, change);
    }
  }
  return refused;
}

async function prepare(file: File, kind: AgentFileKind, change: Change): Promise<void> {
  const id = crypto.randomUUID();
  const update = (next: Partial<AgentAttachment>) =>
    change((list) => list.map((a) => (a.id === id ? { ...a, ...next } : a)));
  change((list) => [
    ...list,
    {
      id,
      kind,
      // Le nom d'une photo (« IMG_2041 ») ne dit rien ; celui d'un document, si.
      name: kind === "document" ? agentFileName(file.name, kind) : t.kinds[kind],
      url: null,
      status: "envoi",
      files: [],
    },
  ]);
  try {
    const { data } = await createClient().auth.getSession();
    const userId = data.session?.user.id;
    if (!userId) throw new Refused(t.errors.send);
    const send = async (blob: Blob) => {
      const path = await uploadRaw(userId, blob);
      if (!path) throw new Refused(t.errors.send);
      return path;
    };
    if (kind === "document") {
      update({ status: "prete", files: [{ path: await send(file) }] });
    } else if (kind === "photo") {
      const blob = await resizeImage(file, AGENT_PHOTO_SIDE).catch(() => {
        throw new Refused(t.errors.photo);
      });
      const url = URL.createObjectURL(blob);
      update({ url });
      update({ status: "prete", files: [{ path: await send(blob), url }] });
    } else {
      const sound = speech(file);
      const { seconds, frames } = await videoFrames(file, (url) => update({ url }));
      update({ seconds });
      const paths = await Promise.all(frames.map((f) => send(f.blob)));
      const said = await sound;
      update({
        status: "prete",
        files: frames.map((f, at) => ({ path: paths[at] ?? "", second: f.second, url: f.url })),
        ...(said ? { said } : {}),
        ...(said === null ? { error: t.errors.sound } : {}),
      });
    }
  } catch (error) {
    update({
      status: "echec",
      error: error instanceof Refused ? error.message : t.errors.send,
    });
  }
}

// ---------------------------------------------------------------------------
// Vidéo
// ---------------------------------------------------------------------------

const once = (video: HTMLVideoElement, event: string, ms = FRAME_MS) =>
  new Promise<void>((resolve, reject) => {
    const end = (done: () => void) => () => {
      window.clearTimeout(timer);
      video.removeEventListener(event, ok);
      video.removeEventListener("error", bad);
      done();
    };
    const ok = end(resolve);
    const bad = end(() => reject(new Refused(t.errors.video)));
    const timer = window.setTimeout(bad, ms);
    video.addEventListener(event, ok);
    video.addEventListener("error", bad);
  });

/** Quelques images réparties sur la vidéo, réduites. */
async function videoFrames(file: File, onFirst: (url: string) => void) {
  const source = URL.createObjectURL(file);
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  try {
    const known = once(video, "loadedmetadata", 30_000);
    video.src = source;
    video.load();
    await known;
    // Enregistrement sans durée écrite : la fin cherchée la fait connaître.
    if (!Number.isFinite(video.duration)) {
      const end = once(video, "durationchange");
      video.currentTime = 1e7;
      await end.catch(() => undefined);
    }
    const seconds = Number.isFinite(video.duration) ? video.duration : 0;
    if (seconds > AGENT_VIDEO_MAX_SECONDS + 1) throw new Refused(t.errors.long);
    if (!video.videoWidth) throw new Refused(t.errors.video);
    // Sur iPhone, rien n'est décodé tant que la lecture n'a pas commencé.
    await video.play().catch(() => undefined);
    video.pause();
    const scale = Math.min(1, AGENT_FRAME_SIDE / Math.max(video.videoWidth, video.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext("2d");
    const frames: { second: number; blob: Blob; url: string }[] = [];
    for (const second of clipSeconds(seconds)) {
      if (Math.abs(video.currentTime - second) > 0.01) {
        const there = once(video, "seeked");
        video.currentTime = second;
        await there;
      }
      context?.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.8),
      );
      if (!blob) throw new Refused(t.errors.video);
      const url = URL.createObjectURL(blob);
      if (frames.length === 0) onFirst(url);
      frames.push({ second, blob, url });
    }
    return { seconds, frames };
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(source);
  }
}

/** Ce qui est dit dans la vidéo ; « » : rien à entendre, `null` : le son n'a pas pu être lu. */
async function speech(file: File): Promise<string | null> {
  if (file.size > SOUND_MAX_BYTES) return null;
  const context = new AudioContext();
  try {
    let buffer: AudioBuffer;
    try {
      buffer = await context.decodeAudioData(await file.arrayBuffer());
    } catch {
      // Vidéo sans piste de son, le plus souvent.
      return "";
    }
    if (buffer.duration > AGENT_VIDEO_MAX_SECONDS + 1) return null;
    const samples = downmixAndResample(
      Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i)),
      buffer.sampleRate,
      DICTATION_SAMPLE_RATE,
    );
    const supabase = createClient();
    const size = SOUND_SECONDS * DICTATION_SAMPLE_RATE;
    const texts: string[] = [];
    for (let at = 0; at < samples.length; at += size) {
      const part = samples.subarray(at, at + size);
      if (part.length < DICTATION_SAMPLE_RATE / 2) continue;
      if (isSilent(peakRms(part, DICTATION_SAMPLE_RATE))) continue;
      const result = await invokeFunction<{ status: string; text?: string }>(
        supabase,
        "transcribe",
        { audio: toBase64(encodeWav(part, DICTATION_SAMPLE_RATE)) },
      );
      if (result.status !== "ok") return null;
      if ("text" in result && result.text) texts.push(result.text.trim());
    }
    return texts.join(" ");
  } catch {
    return null;
  } finally {
    void context.close();
  }
}

/** Liens de lecture d'une heure pour les pièces du fil. */
export async function signedFiles(paths: readonly string[]): Promise<Record<string, string>> {
  const { data } = await createClient()
    .storage.from("assistant-files")
    .createSignedUrls([...paths], 3600);
  return Object.fromEntries(
    (data ?? []).flatMap((f) => (f.path && f.signedUrl ? [[f.path, f.signedUrl]] : [])),
  );
}
