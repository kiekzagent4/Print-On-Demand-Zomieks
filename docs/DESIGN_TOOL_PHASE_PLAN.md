# Design-Tool Pro Roadmap

A phased plan for the 16 features picked from the 30-option menu. Phase 1 lands UI surfacing of code that already exists in the engine. Phases 2 and 3 introduce real new infrastructure (worker-driven render path, WebGPU, mesh-gradient editing, multi-page artboards) and each warrant their own dedicated implementation session.

Status legend: ✅ shipped · 🚧 partial / planned · ⬜ not started

---

## Phase 1 — Surface existing engine power in the UI

Target: 7 features. Most of the engine code already exists in `packages/design-tool/src/engine/`; the work is exposing it through clean controls in `packages/design-tool/src/controls/` and re-exporting from `packages/design-tool/src/index.ts`.

| # | Feature | Engine API ready? | Status | File(s) |
|---|---|---|---|---|
| 16 | PDF/X-1a + PDF/X-3 export modes | Mostly — needs `pdfXVariant` switch + RGB→CMYK plate for X-1a | ✅ | `src/export/exportPDF.ts` |
| 27 | Global swatches library panel | Yes — `proGrade.ts` exposes `loadGlobalColors`, `saveGlobalColor`, `createGlobalColor`; needed `deleteGlobalColor` | ✅ | `src/controls/SwatchesPanel.tsx`, `src/engine/proGrade.ts` |
| 10 | ICC profile chooser at export | No — export pipeline previously embedded sRGB only | ✅ | `src/export/exportPDF.ts` (registry + `iccProfile` option) |
| 11 | Live per-image DPI badges | Partial — `aiQuality.ts` is hidden, so we re-derived the math | ✅ | `src/engine/imageDpi.ts`, `src/controls/DpiBadgeOverlay.tsx` |
| 7 | Color-blind proof modes | Yes — Brettel/Viénot matrices in `advancedTools.ts`; SVG `feColorMatrix` overlay avoids touching the render loop | ✅ | `src/engine/colorBlindFilter.ts`, `src/controls/ColorBlindProof.tsx` |
| 8 | TAC / ink-limit overlay | Yes — wraps the existing `generateInkHeatmap` math with caller-provided thresholds | ✅ | `src/engine/inkLimitOverlay.ts`, `src/controls/InkLimitOverlay.tsx` |
| 6 | CMYK soft-proof toggle | Yes — engine path at `CanvasEngine.ts:2693` (`setCmykPreview`); CSS shim added for hosts without engine access | ✅ | `src/engine/cmykSoftProof.ts`, `src/controls/CmykSoftProof.tsx`, `src/hooks/useCmykSoftProofToggle.ts` |

### Acceptance for Phase 1 features (apply per item)
- Typecheck passes for the design-tool workspace.
- Test added or extended (vitest under `packages/design-tool/src/__tests__/`).
- Re-export from `src/index.ts` so `apps/web` can mount the new control without poking package internals.

