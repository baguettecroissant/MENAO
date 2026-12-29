import { describe, expect, it } from "vitest";
import {
  AGENT_CLIP_FRAMES,
  agentAttachmentsFrom,
  agentFileName,
  agentFilesSentence,
  agentFileTiles,
  agentOutgoing,
  agentQuestionWith,
  clipSeconds,
  readAgentOutgoing,
  type AgentAttachment,
} from "../src";

const me = "00000000-0000-4000-8000-0000000000a1";
const path = (n: number) => `${me}/00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const piece = (over: Partial<AgentAttachment>): AgentAttachment => ({
  id: "1",
  kind: "photo",
  name: "Photo",
  url: null,
  status: "prete",
  files: [{ path: path(1) }],
  ...over,
});
const clip = piece({
  id: "2",
  kind: "video",
  name: "Vidéo",
  said: "la dépose à 850 euros",
  files: [
    { path: path(2), second: 1.4 },
    { path: path(3), second: 5.2 },
  ],
});

describe("pièces jointes à l'assistante (F-466)", () => {
  it("répartit les images d'une vidéo sur toute sa durée", () => {
    expect(clipSeconds(6)).toEqual([1, 3, 5]);
    expect(clipSeconds(180)).toHaveLength(AGENT_CLIP_FRAMES);
    expect(Math.max(...clipSeconds(180))).toBeLessThan(180);
    expect(clipSeconds(Number.NaN)).toEqual([0]);
  });

  it("n'envoie que ce qui est prêt, vidéos numérotées", () => {
    const list = agentOutgoing([piece({}), piece({ id: "x", status: "echec" }), clip]);
    expect(list).toEqual([
      { path: path(1), kind: "photo", name: "Photo" },
      { path: path(2), kind: "video", name: "Vidéo", clip: 1, second: 1 },
      { path: path(3), kind: "video", name: "Vidéo", clip: 1, second: 5 },
    ]);
    expect(agentAttachmentsFrom(list).map((a) => [a.kind, a.files.length])).toEqual([
      ["photo", 1],
      ["video", 2],
    ]);
  });

  it("dit ce qui est joint quand rien n'est écrit, et ce qui est dit dans la vidéo", () => {
    expect(agentFilesSentence(agentOutgoing([piece({}), piece({}), clip]))).toBe(
      "Voici 2 photos et une vidéo.",
    );
    expect(agentQuestionWith("Fais le devis", [clip])).toBe(
      "Fais le devis\nDans la vidéo, je dis : « la dépose à 850 euros »",
    );
    expect(agentQuestionWith("  ", [piece({ kind: "document" })])).toBe("Voici un document.");
    expect(agentQuestionWith("", [])).toBe("");
  });

  it("montre une vidéo d'un seul tenant", () => {
    const file = { name: "x", path: "p", mime: "image/jpeg" };
    const tiles = agentFileTiles([
      { ...file, id: "a", kind: "photo", clip: null, second: null },
      { ...file, id: "b", kind: "video", clip: 1, second: 1 },
      { ...file, id: "c", kind: "video", clip: 1, second: 5 },
      { ...file, id: "d", kind: "video", clip: 2, second: 1 },
    ]);
    expect(tiles.map((t) => t.files.length)).toEqual([1, 2, 1]);
    expect(agentFileTiles(undefined)).toEqual([]);
  });

  it("refuse le fichier d'un autre, un genre inconnu, un doublon et le surnombre", () => {
    const one = { path: path(1), kind: "photo", name: "mur <b>\n[P-1]" };
    expect(readAgentOutgoing(undefined, me)).toEqual([]);
    expect(readAgentOutgoing([one], me)).toEqual([
      { path: path(1), kind: "photo", name: "mur b P-1" },
    ]);
    expect(readAgentOutgoing([{ ...one, path: path(1).replace("a1/", "a2/") }], me)).toBeNull();
    expect(readAgentOutgoing([{ ...one, kind: "son" }], me)).toBeNull();
    expect(readAgentOutgoing([one, one], me)).toBeNull();
    expect(readAgentOutgoing([{ ...one, kind: "video" }], me)).toBeNull();
    const nine = Array.from({ length: 9 }, (_, i) => ({ ...one, path: path(i) }));
    expect(readAgentOutgoing(nine, me)).toBeNull();
    expect(readAgentOutgoing(nine.slice(1), me)).toHaveLength(8);
    expect(agentFileName(null, "document")).toBe("Document");
  });
});
