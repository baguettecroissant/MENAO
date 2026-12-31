import { describe, expect, it } from "vitest";
import { createVoiceEar } from "../src/voice-ear";

const RATE = 16_000;
const BLOCK = 640;
const tone = (hz: number, level: number) => (i: number) =>
  Math.sin((i / RATE) * 2 * Math.PI * hz) * Math.SQRT2 * level;
/** Une voix : des syllabes, et de très courts blancs. */
const voice = (level: number) => (i: number) =>
  (i / RATE) % 0.24 < 0.18 ? tone(700, level)(i) : 0;
const motor = tone(80, 0.08);

/** Joue des morceaux de son, l'un après l'autre. */
function play(...parts: [ms: number, sound: (i: number) => number][]) {
  const ear = createVoiceEar(RATE);
  let at = 0;
  let state = ear.state();
  for (const [ms, sound] of parts) {
    for (let end = at + (ms / 1000) * RATE; at < end; at += BLOCK) {
      state = ear.push(Float32Array.from({ length: BLOCK }, (_, i) => sound(at + i)));
    }
  }
  return state;
}
const nothing = () => 0;

describe("createVoiceEar", () => {
  it("compte la voix, puis le silence qui la suit", () => {
    const state = play([800, nothing], [2000, voice(0.1)], [1200, nothing]);
    expect(state.spokenMs).toBeGreaterThan(800);
    expect(state.quietMs).toBeGreaterThanOrEqual(1150);
    expect(state.quietMs).toBeLessThan(1400);
  });
  it("il parle dès la première seconde : entendu", () => {
    expect(play([600, voice(0.1)]).spokenMs).toBeGreaterThan(200);
  });
  it("une fin de phrase six fois plus basse compte encore", () => {
    const state = play([800, nothing], [2000, voice(0.12)], [1000, voice(0.02)]);
    expect(state.quietMs).toBeLessThan(200);
  });
  it("le grondement d'un moteur n'est pas une voix, et ne la couvre pas", () => {
    expect(play([5000, motor]).spokenMs).toBe(0);
    const both = (i: number) => motor(i) + voice(0.05)(i);
    const state = play([1000, motor], [2000, both], [1200, motor]);
    expect(state.spokenMs).toBeGreaterThan(800);
    expect(state.quietMs).toBeGreaterThanOrEqual(1150);
  });
  it("un claquement dans le silence ne relance rien", () => {
    const state = play(
      [800, nothing],
      [1500, voice(0.1)],
      [800, nothing],
      [40, tone(900, 0.2)],
      [600, nothing],
    );
    expect(state.quietMs).toBeGreaterThanOrEqual(1400);
  });
  it("une voix très faible, comme sur l'iPhone, est entendue", () => {
    expect(play([800, nothing], [1500, voice(0.004)]).spokenMs).toBeGreaterThan(600);
  });
});
