/**
 * Unit tests for engine/qualityScaler.ts (#4) — pure profile builder.
 * The hook (useAdaptiveQuality) lives in a separate jsdom test file.
 */
import { describe, it, expect } from "vitest";
import {
  qualityProfileFor,
  profileFromController,
  DEFAULT_INTERACTION_GATES,
  type InteractionMode,
} from "../engine/qualityScaler";
import { AdaptiveQualityController } from "../engine/performanceTools";

describe("qualityProfileFor", () => {
  it("idle + full FPS leaves every pass on at scale 1", () => {
    const p = qualityProfileFor(1, "idle");
    expect(p).toMatchObject({
      renderScale: 1,
      enableSoftProof: true,
      enableUnsharp: true,
      enableShadows: true,
      enableHighQualityResampling: true,
      isReduced: false,
      mode: "idle",
    });
  });

  it("drag mode disables soft-proof + unsharp + HQ resampling, keeps shadows", () => {
    const p = qualityProfileFor(1, "drag");
    expect(p.enableSoftProof).toBe(false);
    expect(p.enableUnsharp).toBe(false);
    expect(p.enableShadows).toBe(true);
    expect(p.enableHighQualityResampling).toBe(false);
    expect(p.isReduced).toBe(true);
  });

  it("zoom mode disables every expensive pass (heaviest gesture)", () => {
    const p = qualityProfileFor(1, "zoom");
    expect(p.enableSoftProof).toBe(false);
    expect(p.enableUnsharp).toBe(false);
    expect(p.enableShadows).toBe(false);
    expect(p.enableHighQualityResampling).toBe(false);
  });

  it("scroll keeps shadows + HQ resampling on, kills only per-pixel passes", () => {
    const p = qualityProfileFor(1, "scroll");
    expect(p.enableShadows).toBe(true);
    expect(p.enableHighQualityResampling).toBe(true);
    expect(p.enableSoftProof).toBe(false);
    expect(p.enableUnsharp).toBe(false);
  });

  it("resize matches zoom severity (every pass off)", () => {
    const p = qualityProfileFor(1, "resize");
    expect(p.enableSoftProof).toBe(false);
    expect(p.enableUnsharp).toBe(false);
    expect(p.enableShadows).toBe(false);
    expect(p.enableHighQualityResampling).toBe(false);
  });

  it("renderScale is clamped to [minScale, 1]", () => {
    expect(qualityProfileFor(0.1, "idle").renderScale).toBe(0.4); // default min
    expect(qualityProfileFor(2, "idle").renderScale).toBe(1);
    expect(qualityProfileFor(0.1, "idle", { minScale: 0.2 }).renderScale).toBe(0.2);
  });

  it("non-finite controller scale falls back to minScale (defensive)", () => {
    const p = qualityProfileFor(NaN, "idle");
    expect(p.renderScale).toBe(0.4);
    expect(p.isReduced).toBe(true);
  });

  it("adaptive=false locks profile at full quality regardless of mode/scale", () => {
    const p = qualityProfileFor(0.4, "zoom", { adaptive: false });
    expect(p).toMatchObject({
      renderScale: 1,
      enableSoftProof: true,
      enableUnsharp: true,
      enableShadows: true,
      enableHighQualityResampling: true,
      isReduced: false,
    });
  });

  it("interactionGates override per-mode, per-pass", () => {
    const p = qualityProfileFor(1, "drag", {
      interactionGates: {
        drag: { softProof: true, unsharp: true, shadows: true, highQualityResampling: true },
      },
    });
    expect(p.enableSoftProof).toBe(true);
    expect(p.enableUnsharp).toBe(true);
    expect(p.enableHighQualityResampling).toBe(true);
    expect(p.isReduced).toBe(false);
  });

  it("isReduced is true whenever any pass is off OR scale < 1", () => {
    expect(qualityProfileFor(0.9, "idle").isReduced).toBe(true);
    expect(qualityProfileFor(1, "drag").isReduced).toBe(true);
    expect(qualityProfileFor(1, "idle").isReduced).toBe(false);
  });

  it("echoes the mode for UI/debug consumption", () => {
    for (const mode of ["idle", "drag", "zoom", "scroll", "resize"] as InteractionMode[]) {
      expect(qualityProfileFor(1, mode).mode).toBe(mode);
    }
  });
});

describe("profileFromController", () => {
  it("reads getRenderScale() and forwards into qualityProfileFor", () => {
    const c = new AdaptiveQualityController();
    // No frames yet → controller returns 1.
    const p = profileFromController(c, "idle");
    expect(p.renderScale).toBe(1);
  });

  it("controller-driven scale flows through after several slow frames", () => {
    const c = new AdaptiveQualityController();
    // Five 60ms frames → avg > maxMs (33ms), aggressive drop to 0.9.
    for (let i = 0; i < 5; i++) c.recordFrame(60);
    const p = profileFromController(c, "idle");
    expect(p.renderScale).toBeLessThan(1);
    expect(p.renderScale).toBeGreaterThanOrEqual(0.4);
    expect(p.isReduced).toBe(true);
  });
});

describe("DEFAULT_INTERACTION_GATES", () => {
  it("exposes idle/drag/zoom/scroll/resize entries", () => {
    expect(Object.keys(DEFAULT_INTERACTION_GATES).sort()).toEqual(
      ["drag", "idle", "resize", "scroll", "zoom"],
    );
  });
  it("idle has every pass on", () => {
    const idle = DEFAULT_INTERACTION_GATES.idle;
    expect(idle.softProof).toBe(true);
    expect(idle.unsharp).toBe(true);
    expect(idle.shadows).toBe(true);
    expect(idle.highQualityResampling).toBe(true);
  });
});
