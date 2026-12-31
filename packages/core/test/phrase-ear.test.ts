import { describe, expect, it } from "vitest";
import { TALK_IDLE_MS, type TalkHeard } from "../src/agent-voice";
import { createPhraseEar, openPhrase, silenceNeeded, type Written } from "../src/phrase-ear";

const BLOCK_MS = 40;
/** 40 ms de son : une voix (900 Hz) de force `level`. */
const block = (level: number) =>
  new Uint8Array(
    Int16Array.from(
      { length: 16 * BLOCK_MS },
      (_, i) => Math.sin((i / 16_000) * 2 * Math.PI * 900) * Math.SQRT2 * level * 32767,
    ).buffer,
  );
const msOf = (pcm: Uint8Array) => pcm.byteLength / 32;
const VOICE = 0.1;
const QUIET = 0.002;

/** Une phrase jouée à la main : chaque transcription rend la réponse suivante, ou celle de ce son. */
function scene(answers: Written[] | ((ms: number) => Written)) {
  const sent: number[] = [];
  const ear = createPhraseEar(async (pcm) => {
    sent.push(msOf(pcm));
    return typeof answers === "function" ? answers(msOf(pcm)) : (answers.shift() ?? "rien");
  });
  return {
    sent,
    end: () => ear.end(),
    /** Un long récit : des mots et de très courts blancs, comme une vraie voix. */
    async tell(ms: number) {
      for (let at = 0; at < ms; at += 480) {
        await this.play(VOICE, 400);
        await this.play(QUIET, 80);
      }
    },
    /** Rend le moment où elle décide que c'est fini, depuis le début de ce morceau. */
    async play(level: number, ms: number): Promise<{ heard: TalkHeard; at: number }> {
      let heard: TalkHeard = "attend";
      for (let at = BLOCK_MS; at <= ms; at += BLOCK_MS) {
        ({ heard } = ear.push(block(level)));
        await new Promise((done) => setImmediate(done));
        if (heard === "fini" || heard === "personne") return { heard, at };
      }
      return { heard, at: ms };
    },
  };
}
const said = (text: string): Written => ({ text });

describe("silenceNeeded", () => {
  it("laisse respirer après une phrase, et davantage quand il cherche ses mots", () => {
    const ended = silenceNeeded("Bloque jeudi matin.");
    expect(ended).toBeGreaterThan(1300);
    expect(silenceNeeded("Qu'est-ce que j'ai demain ?")).toBe(ended);
    for (const text of ["Bonjour Manon.", "Dis-moi", "Demain.", "Le mur fait douze mètres"]) {
      expect(silenceNeeded(text)).toBeGreaterThan(ended);
    }
    for (const hanging of [
      "Il me faudrait un devis pour",
      "Un devis pour...",
      "Appelle Monsieur Fabre et,",
      "Alors il me faut euh.",
      "Prépare le devis de l'",
      "Où en est le chantier de M.",
      "Rappelle Mme.",
    ]) {
      expect(silenceNeeded(hanging)).toBeGreaterThan(2500);
    }
  });
  it("ne prend pas une fin de mot pour un mot de liaison", () => {
    const ended = silenceNeeded("Bloque jeudi matin.");
    expect(silenceNeeded("Montre-moi le planning.")).toBe(ended);
    expect(silenceNeeded("Ajoute la salle de bain.")).toBe(ended);
    expect(silenceNeeded("Envoie-le.")).toBe(ended);
  });
});

