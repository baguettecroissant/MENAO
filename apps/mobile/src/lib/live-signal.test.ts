import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emitLiveChange, LIVE_DEBOUNCE_MS, onLiveChange } from "./live-signal";

describe("signal en direct (F-263)", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("regroupe une rafale de changements en un seul rafraîchissement", () => {
    const listener = vi.fn();
    const stop = onLiveChange(listener);
    emitLiveChange();
    emitLiveChange();
    emitLiveChange();
    expect(listener).not.toHaveBeenCalled();
    vi.advanceTimersByTime(LIVE_DEBOUNCE_MS);
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
  });

  it("un écran quitté n'est plus prévenu", () => {
    const listener = vi.fn();
    const stop = onLiveChange(listener);
    stop();
    emitLiveChange();
    vi.advanceTimersByTime(LIVE_DEBOUNCE_MS);
    expect(listener).not.toHaveBeenCalled();
  });
});