### What shipped (commits `ca758fe`, `<this commit>`)
- **#16 PDF/X-1a + PDF/X-3** — `exportAsPDF` accepts a `pdfXVariant` option (`"X-4" | "X-3" | "X-1a"`, default `"X-4"`). X-3 emits a PDF 1.4 header with `/GTS_PDFXVersion (PDF/X-3:2002)`. X-1a emits PDF 1.3, converts the embedded image to DeviceCMYK using `imageDataToCmyk`, declares a CGATS-21 OutputIntent, and writes color bars in CMYK ink. Backwards compatible — existing callers default to X-4.
- **#27 Global swatches** — new `SwatchesPanel.tsx` control + `deleteGlobalColor` in `proGrade.ts`. The panel offers create / rename / delete / apply via a callback the host app provides. Persistence is `localStorage` via the existing `proGrade` API. Auto-propagation across linked design objects is **deferred to Phase 2** (requires hooking into `DesignToolV2.tsx`'s render loop).
- **#10 ICC profile chooser** — new `iccProfile` option on `exportAsPDF` lets callers pick from `sRGB | AdobeRGB | ProPhotoRGB | CGATS21_CRPC1 | Fogra39 | GRACoL2013`. Each profile carries its own OutputIntent metadata; sRGB stays embedded, others are declared by name and switch the image color space to `/DeviceRGB` or `/DeviceCMYK`. Compatibility is enforced — pairing an RGB profile with PDF/X-1a (or a CMYK profile with X-3/X-4) throws a clear error. New helpers `getIccProfileSpec`, `ICC_PROFILE_CHOICES` exported for UI dropdowns.
- **#11 Live per-image DPI badges** — new `engine/imageDpi.ts` exports `effectiveDpi`, `dpiSeverity`, `summarizeDpi` (pure math, no canvas/DOM). New `<DpiBadgeOverlay />` control renders absolutely-positioned colour-coded pills (green ≥300 DPI, amber 150–299, red <150) over the canvas. Host integration mirrors the `SwatchesPanel` pattern: caller computes screen-space bounds + `summarizeDpi(...)` per image and passes the array in. The math intentionally re-derives `aiQuality.ts:79`'s formula because the AI-quality module is intentionally not exported.
- **#7 Color-blind proof modes** — new `engine/colorBlindFilter.ts` converts the existing Brettel/Viénot matrices in `advancedTools.ts:CVD_MATRICES` to SVG `feColorMatrix` value strings. `<ColorBlindProofShield type={…}>` wraps the canvas with a CSS `filter: url(#…)` (zero-cost when `type` is `null`). `<ColorBlindProofPicker />` is a stateless segmented control. GPU-accelerated and avoids touching `CanvasEngine`'s pixel pipeline; agrees with the CPU-side `applyColorBlindSim` used by export pipelines.
- **#8 TAC / ink-limit overlay** — new `engine/inkLimitOverlay.ts` exposes `tacFromRgb`, `buildInkHeatmap` and `summarizeInkUsage` with caller-provided thresholds (the existing `generateInkHeatmap` in `printQualityUtils.ts` had hardcoded 250%/300% — fine for one printer, not portable). New `<InkLimitOverlay sourceCanvas thresholds visible version onSummary />` paints the heatmap onto a transparent `<canvas>` overlaid on the source; recomputes via `requestIdleCallback` so it doesn't block interaction. `<InkLimitPicker />` is the stateless on/off + dual threshold-slider + summary readout. Host raises a `version` integer whenever the design changes to trigger a recompute.
- **#6 CMYK soft-proof toggle** — two integration paths shipped together. `engine/cmykSoftProof.ts` exposes a 3×3 linear approximation of the engine's per-pixel `applyCmykSoftProof` plus an SVG `feColorMatrix` value-string helper. `<CmykSoftProofShield enabled>{children}</CmykSoftProofShield>` wraps the canvas with `filter: url(#…)` for a zero-cost GPU shim; works with no engine access. `<CmykSoftProofToggle enabled onChange />` is the small on/off button. `useCmykSoftProofToggle(engine)` is a tiny hook that wires the engine flag at `CanvasEngine.ts:2693` (`getCmykPreview` / `setCmykPreview`) for hosts that want pixel-perfect parity with the export pipeline. Hook is null-safe so it can be mounted before the engine is ready.

**Phase 1 complete (7 of 7 shipped).** All quick UI wins for surfacing existing engine power are in.

