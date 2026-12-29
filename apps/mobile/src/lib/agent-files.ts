import { AGENT_FILES_MAX, agentFileName, type AgentAttachment } from "@menao/core";
import { fr } from "@/i18n/fr";
import type { Agent } from "./agent";
import { depositPhoto, pickDocumentFile, pickPhotos, type PickedPhoto } from "./photos";
import { uploadId } from "./uploads";

/**
 * Photos et documents joints à une demande faite à l'assistante (F-466, ADR 0629) : réduits et
 * déposés comme tout envoi de l'application, contrôlés ensuite par la fonction. Les vidéos se
 * joignent depuis le site : en tirer des images demande un module natif, au prochain build.
 */
const t = fr.proAgent.files;
export type AgentFileSource = "camera" | "library" | "document";

/** Choix puis dépôt ; rend ce qui n'a pas marché. */
export async function attachTo(
  { attached, setAttached }: Pick<Agent, "attached" | "setAttached">,
  source: AgentFileSource,
): Promise<string | null> {
  const room = AGENT_FILES_MAX - attached.length;
  if (room < 1) return t.errors.many(AGENT_FILES_MAX);
  const picked =
    source === "document"
      ? await pickDocumentFile()
      : await pickPhotos(source, source === "camera" ? 1 : room);
  if ("error" in picked) return picked.error;
  for (const photo of picked.photos) void deposit(photo, setAttached);
  return null;
}

async function deposit(photo: PickedPhoto, change: Agent["setAttached"]): Promise<void> {
  const id = uploadId();
  const kind = photo.pdf ? "document" : "photo";
  const update = (next: Partial<AgentAttachment>) =>
    change((list) => list.map((a) => (a.id === id ? { ...a, ...next } : a)));
  const url = photo.pdf ? null : photo.uri;
  change((list) => [
    ...list,
    { id, kind, name: agentFileName(photo.pdf?.name, kind), url, status: "envoi", files: [] },
  ]);
  const sent = await depositPhoto("message_attachment", photo).catch(() => ({
    status: "unavailable" as const,
  }));
  if ("path" in sent) {
    update({ status: "prete", files: [{ path: sent.path, ...(url ? { url } : {}) }] });
  } else {
    update({
      status: "echec",
      error:
        sent.status === "too_large"
          ? t.errors.heavy
          : sent.status === "unreadable"
            ? t.errors.photo
            : t.errors.send,
    });
  }
}
