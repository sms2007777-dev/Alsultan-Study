import { afterEach, describe, expect, it, vi } from "vitest";
import { coalesceRefresh } from "./coalesce-refresh";

afterEach(() => vi.useRealTimers());

describe("coalesceRefresh", () => {
  it("refreshes once for a burst and again for later changes", () => {
    vi.useFakeTimers();
    const refresh = vi.fn();
    const schedule = coalesceRefresh(refresh);
    for (let i = 0; i < 50; i++) schedule();
    vi.advanceTimersByTime(749);
    expect(refresh).toHaveBeenCalledTimes(0);
    vi.advanceTimersByTime(1);
    expect(refresh).toHaveBeenCalledTimes(1);
    schedule();
    vi.advanceTimersByTime(750);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("cancels pending refresh when the subscriber unmounts", () => {
    vi.useFakeTimers();
    const refresh = vi.fn();
    const schedule = coalesceRefresh(refresh);
    schedule();
    schedule.cancel();
    vi.advanceTimersByTime(1000);
    expect(refresh).not.toHaveBeenCalled();
  });
});
