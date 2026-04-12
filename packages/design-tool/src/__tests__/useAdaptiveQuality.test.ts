// @vitest-environment jsdom
/**
 * Hook tests for useAdaptiveQuality (#4).
 * jsdom env gives us setTimeout + a stub-friendly window/RAF surface.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { renderHook, act } from "@testing-library/react";
import { useAdaptiveQuality } from "../hooks/useAdaptiveQuality";
import { AdaptiveQualityController } from "../engine/performanceTools";

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("useAdaptiveQuality", () => {
  it("starts in idle mode at full quality", () => {
    const { result } = renderHook(() => useAdaptiveQuality({ autoRecordFrames: false }));
    expect(result.current.mode).toBe("idle");
    expect(result.current.profile.renderScale).toBe(1);
    expect(result.current.profile.isReduced).toBe(false);
    expect(result.current.isAdaptive).toBe(true);
  });

  it("beginInteraction immediately switches mode + reduces profile", () => {
    const { result } = renderHook(() => useAdaptiveQuality({ autoRecordFrames: false }));
    act(() => result.current.beginInteraction("drag"));
    expect(result.current.mode).toBe("drag");
    expect(result.current.profile.enableSoftProof).toBe(false);
    expect(result.current.profile.enableUnsharp).toBe(false);
    expect(result.current.profile.isReduced).toBe(true);
  });

  it("endInteraction is debounced by idleResumeMs", () => {
    const { result } = renderHook(() =>
      useAdaptiveQuality({ autoRecordFrames: false, idleResumeMs: 200 }),
    );
    act(() => result.current.beginInteraction("zoom"));
    expect(result.current.mode).toBe("zoom");
    act(() => result.current.endInteraction());
    // Still zooming during the grace period.
    expect(result.current.mode).toBe("zoom");
    act(() => { vi.advanceTimersByTime(199); });
    expect(result.current.mode).toBe("zoom");
    act(() => { vi.advanceTimersByTime(2); });
    expect(result.current.mode).toBe("idle");
  });

  it("a fresh beginInteraction cancels the pending idle timer (no flicker)", () => {
    const { result } = renderHook(() =>
      useAdaptiveQuality({ autoRecordFrames: false, idleResumeMs: 200 }),
    );
    act(() => result.current.beginInteraction("drag"));
    act(() => result.current.endInteraction());
    act(() => { vi.advanceTimersByTime(150); });
    act(() => result.current.beginInteraction("drag"));
    act(() => { vi.advanceTimersByTime(500); });
    expect(result.current.mode).toBe("drag");
  });

  it("idleResumeMs <= 0 returns to idle synchronously", () => {
    const { result } = renderHook(() =>
      useAdaptiveQuality({ autoRecordFrames: false, idleResumeMs: 0 }),
    );
    act(() => result.current.beginInteraction("drag"));
    act(() => result.current.endInteraction());
    expect(result.current.mode).toBe("idle");
  });

  it("recordFrame forwards into the controller and surfaces a reduced scale", () => {
    const controller = new AdaptiveQualityController();
    const { result } = renderHook(() =>
      useAdaptiveQuality({ autoRecordFrames: false, controller }),
    );
    act(() => {
      // Five slow frames push the controller out of "plenty of headroom".
      for (let i = 0; i < 5; i++) result.current.recordFrame(60);
    });
    expect(result.current.profile.renderScale).toBeLessThan(1);
  });

  it("setAdaptive(false) locks the profile at full quality even mid-drag", () => {
    const { result } = renderHook(() => useAdaptiveQuality({ autoRecordFrames: false }));
    act(() => result.current.beginInteraction("zoom"));
    expect(result.current.profile.enableSoftProof).toBe(false);
    act(() => result.current.setAdaptive(false));
    expect(result.current.isAdaptive).toBe(false);
    expect(result.current.profile.renderScale).toBe(1);
    expect(result.current.profile.enableSoftProof).toBe(true);
    expect(result.current.profile.enableUnsharp).toBe(true);
  });

  it("reset() clears the controller buffer + returns to idle", () => {
    const controller = new AdaptiveQualityController();
    const { result } = renderHook(() =>
      useAdaptiveQuality({ autoRecordFrames: false, controller }),
    );
    act(() => {
      for (let i = 0; i < 5; i++) result.current.recordFrame(60);
      result.current.beginInteraction("zoom");
    });
    expect(result.current.profile.isReduced).toBe(true);
    expect(result.current.mode).toBe("zoom");
    act(() => result.current.reset());
    expect(result.current.mode).toBe("idle");
    expect(result.current.profile.renderScale).toBe(1);
  });

  it("respects custom interactionGates overrides", () => {
    const { result } = renderHook(() =>
      useAdaptiveQuality({
        autoRecordFrames: false,
        interactionGates: {
          drag: { softProof: true, unsharp: true, shadows: true, highQualityResampling: true },
        },
      }),
    );
    act(() => result.current.beginInteraction("drag"));
    expect(result.current.profile.enableSoftProof).toBe(true);
    expect(result.current.profile.enableUnsharp).toBe(true);
    expect(result.current.profile.isReduced).toBe(false);
  });

  it("cleans up the pending idle timer on unmount", () => {
    const { result, unmount } = renderHook(() =>
      useAdaptiveQuality({ autoRecordFrames: false, idleResumeMs: 200 }),
    );
    act(() => result.current.beginInteraction("drag"));
    act(() => result.current.endInteraction());
    expect(() => { unmount(); vi.advanceTimersByTime(500); }).not.toThrow();
  });
});