describe("createPhraseEar", () => {
  it("transcrit à la pause, et ne conclut qu'après un vrai silence", async () => {
    const s = scene([said("Bloque jeudi matin.")]);
    await s.play(VOICE, 1200);
    const { heard, at } = await s.play(QUIET, 4000);
    expect(heard).toBe("fini");
    expect(at).toBeGreaterThan(1500);
    expect(at).toBeLessThan(2000);
    expect(s.sent).toHaveLength(1);
    expect(await s.end()).toEqual(said("Bloque jeudi matin."));
  });
  it("il reprend : la phrase entière est relue, rien n'est coupé", async () => {
    const s = scene([said("Rappelle Monsieur Fabre."), said("Rappelle Monsieur Fabre lundi.")]);
    await s.play(VOICE, 1200);
    expect((await s.play(QUIET, 1200)).heard).toBe("parle");
    await s.play(VOICE, 800);
    expect((await s.play(QUIET, 4000)).heard).toBe("fini");
    // La seconde lecture reprend depuis le tout début.
    expect(s.sent[1]).toBeGreaterThan(1200 + 1200 + 800);
    expect(await s.end()).toEqual(said("Rappelle Monsieur Fabre lundi."));
  });
  it("une phrase en suspens attend plus longtemps", async () => {
    const s = scene([said("Il me faudrait un devis pour")]);
    await s.play(VOICE, 1200);
    expect((await s.play(QUIET, 2600)).heard).toBe("parle");
    expect((await s.play(QUIET, 1000)).heard).toBe("fini");
  });
  it("garde le son d'avant ses premiers mots, pas tout le silence", async () => {
    const s = scene([said("Oui.")]);
    await s.play(QUIET, 6000);
    await s.play(VOICE, 600);
    await s.play(QUIET, 2500);
    expect(s.sent[0]).toBeGreaterThan(600 + 700);
    expect(s.sent[0]).toBeLessThan(600 + 1500);
  });
  it("un « Non » tout sec est entendu", async () => {
    const s = scene([said("Non.")]);
    await s.play(QUIET, 800);
    await s.play(VOICE, 200);
    expect((await s.play(QUIET, 3000)).heard).toBe("fini");
    expect(await s.end()).toEqual(said("Non."));
  });
  it("un bruit sans mot : elle continue d'écouter", async () => {
    const s = scene(["rien", said("Bloque jeudi.")]);
    await s.play(VOICE, 400);
    expect((await s.play(QUIET, 3000)).heard).toBe("attend");
    await s.play(VOICE, 900);
    expect((await s.play(QUIET, 3000)).heard).toBe("fini");
    expect(await s.end()).toEqual(said("Bloque jeudi."));
  });
  it("un klaxon écrit « Boom. » ne part jamais ; « le bip du portail », si", async () => {
    const s = scene([said("Boom."), said("Le bip du portail ne marche plus.")]);
    await s.play(QUIET, 1000);
    await s.play(VOICE, 400);
    expect((await s.play(QUIET, 1000)).heard).toBe("attend");
    await s.tell(2000);
    expect((await s.play(QUIET, 2000)).heard).toBe("fini");
    expect(await s.end()).toEqual(said("Le bip du portail ne marche plus."));
  });
  it("une phrase inventée sur un claquement ne part jamais", async () => {
    const s = scene([
      said("Le 1er décembre, la TVA a été imposée sur les entreprises qui vendent des produits."),
    ]);
    await s.play(QUIET, 1000);
    await s.play(VOICE, 240);
    expect((await s.play(QUIET, 4000)).heard).toBe("attend");
    expect(s.sent).toHaveLength(1);
  });
  it("personne ne parle : elle arrête d'écouter sans rien envoyer", async () => {
    const s = scene([]);
    const { heard, at } = await s.play(QUIET, TALK_IDLE_MS + 1000);
    expect(heard).toBe("personne");
    expect(at).toBe(TALK_IDLE_MS);
    expect(s.sent).toEqual([]);
  });
  it("transcription en panne : redemandée une fois, puis signalée", async () => {
    const once = scene(["echec", said("Bloque jeudi.")]);
    await once.play(VOICE, 900);
    await once.play(QUIET, 3000);
    expect(await once.end()).toEqual(said("Bloque jeudi."));
    const twice = scene(["echec", "echec"]);
    await twice.play(VOICE, 900);
    expect((await twice.play(QUIET, 3000)).heard).toBe("fini");
    expect(await twice.end()).toBe("echec");
  });
  it("portrait touché en pleine phrase : tout ce qui est dit part", async () => {
    const s = scene([said("Bloque jeudi")]);
    await s.play(VOICE, 900);
    expect(await s.end()).toEqual(said("Bloque jeudi"));
    expect(s.sent).toEqual([880]);
  });
  /** Un mot par demi-seconde de son. */
  const story = (ms: number) => said(`Récit ${"mot ".repeat(Math.round(ms / 500))}fin.`);
  it("un long récit ne relit pas ce qui est déjà écrit", async () => {
    const s = scene(story);
    await s.tell(21_000);
    expect((await s.play(QUIET, 800)).heard).toBe("parle");
    const long = s.sent.at(-1) ?? 0;
    await s.play(VOICE, 1500);
    expect((await s.play(QUIET, 4000)).heard).toBe("fini");
    expect(long).toBeGreaterThan(20_000);
    expect(s.sent.at(-1)).toBeLessThan(4000);
    expect(await s.end()).toEqual(
      said(
        `${(story(long) as { text: string }).text} ${(story(s.sent.at(-1) ?? 0) as { text: string }).text}`,
      ),
    );
  });
  it("un long récit suivi d'un bruit garde ses mots", async () => {
    const s = scene((ms) => (ms > 3000 ? story(ms) : "rien"));
    await s.tell(21_000);
    await s.play(QUIET, 800);
    const long = s.sent.at(-1) ?? 0;
    await s.play(VOICE, 300);
    expect((await s.play(QUIET, 4000)).heard).toBe("fini");
    expect(await s.end()).toEqual(story(long));
  });
  it("dans le vacarme, sans une pause : finie quand plus aucun mot ne s'ajoute", async () => {
    const s = scene(() => said("Bloque jeudi matin."));
    await s.tell(3000);
    let heard: TalkHeard = "parle";
    let ms = 0;
    for (; heard !== "fini" && ms < 12_000; ms += 480) {
      ({ heard } = await s.play(VOICE, 400));
      if (heard !== "fini") ({ heard } = await s.play(QUIET, 80));
    }
    expect(heard).toBe("fini");
    expect(ms).toBeLessThan(6000);
    expect(await s.end()).toEqual(said("Bloque jeudi matin."));
  });
});

