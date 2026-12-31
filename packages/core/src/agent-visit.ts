/**
 * Raconter une visite en repartant de chez le client (F-485, ADR 0646), le même déroulé sur le site
 * et dans l'application. Le récit part par morceaux, coupés dans un silence : les sujets se cochent
 * pendant qu'il parle, et le texte est déjà là quand il a fini.
 */
import type { TalkDevice, TalkMute, TalkTrouble } from "./agent-talk";
import {
  VISIT_CUT_MS,
  VISIT_MAX_SECONDS,
  VISIT_PART_MAX_SECONDS,
  VISIT_PART_SECONDS,
  VISIT_TOLD_MAX,
} from "./agent-voice";

export type VisitMode = "avant" | "ecoute" | "pause" | "ecrit" | "relit";
/** « manque » : un passage n'a pas été compris ; « maximum » : récit plein. */
export type VisitTrouble = Exclude<TalkTrouble, TalkMute> | "manque" | "maximum";
export type VisitView = {
  mode: VisitMode;
  told: string;
  seconds: number;
  trouble: VisitTrouble | null;
  /** Encore de la place : il peut ajouter quelque chose. */
  room: boolean;
};

/** Où couper : `waitedMs` depuis le début du morceau, `quietMs` depuis qu'il se tait. */
export type VisitCut = (state: { waitedMs: number; quietMs: number; spokenMs: number }) => boolean;

export type VisitDevice<Audio> = Pick<TalkDevice<Audio>, "understand"> & {
  /** Garde le micro ouvert et rend chaque morceau, le dernier à l'arrêt ; `stop` attend ce dernier. */
  record(
    cut: VisitCut,
    onPart: (audio: Audio) => void,
  ): Promise<{ stop(): Promise<void> } | "micro" | "absent">;
};

export type Visit = {
  view(): VisitView;
  subscribe(listener: () => void): () => void;
  /** Commence, reprend, ou ajoute quelque chose. */
  start(): Promise<void>;
  pause(): void;
  /** Il a fini : le récit se relit. */
  finish(): Promise<void>;
  edit(told: string): void;
  /** Écran fermé : micro rendu, récit gardé. */
  leave(): void;
};

const cut: VisitCut = ({ waitedMs, quietMs, spokenMs }) =>
  waitedMs >= VISIT_PART_MAX_SECONDS * 1000 ||
  (waitedMs >= VISIT_PART_SECONDS * 1000 && quietMs >= VISIT_CUT_MS && spokenMs > 0);

export function createVisit<Audio>(device: VisitDevice<Audio>, draft = ""): Visit {
  let parts: string[] = draft ? [draft] : [];
  const told = () => parts.filter(Boolean).join(" ");
  const room = (seconds: number) => seconds < VISIT_MAX_SECONDS && told().length < VISIT_TOLD_MAX;
  let view: VisitView = {
    mode: draft ? "relit" : "avant",
    told: draft,
    seconds: 0,
    trouble: null,
    room: true,
  };
  const listeners = new Set<() => void>();
  const set = (change: Partial<VisitView>) => {
    view = { ...view, ...change, told: told() };
    view.room = room(view.seconds);
    for (const listener of listeners) listener();
  };
  let running: { stop(): Promise<void> } | null = null;
  let clock: ReturnType<typeof setInterval> | undefined;
  // Chaque prise a son numéro : le micro ouvert trop tard, après une pause, se referme.
  let take = 0;
  // Le texte s'écrit dans l'ordre où il a été dit, même si un morceau est plus long à comprendre.
  let writing: Promise<void> = Promise.resolve();
  const write = (audio: Audio) => {
    const heard = device.understand(audio).catch(() => "echec" as const);
    writing = writing.then(async () => {
      const words = await heard;
      if (typeof words === "object") parts = [...parts, words.text.trim()];
      set(
        typeof words === "object" || words === "rien"
          ? {}
          : { trouble: words === "limite" ? "limite" : "manque" },
      );
    });
  };
  const stop = async () => {
    take++;
    clearInterval(clock);
    const mine = running;
    running = null;
    await mine?.stop();
  };
  const finish = async (trouble?: VisitTrouble) => {
    set({ mode: "ecrit", ...(trouble ? { trouble } : {}) });
    await stop();
    await writing;
    set({ mode: "relit" });
  };

  return {
    view: () => view,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async start() {
      if (running) return;
      const mine = ++take;
      const before = view.mode;
      set({ trouble: null });
      const opened = await device.record(cut, write).catch(() => "absent" as const);
      if (typeof opened === "string") {
        if (mine === take) set({ mode: before, trouble: opened });
        return;
      }
      if (mine !== take) return opened.stop();
      running = opened;
      set({ mode: "ecoute" });
      clock = setInterval(() => {
        set({ seconds: view.seconds + 1 });
        if (!view.room) void finish("maximum");
      }, 1000);
    },
    pause() {
      if (view.mode !== "ecoute") return;
      set({ mode: "pause" });
      void stop();
    },
    finish: () => finish(),
    edit(text) {
      parts = [text];
      set({});
    },
    leave() {
      if (view.mode === "ecoute") set({ mode: "pause" });
      void stop();
    },
  };
}
