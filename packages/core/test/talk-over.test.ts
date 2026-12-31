import { describe, expect, it } from "vitest";
import { pcm16Seconds } from "../src/audio";
import { createTalkOver } from "../src/talk-over";

const BLOCK_MS = 40;
const block = (level: number) =>
  new Uint8Array(
    Int16Array.from({ length: 16 * BLOCK_MS }, (_, i) => (i % 2 ? 1 : -1) * level * 32767).buffer,
  );
const ECHO = 0.01;
const HIM = 0.08;
const QUIET = 0.001;

function scene() {
  const over = createTalkOver();
  const play = (level: number, ms: number) => {
    for (let at = 0; at < ms; at += BLOCK_MS) over.push(block(level));
  };
  return {
    over,
    play,
    hers(ms: number, level = ECHO) {
      over.voice(true);
      play(level, ms);
    },
    kept: () => over.take().reduce((ms, pcm) => ms + pcm16Seconds(pcm.length, 16_000, 1) * 1000, 0),
  };
}

describe("createTalkOver", () => {
  it("elle n'a rien dit : la dernière seconde et demie", () => {
    const s = scene();
    s.play(QUIET, 5000);
    expect(s.kept()).toBe(1480);
    expect(s.kept()).toBe(0);
  });
  it("sa voix à elle ne compte jamais", () => {
    const s = scene();
    s.play(QUIET, 2000);
    s.hers(9000);
    s.over.voice(false);
    expect(s.kept()).toBe(0);
  });
  it("il commence avant qu'elle ait fini : gardé depuis son premier mot", () => {
    const s = scene();
    s.hers(9000);
    s.play(HIM, 1000);
    s.play(QUIET, 400);
    s.play(HIM, 600);
    s.over.voice(false);
    expect(s.kept()).toBe(2400);
  });
  it("réponse courte : l'écho mesuré à la réponse d'avant sert encore", () => {
    const s = scene();
    s.hers(9000);
    s.over.voice(false);
    expect(s.kept()).toBe(0);
    s.hers(1000);
    s.play(HIM, 800);
    s.over.voice(false);
    expect(s.kept()).toBe(1200);
  });
  it("écho pas encore mesuré, ou aussi fort que lui : rien n'est gardé", () => {
    const short = scene();
    short.hers(1000);
    short.play(HIM, 800);
    short.over.voice(false);
    expect(short.kept()).toBe(0);
    const loud = scene();
    loud.hers(9000, 0.05);
    loud.play(HIM, 1000);
    loud.over.voice(false);
    expect(loud.kept()).toBe(0);
  });
  it("un coup bref pendant qu'elle parle n'est pas lui", () => {
    const s = scene();
    s.hers(9000);
    s.play(HIM, 80);
    s.play(ECHO, 300);
    s.over.voice(false);
    expect(s.kept()).toBe(0);
  });
});
