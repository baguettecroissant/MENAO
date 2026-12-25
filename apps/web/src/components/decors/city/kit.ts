import { openReader, type Pixels, type Reader } from "../pixels";
import { inflate } from "./player-tools";
import cars from "./assets/cars.avif";
import carsMask from "./assets/cars-mask.avif";
import tallDay from "./assets/tall-day.avif";
import tallDusk from "./assets/tall-dusk.avif";
import tallMask from "./assets/tall-mask.avif";
import tallNight from "./assets/tall-night.avif";
import tallPeople from "./assets/tall-people.avif";
import tallPeopleMask from "./assets/tall-people-mask.avif";
import tallShade from "./assets/tall-shade.avif";
import wideDay from "./assets/wide-day.avif";
import wideDusk from "./assets/wide-dusk.avif";
import wideMask from "./assets/wide-mask.avif";
import wideNight from "./assets/wide-night.avif";
import widePeople from "./assets/wide-people.avif";
import widePeopleMask from "./assets/wide-people-mask.avif";
import wideShade from "./assets/wide-shade.avif";

const FILES = {
  tall: {
    day: tallDay,
    dusk: tallDusk,
    night: tallNight,
    mask: tallMask,
    shade: tallShade,
    people: tallPeople,
    peopleMask: tallPeopleMask,
    depth: () => new URL("./assets/tall-depth.bin", import.meta.url),
  },
  wide: {
    day: wideDay,
    dusk: wideDusk,
    night: wideNight,
    mask: wideMask,
    shade: wideShade,
    people: widePeople,
    peopleMask: widePeopleMask,
    depth: () => new URL("./assets/wide-depth.bin", import.meta.url),
  },
};

/** Plans du matin, circulation et passants : ce que montre la première image. */
const FIRST = ["day", "mask", "shade", "cars", "carsMask", "people", "peopleMask"] as const;
const GRAY = ["mask", "shade", "carsMask", "peopleMask"] as const;
export type Part = (typeof FIRST)[number];

/** Les images de la ville, lues pendant que son lecteur se télécharge (F-375). */
export type Kit = {
  /** Composition resserrée des écrans étroits. */
  tall: boolean;
  reader: Reader;
  first: Record<Part, Promise<Pixels>>;
  depth: Promise<Uint16Array>;
  /** Le soir, puis la nuit : après la première image. */
  evening: () => Promise<[Pixels, Pixels]>;
};

/** Deux octets par sommet, rangés par poids, en différences successives. */
async function distances(url: URL): Promise<Uint16Array> {
  const bytes = await inflate(url);
  if (!bytes) throw new Error("distances");
  const n = bytes.length / 2;
  const inverse = new Uint16Array(n);
  let value = 0;
  for (let i = 0; i < n; i++) {
    value = (value + bytes[i]! + bytes[n + i]! * 256) & 65535;
    inverse[i] = value;
  }
  return inverse;
}

export function openKit(tall: boolean): Kit {
  const reader = openReader();
  const files = { ...FILES[tall ? "tall" : "wide"], cars, carsMask };
  const read = (part: Part | "dusk" | "night") =>
    reader.read(files[part].src, { gray: (GRAY as readonly string[]).includes(part) });
  const first = Object.fromEntries(FIRST.map((part) => [part, read(part)])) as Kit["first"];
  const kit: Kit = {
    tall,
    reader,
    first,
    depth: distances(files.depth()),
    evening: () => Promise.all([read("dusk"), read("night")]),
  };
  // Un échec se découvre quand la ville demande l'image : rien à signaler avant.
  for (const promise of [...Object.values(first), kit.depth]) promise.catch(() => {});
  return kit;
}
