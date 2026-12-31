import { describe, expect, it, vi } from "vitest";
import {
  followThread,
  loadThreadUntil,
  mergeMessages,
  messageTarget,
  parseMessageTarget,
  waitingMessages,
  type MessageThread,
} from "../src/message-thread";

type M = { id: string; at?: string; read?: boolean };
const at = (n: number) => `2026-12-31T10:${String(n).padStart(2, "0")}:00.000001+00:00`;
const range = (from: number, to: number): M[] =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ id: `m${from + i}`, at: at(from + i) }));
const ids = (list: readonly M[]) => list.map((m) => m.id);

describe("mergeMessages", () => {
  it("réunit deux pages sans doublon, dans l'ordre d'envoi, version récente gardée", () => {
    const merged = mergeMessages<M>(range(1, 4), [
      { id: "m3", at: at(3), read: true },
      ...range(4, 5),
    ]);
    expect(ids(merged)).toEqual(["m1", "m2", "m3", "m4", "m5"]);
    expect(merged[2]?.read).toBe(true);
  });

  it("départage deux messages de la même seconde à la microseconde", () => {
    const merged = mergeMessages<M>(
      [{ id: "b", at: "2026-12-31T10:00:00.12+00:00" }],
      [
        { id: "c", at: "2026-12-31T10:00:00.123+00:00" },
        { id: "a", at: "2026-12-31T10:00:00+00:00" },
      ],
    );
    expect(ids(merged)).toEqual(["a", "b", "c"]);
  });

  it("garde l'ordre donné quand les dates manquent (exemples)", () => {
    expect(ids(mergeMessages<M>([], [{ id: "z" }, { id: "a" }]))).toEqual(["z", "a"]);
  });
});

describe("followThread", () => {
  it("garde le message que les nouveaux ont poussé hors de la page relue", () => {
    // Page de 5 : 6 à 10, puis 1 à 5 chargés à la demande, puis le message 11 arrive.
    const thread: MessageThread<M> = { messages: range(1, 10), hasOlder: false };
    const next = followThread(thread, { messages: range(7, 11), hasOlder: true });
    expect(ids(next.messages)).toEqual(ids(range(1, 11)));
    expect(next.hasOlder).toBe(false);
  });

  it("retire un message disparu de la période relue", () => {
    const next = followThread(
      { messages: range(1, 5), hasOlder: false },
      { messages: range(3, 5).filter((m) => m.id !== "m4"), hasOlder: true },
    );
    expect(ids(next.messages)).toEqual(["m1", "m2", "m3", "m5"]);
  });

  it("repart de la page relue si plus rien ne la relie au fil", () => {
    const page = { messages: range(20, 24), hasOlder: true };
    expect(followThread({ messages: range(1, 5), hasOlder: false }, page)).toBe(page);
  });
});

describe("loadThreadUntil", () => {
  const all = range(1, 20);
  const load = (before: string) => {
    const older = all.filter((m) => (m.at ?? "") < before);
    return Promise.resolve({ messages: older.slice(-5), hasOlder: older.length > 5 });
  };

  it("lit les pages jusqu'au message trouvé, pas plus", async () => {
    const loader = vi.fn(load);
    const result = await loadThreadUntil<M>(
      { messages: range(16, 20), hasOlder: true },
      { id: "m8", at: at(8) },
      loader,
    );
    expect(result.found).toBe(true);
    expect(loader).toHaveBeenCalledTimes(2);
    expect(ids(result.older?.messages ?? [])).toEqual(ids(range(6, 15)));
  });

  it("s'arrête une fois la date dépassée quand le message n'existe plus", async () => {
    const loader = vi.fn(load);
    const result = await loadThreadUntil<M>(
      { messages: range(16, 20), hasOlder: true },
      { id: "retiré", at: at(13) },
      loader,
    );
    expect(result).toMatchObject({ found: false, failed: false });
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it("garde les pages déjà lues si la suivante échoue", async () => {
    let calls = 0;
    const result = await loadThreadUntil<M>(
      { messages: range(16, 20), hasOlder: true },
      { id: "m2", at: at(2) },
      (before) => (++calls > 1 ? Promise.resolve(null) : load(before)),
    );
    expect(result).toMatchObject({ found: false, failed: true });
    expect(ids(result.older?.messages ?? [])).toEqual(ids(range(11, 15)));
  });
});

describe("message visé par un lien", () => {
  const hit = { id: "0b9f6c1e-1111-4222-8333-444455556666", at: at(3) };
  it("se relit tel qu'écrit", () => {
    expect(parseMessageTarget(messageTarget(hit))).toEqual(hit);
  });
  it("ignore une adresse abîmée", () => {
    for (const value of ["", "abc", `${hit.id}_`, `${hit.id}_hier`, `x_${hit.at}`]) {
      expect(parseMessageTarget(value)).toBeNull();
    }
  });
});

describe("waitingMessages", () => {
  const mine = (id: string, n: number, body = "ok") => ({ id, mine: true, body, at: at(n) });
  const sending = { body: "ok", after: at(1), status: "sending" as const };

  it("retire la bulle provisoire quand le message est arrivé, un message pour un envoi", () => {
    const second = { ...sending };
    expect(waitingMessages([sending, second], [mine("a", 2)])).toEqual([second]);
    expect(waitingMessages([sending, second], [mine("a", 2), mine("b", 3)])).toEqual([]);
  });

  it("ne confond pas avec le même texte envoyé plus tôt", () => {
    expect(waitingMessages([sending], [mine("avant", 1)])).toEqual([sending]);
  });

  it("garde un refus, mais pas un envoi coupé qui est passé", () => {
    const refused = { ...sending, status: "failed" as const };
    expect(waitingMessages([refused], [mine("a", 2)])).toEqual([refused]);
    expect(waitingMessages([{ ...refused, lost: true }], [mine("a", 2)])).toEqual([]);
  });
});