**Phase 2 progress: 5 of 6 shipped (#27-followup, #17, #4, #26, #21).**
- **#27-followup auto-propagate global swatches** — pure data-layer module `engine/swatchLinks.ts` adds `linkObjectToSwatch` / `unlinkObjectFromSwatch` / `unlinkObjectFromAllSwatches` (idempotent + null-safe), reverse lookup `findSwatchesLinkingObject`, and the propagation primitive `propagateSwatchChange(swatchId, nextHex, applyColorToObject)`. The primitive normalises the hex, persists the new value, and fans the colour out to every linked object via the host callback — exception-tolerant per object so one bad apply doesn't stall the rest. New `useSwatchPropagation` hook owns React state, refreshes on the cross-tab `storage` event, and exposes `{ swatches, recolor, link, unlink, unlinkObject, refresh }`. `SwatchesPanel` gets two new optional props: `onRecolor(id, hex)` (fires only when the hex actually changes during edit-commit) and `selectedObjectId + onLinkToggle` (renders a per-row Link/Linked button when both are supplied). All existing host wiring keeps working unchanged — every new prop is optional.
- **#17 plate separations export** — new `engine/plateSeparations.ts` orchestrates the existing screen-printing primitives (`generateCmykPlates`, `generateSpotColorPlate`, `halftoneScreenPlate`, `CMYK_HALFTONE_ANGLES`) plus the existing `createZipFromBlobs` into a one-call export. Exposes pure helpers (`slugifyPlateName`, `plateFilename`, `resolveHalftoneAngle`, `validatePlateSeparationsOptions`, `buildPlateManifest`) so filename + manifest behaviour is node-testable, plus the browser-only orchestrator (`generatePlateCanvases`, `canvasToPngBlob`, `exportPlateSeparationsAsZip`). Standard CMYK angles applied automatically (C 15° / M 75° / Y 0° / K 45°), with `anglesByPlate` overrides for spots (default 22.5°). Optional `manifest.json` bundled into the ZIP describes plate name, kind (process/spot), filename, halftone angle + LPI, and source dimensions — gives downstream printer software everything it needs without re-parsing the design. New `<PlateSeparationsPanel />` is a stateless config UI: CMYK toggle, halftone block (LPI + DPI inputs), spot-colour list (add/remove with colour picker + tolerance), manifest toggle, live error list, and an Export button that emits a `PlateSeparationsOptions` to the host's `onExport` callback. Validation runs on every change so the button state reflects readiness. PNG output for v1; TIFF wrapping could plug in later via `buildLayeredTiff` from `professionalExport2.ts`.
- **#4 adaptive quality scaler** — `engine/qualityScaler.ts` adds the actionable layer the existing `AdaptiveQualityController` was missing: a `QualityProfile { renderScale, enableSoftProof, enableUnsharp, enableShadows, enableHighQualityResampling, isReduced, mode }` derived from the controller's FPS-driven scale combined with the active `InteractionMode` (`idle | drag | zoom | scroll | resize`). Default gate table errs on the side of skipping more during zoom/resize (heaviest gestures) than scroll (lightest). Pure `qualityProfileFor(scale, mode, options)` is node-testable; `profileFromController(controller, mode)` is the convenience wrapper. New `useAdaptiveQuality` hook owns the controller (or accepts an injected one), tracks the interaction mode with `beginInteraction(mode)` / debounced `endInteraction()` (default 200 ms grace prevents flicker between consecutive gestures), and optionally installs a RAF loop to auto-record frame times. `setAdaptive(false)` locks at full quality without unmounting. Stateless `<QualitySettingsPanel />` shows the live mode + scale bar + per-pass pills + adaptive toggle — useful for debug overlays and power-user settings.
- **#26 appearance stack panel** — `proGrade.ts` already exposed the `AppearanceLayer` union (fill or stroke + opacity + blendMode), but nothing managed a stack of them per object and nothing rendered them. New `engine/appearanceStack.ts` extends the type with `id` + `visible` (so React keys + reorder work cleanly), ships pure immutable CRUD/reorder/duplicate/visibility ops (each returns the same array reference when no change is needed — short-circuits useless re-renders downstream), and adds the rendering primitive `renderAppearanceStack(ctx, drawPath, stack)` that iterates bottom-to-top, wraps every visible layer in `save`/`restore`, sets per-layer state, calls the host's `drawPath(ctx)` to build the path, then dispatches to `fill()` or `stroke()` based on layer type. Tests use a recording mock 2D context (typed via the new `AppearanceRenderContext` interface) to assert exact call sequences without touching jsdom canvas. New `useAppearanceStack` hook owns the array, exposes `{ stack, addFill, addStroke, remove, move, duplicate, toggleVisible, update, replace, clear }` with stable identities, and only fires `onChange` when a mutation actually changed the array (mirroring the pure ops' contract). Stateless `<AppearanceStackPanel />` editor reverses display order so top-of-list = top-of-paint-order (Photoshop / Illustrator convention), per-row controls cover visibility, color, stroke width, opacity slider, blend mode select, ↑/↓ reorder, duplicate, remove. Drag-handle UX deferred to a follow-up.
- **#21 Bezier weight nodes** — `advancedVector.ts` already had sparse `StrokeWidthProfile` ops (`addWidthControlPoint`, `removeWidthControlPoint`, smooth `sampleStrokeWidth`) and a canvas overlay renderer (`renderWidthProfileHandles`); `fineDetail.ts:renderVariableWidthStroke` already drew variable-width strokes from a dense `number[]`. The two were unconnected and there was no per-index update, no hit-testing, no UI. New `engine/widthProfileEditor.ts` bridges everything: `pointAlongPath` + `cumulativeLengths` + `totalPathLength` (path geometry); `computeWidthHandlePositions(pathPoints, profile, maxWidth)` returns the per-handle structured geometry the canvas renderer was computing internally so React overlays can use it directly; `hitTestWidthHandle(positions, x, y, hitRadius)` returns the closest handle within the radius (resolved by min distance, returns `{ index, side, distance }`); `updateWidthControlPoint(profile, index, patch)` adds the missing per-index mutation with clamp + re-sort + ref-equal short-circuit; `tNearestPoint(points, x, y)` projects an arbitrary canvas point onto the polyline so users can click empty stretches to add new control points at exactly that t; `sampleProfileToArray(profile, count)` converts the sparse profile into the dense `number[]` shape `renderVariableWidthStroke` consumes; `defaultStrokeWidthProfile` (calligraphic ribbon) + `uniformStrokeWidthProfile` (constant width). New `useWidthProfileEditor` hook owns `{ profile, handles, selectedIndex, isDragging, selectHandle, hitTest, beginDrag, dragTo, endDrag, addPointAt, removePoint, updatePoint, replace, reset }` and implements the drag-to-resize arithmetic (project pointer onto the path normal at the dragging handle's t, clamp signed distance to ≥ 0, divide by `maxWidth/2` for the multiplier; right-side handle flips sign so dragging away from the path always grows the width). Stateless `<WidthProfilePanel />` is the keyboard-friendly + a11y alternative surface to the on-canvas drag UX: per-row t-position + width sliders + remove, plus a preset bar (Uniform / Calligraphic / Taper end / Taper both / Bullet) that calls `replace` with a curated profile. Tests use a horizontal test path so the path normal is `(0, +1)` (matches the engine's existing convention from `advancedVector.ts:537-539`); both pure helpers and hook drag arithmetic are pinned numerically.

Next sessions: only **#1 worker-offload render** remains in Phase 2. Then Phase 3 (large infrastructure: #2 WebGPU, #3 atlas+LOD, #19 multi-page artboards, #22 mesh-gradient editing).

---

## Phase 2 — Real new features (one focused session each)

| # | Feature | Effort | Notes |
|---|---|---|---|
| 4 | Adaptive quality scaler | M | ✅ Shipped — `engine/qualityScaler.ts` + `hooks/useAdaptiveQuality.ts` + `<QualitySettingsPanel />`. Combines the existing `AdaptiveQualityController` FPS-driven scale with a per-interaction-mode pass gate (drag / zoom / scroll / resize / idle). Hosts call `beginInteraction` / `endInteraction`; profile gates soft-proof, unsharp, shadows, HQ resampling. Debounced idle resume prevents flicker. |
| 1 | Worker-offload main render | M | `createOffscreenRenderWorker` exists; needs message-protocol stabilisation + fallback path when `OffscreenCanvas` unsupported (Safari < 17). |
| 17 | Plate separations export | M | ✅ Shipped — `engine/plateSeparations.ts` orchestrator + `<PlateSeparationsPanel />`. CMYK + arbitrary spot plates, optional halftone (per-plate angle override), manifest.json bundled into a single ZIP via the existing `exportZip` + `professionalExport` primitives. PNG output for v1; TIFF could be a follow-up using `buildLayeredTiff`. |
| 21 | Bezier weight nodes (variable-width strokes UI) | M | ✅ Shipped — `engine/widthProfileEditor.ts` (positions, hit-test, update, dense sample, t-projection) + `useWidthProfileEditor` hook (drag-to-resize lifecycle) + `<WidthProfilePanel />` (per-point sliders + presets). Bridges `advancedVector.ts` sparse profile with `fineDetail.ts:renderVariableWidthStroke` dense `number[]`. |
| 26 | Appearance stack panel | M | ✅ Shipped — `engine/appearanceStack.ts` extends `AppearanceLayer` with `id` + `visible`, ships pure CRUD/reorder/duplicate ops, and a `renderAppearanceStack(ctx, drawPath, stack)` primitive that wraps each layer in save/restore. `useAppearanceStack` hook + `<AppearanceStackPanel />` editor (reverse-display, ↑/↓/⤒/⤓ reorder, blend mode, visibility, dup, remove). |
| 27-followup | Auto-propagate global swatches across design | S | ✅ Shipped — `engine/swatchLinks.ts` + `hooks/useSwatchPropagation.ts` + `SwatchesPanel.onRecolor` / `onLinkToggle` props. Hosts wire `applyColorToObject` and every linked object updates on swatch recolour. |

## Phase 3 — Infrastructure / large features

| # | Feature | Effort | Notes |
|---|---|---|---|
| 2 | WebGPU default render path | L | `detectBestRenderer` + WebGPU shaders exist in `gpuRenderer.ts`; needs full integration into `CanvasEngine`'s draw loop with feature-flag rollback. |
| 3 | Texture atlas + LOD pyramid | L | `buildClipartAtlas`, `generateTextureLod`, `buildImagePyramid` exist; needs upload manager + LRU eviction tied to GPU memory pressure. |
| 19 | Multi-page artboards | L | New data-model concept (current engine assumes single canvas). Needs page tabs, per-page state, multi-page PDF export via `buildMultiPagePdf`. |
| 22 | On-canvas mesh-gradient editing | L | `renderGradientMesh` already renders mesh; needs interactive control points, drag handles, and persistence. |

---

## Phase 1 verification (this commit)

1. `npx vitest run packages/design-tool/src/__tests__/exportPDF.test.ts` — checks PDF/X variant headers, CMYK fallback for X-1a.
2. `npx vitest run packages/design-tool/src/__tests__/swatches.test.ts` — checks `createGlobalColor`, `saveGlobalColor`, `deleteGlobalColor` round-trip via `localStorage`.
3. `npm run typecheck --workspace @zomieks/design-tool` — clean for changed files.
4. Manual: integrate `SwatchesPanel` into a host page (next session) and verify `localStorage` persistence across reloads.

---

## Critical files in scope across all 3 phases

- `packages/design-tool/src/engine/CanvasEngine.ts` — main render loop (Phase 1 #6/#11; Phase 2 #1/#4; Phase 3 #2/#3)
- `packages/design-tool/src/engine/proGrade.ts` — swatches, graphic styles, appearance stack data
- `packages/design-tool/src/engine/colorProfile.ts` — ICC + CMYK conversion (Phase 1 #16/#10; Phase 2 #17)
- `packages/design-tool/src/engine/professionalExport.ts` — CMYK plates, halftone (Phase 2 #17)
- `packages/design-tool/src/engine/advancedTools.ts` — color-blind sim, curves/levels (Phase 1 #7)
- `packages/design-tool/src/engine/printQualityUtils.ts` — ink heatmap, dirty-rect (Phase 1 #8)
- `packages/design-tool/src/engine/gpuRenderer.ts` — WebGPU + LOD (Phase 3 #2/#3)
- `packages/design-tool/src/engine/performanceTools.ts` — worker pool, atlas (Phase 2 #1; Phase 3 #3)
- `packages/design-tool/src/engine/advancedVector.ts` — variable-width stroke (Phase 2 #21)
- `packages/design-tool/src/export/exportPDF.ts` — PDF generation (Phase 1 #16/#10)
- `packages/design-tool/src/index.ts` — public package surface; every new control/util needs an export here

## Out of the original 30 (not picked, parked for later)

#5 incremental filter caching, #9 Lab/ΔE picker, #12 overprint/auto-trap, #13 moiré warning, #14 transparency-flatten preview, #15 bleed visualizer, #18 embroidery DST/PES, #20 print-marks toggle in export dialog, #23 text-on-path live handles, #24 optical kerning + tracking, #25 paragraph composer, #28 curves & levels dialog, #29 envelope distort + perspective tool, #30 page/artboard manager (subsumed under Phase 3 #19).
