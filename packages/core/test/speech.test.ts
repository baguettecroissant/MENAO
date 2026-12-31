import { describe, expect, it } from "vitest";
import { floatReader, louder, pcm16Bytes, resampler, speechSeconds } from "../src/speech";

const tone = (hz: number, rate: number, seconds: number) =>
  Float32Array.from(
    { length: rate * seconds },
    (_, i) => Math.sin((2 * Math.PI * hz * i) / rate) * 0.5,
  );
const level = (samples: Float32Array) => {
  const middle = samples.slice(samples.length * 0.2, samples.length * 0.8);
  return Math.sqrt(middle.reduce((sum, s) => sum + s * s, 0) / middle.length);
};
const all = (parts: Float32Array[]) => Float32Array.from(parts.flatMap((p) => [...p]));
const convert = (sound: Float32Array, to: number, cut = sound.length) => {
  const change = resampler(24_000, to);
  const parts: Float32Array[] = [];
  for (let i = 0; i < sound.length; i += cut) parts.push(change.push(sound.slice(i, i + cut)));
  return all([...parts, change.end()]);
};

describe("voix de MENAO (F-494)", () => {
  it("relit des nombres coupés n'importe où", () => {
    const source = Float32Array.from([0.25, -0.5, 1, -1]);
    const bytes = new Uint8Array(source.buffer);
    const read = floatReader();
    expect([
      ...read(bytes.slice(0, 3)),
      ...read(bytes.slice(3, 9)),
      ...read(bytes.slice(9)),
    ]).toEqual([...source]);
  });

  it("écrit sur 16 bits sans déborder", () => {
    const view = new DataView(pcm16Bytes(Float32Array.from([0, 1, -1, 3])).buffer);
    expect([0, 2, 4, 6].map((at) => view.getInt16(at, true))).toEqual([0, 32767, -32767, 32767]);
  });

  it("parle plus fort, sans jamais saturer", () => {
    const [soft, peak, over] = louder(Float32Array.from([-0.25, 0.7, 1]));
    expect(soft).toBeCloseTo(-0.4);
    expect(peak).toBeGreaterThan(0.9);
    expect(over).toBeGreaterThan(peak ?? 1);
    expect(over).toBeLessThanOrEqual(1);
  });

  it.each([8000, 16_000, 22_050, 44_100])("garde la voix à %i échantillons par seconde", (to) => {
    const heard = convert(tone(440, 24_000, 0.5), to);
    expect(Math.abs(heard.length - to / 2)).toBeLessThanOrEqual(1);
    expect(level(heard)).toBeCloseTo(0.5 / Math.SQRT2, 2);
  });

  it("retire les aigus que le téléphone ne peut pas rendre", () => {
    expect(level(convert(tone(6000, 24_000, 0.5), 8000))).toBeLessThan(0.005);
  });

  it("rend le même son en un bloc ou en petits morceaux", () => {
    const sound = tone(300, 24_000, 0.2);
    expect([...convert(sound, 8000, 97)]).toEqual([...convert(sound, 8000)]);
  });

  it("ne touche à rien quand la cadence convient", () => {
    const sound = tone(300, 24_000, 0.01);
    expect(resampler(24_000, 24_000).push(sound)).toBe(sound);
  });

  it("compte le temps de parole au texte", () => {
    expect(speechSeconds("Oui.")).toBe(1);
    expect(speechSeconds("a".repeat(180))).toBe(10);
  });
});
