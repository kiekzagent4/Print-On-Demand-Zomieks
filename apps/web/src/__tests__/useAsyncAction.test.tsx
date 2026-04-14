/* @vitest-environment jsdom */
import { describe, it, expect, vi } from "vitest";
import { renderHook, act, waitFor } from "@testing-library/react";
import { useAsyncAction } from "../hooks/useAsyncAction";

describe("useAsyncAction", () => {
  it("flips busy true → false around an async handler", async () => {
    const handler = vi.fn(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
    const { result } = renderHook(() => useAsyncAction(handler));

    expect(result.current.busy).toBe(false);

    await act(async () => {
      await result.current.run();
    });

    expect(result.current.busy).toBe(false);
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it("ignores double-clicks while busy", async () => {
    let resolveFn: () => void = () => {};
    const handler = vi.fn(
      () => new Promise<void>((r) => { resolveFn = r; }),
    );
    const { result } = renderHook(() => useAsyncAction(handler));

    /* First click — fire & forget so we can observe the busy state. */
    act(() => { void result.current.run(); });
    await waitFor(() => expect(result.current.busy).toBe(true));

    /* Second click while busy — should be a no-op. */
    act(() => { void result.current.run(); });
    expect(handler).toHaveBeenCalledTimes(1);

    /* Resolve the in-flight promise; busy flips back to false. */
    await act(async () => {
      resolveFn();
      await Promise.resolve();
    });
    await waitFor(() => expect(result.current.busy).toBe(false));
  });

  it("captures thrown errors without throwing out of run()", async () => {
    const handler = vi.fn(async () => { throw new Error("nope"); });
    const { result } = renderHook(() => useAsyncAction(handler));

    await act(async () => {
      await result.current.run();
    });

    expect(result.current.busy).toBe(false);
    expect(result.current.error).toBeInstanceOf(Error);
    expect(result.current.error?.message).toBe("nope");
  });

  it("clears prior error on a successful next run", async () => {
    let shouldThrow = true;
    const handler = vi.fn(async () => {
      if (shouldThrow) throw new Error("first");
    });
    const { result } = renderHook(() => useAsyncAction(handler));

    await act(async () => { await result.current.run(); });
    expect(result.current.error?.message).toBe("first");

    shouldThrow = false;
    await act(async () => { await result.current.run(); });
    expect(result.current.error).toBeNull();
  });
});