describe("openPhrase", () => {
  const open = (write: () => Promise<Written> = async () => said("Oui.")) => {
    const released: boolean[] = [];
    const phrase = openPhrase({
      write,
      onLevel: () => undefined,
      release: (done) => void released.push(done),
    });
    return { phrase, released };
  };
  it("envoyée d'un toucher : complète, une seule fois", async () => {
    const { phrase, released } = open();
    phrase.push(block(VOICE));
    phrase.handle.finish();
    phrase.handle.drop();
    const got = await phrase.handle.recording;
    expect(got).toMatchObject({ heard: "fini" });
    expect(await (got as { audio: Promise<Written> }).audio).toEqual(said("Oui."));
    expect(released).toEqual([true]);
  });
  it("abandonnée, refusée, ou personne : le micro est rendu", async () => {
    const dropped = open();
    dropped.phrase.handle.drop();
    expect(await dropped.phrase.handle.recording).toBeNull();
    const refused = open();
    refused.phrase.refuse();
    expect(await refused.phrase.handle.recording).toBe("formule");
    const nobody = open();
    for (let ms = 0; ms < TALK_IDLE_MS; ms += BLOCK_MS) nobody.phrase.push(block(QUIET));
    expect(await nobody.phrase.handle.recording).toMatchObject({ heard: "personne" });
    expect([dropped.released, refused.released, nobody.released]).toEqual([
      [false],
      [false],
      [false],
    ]);
  });
});
