# Design Tool Integration Guide

How to mount the 17 features added across the design-tool roadmap (Phases 1-3) from a host page in `apps/web/`.

This guide is companion reading to `DESIGN_TOOL_PHASE_PLAN.md`, which describes _what_ each feature does. This document covers _how_ to wire each one into a host React app.

---

## The pattern

Every feature follows the same three-layer split:

1. **Pure engine module** in `packages/design-tool/src/engine/` — no DOM, no React. Stateless helpers + sometimes a class.
2. **React hook** in `packages/design-tool/src/hooks/` — owns React state + lifecycle. Returns `{ ...state, ...mutations }`.
3. **Stateless control** in `packages/design-tool/src/controls/` — host owns the hook; the panel reads/dispatches.

You import everything from the package root:

```ts
import {
  // Engine helpers (pure, node-testable)
  renderScene, qualityProfileFor, exportArtboardsToPdf, /* ... */
  // Hooks (React state owners)
  useArtboards, useAdaptiveQuality, useTextureManager, /* ... */
  // Panels + controls (stateless)
  ArtboardsPanel, QualitySettingsPanel, RendererBackendPicker, /* ... */
} from "@zomieks/design-tool";
```

Each section below shows the minimal mount pattern. None of these touch the existing `CanvasEngine.ts`; they're all additive.

---

## Phase 1 — UI surfacing of existing engine power

### #16 PDF/X-1a + PDF/X-3 export

Pass the variant into the existing PDF exporter:

```ts
import { exportAsPDF } from "@zomieks/design-tool";

const pdfBlob = await exportAsPDF({
  /* ...existing options... */
  pdfXVariant: "X-1a",       // or "X-3" / "X-4" (default)
  iccProfile: "Fogra39",     // see #10
});
```

The variant selector + ICC profile are validated against each other — pairing an RGB profile with PDF/X-1a throws a clear error.

### #27 Global swatches library

Mount the panel; the host receives the chosen colour and applies it however it likes.

```tsx
import { SwatchesPanel } from "@zomieks/design-tool";

<SwatchesPanel
  currentColor={selectedFill}
  onApply={(hex) => engine.updateObject(selectedId, { fill: hex })}
  // Phase 2 follow-up — see #27-followup below.
  onRecolor={(swatchId, nextHex) => /* propagate to linked objects */}
  selectedObjectId={selectedId}
  onLinkToggle={(swatchId, objectId, nextLinked) => /* link/unlink */}
/>
```

### #10 ICC profile chooser

Wire to a `<select>`:

```tsx
import { ICC_PROFILE_CHOICES } from "@zomieks/design-tool";

<select value={iccProfile} onChange={(e) => setIccProfile(e.target.value)}>
  {ICC_PROFILE_CHOICES.map((p) => (
    <option key={p.id} value={p.id}>{p.label}</option>
  ))}
</select>
```

Compatibility with `pdfXVariant` is enforced by `exportAsPDF`.

### #11 Live per-image DPI badges

Compute per-image badges and overlay them:

```tsx
import { DpiBadgeOverlay, summarizeDpi } from "@zomieks/design-tool";

const badges = images.map((img) => ({
  id: img.id,
  bounds: screenSpaceBoundsOf(img),
  ...summarizeDpi(img.naturalWidth, img.displayWidth),
}));

<DpiBadgeOverlay badges={badges} />
```

### #7 Color-blind proof modes

Wrap the canvas with the SVG-filter shield:

```tsx
import { ColorBlindProofShield, ColorBlindProofPicker } from "@zomieks/design-tool";

const [cvdType, setCvdType] = useState(null);

<ColorBlindProofPicker type={cvdType} onChange={setCvdType} />
<ColorBlindProofShield type={cvdType}>
  <DesignCanvas {...} />
</ColorBlindProofShield>
```

### #8 TAC / ink-limit overlay

Pass the canvas + thresholds; bump `version` whenever the design changes to recompute.

```tsx
import { InkLimitOverlay, InkLimitPicker } from "@zomieks/design-tool";

const [thresholds, setThresholds] = useState({ warn: 250, max: 300 });
const [visible, setVisible] = useState(false);

<InkLimitPicker thresholds={thresholds} setThresholds={setThresholds} visible={visible} setVisible={setVisible} />
<InkLimitOverlay
  sourceCanvas={designCanvasRef.current}
  thresholds={thresholds}
  visible={visible}
  version={designVersion}
/>
```

### #6 CMYK soft-proof toggle

Two integration paths — pick the one that fits your stack.

**Path A: pure CSS shield (no engine access).**
```tsx
import { CmykSoftProofShield, CmykSoftProofToggle } from "@zomieks/design-tool";

const [enabled, setEnabled] = useState(false);

<CmykSoftProofToggle enabled={enabled} onChange={setEnabled} />
<CmykSoftProofShield enabled={enabled}>
  <DesignCanvas />
</CmykSoftProofShield>
```

**Path B: engine flag (pixel-perfect parity with export).**
```tsx
import { useCmykSoftProofToggle } from "@zomieks/design-tool";

const engine = canvasRef.current?.getEngine() ?? null;
const cmyk = useCmykSoftProofToggle(engine);
<CmykSoftProofToggle enabled={cmyk.enabled} onChange={cmyk.setEnabled} />
```

---

## Phase 2 — Real new features

### #27-followup auto-propagate global swatches

Combine the swatch panel with `useSwatchPropagation` to push hex changes to every linked object.

```tsx
import { useSwatchPropagation, SwatchesPanel } from "@zomieks/design-tool";

const swatches = useSwatchPropagation({
  applyColorToObject: (objectId, hex) => engine.updateObject(objectId, { fill: hex }),
  onPropagated: (result) => toast.show(`Updated ${result.appliedTo.length} object(s)`),
});

<SwatchesPanel
  currentColor={selectedFill}
  onApply={(hex) => engine.updateObject(selectedId, { fill: hex })}
  onRecolor={(swatchId, nextHex) => swatches.recolor(swatchId, nextHex)}
  selectedObjectId={selectedId}
  onLinkToggle={(swatchId, objectId, nextLinked) =>
    nextLinked ? swatches.link(swatchId, objectId) : swatches.unlink(swatchId, objectId)
  }
/>
```

When the host deletes an object, call `swatches.unlinkObject(objectId)` so the swatch counts stay accurate.

### #17 Plate separations export

The panel emits the options; the host runs the orchestrator.

```tsx
import { PlateSeparationsPanel, exportPlateSeparationsAsZip } from "@zomieks/design-tool";

const handleExport = async (options) => {
  const blob = await exportPlateSeparationsAsZip(designCanvas, options);
  download(blob, "separations.zip");
};

<PlateSeparationsPanel onExport={handleExport} exporting={false} />
```

### #4 Adaptive quality scaler

Mount the hook; consume `profile.enableSoftProof` etc. inside your render loop.

```tsx
import { useAdaptiveQuality, QualitySettingsPanel } from "@zomieks/design-tool";

const aq = useAdaptiveQuality({ idleResumeMs: 200 });

// Drive interaction lifecycle from your pointer events:
canvas.addEventListener("pointerdown", () => aq.beginInteraction("drag"));
canvas.addEventListener("pointerup", () => aq.endInteraction());
canvas.addEventListener("wheel", () => { aq.beginInteraction("zoom"); /* …debounced endInteraction */ });

// In your render loop, gate expensive passes:
if (aq.profile.enableSoftProof) applyCmykSoftProof(ctx);
if (aq.profile.enableUnsharp) applyUnsharp(ctx);
ctx.canvas.style.transform = `scale(${1 / aq.profile.renderScale})`;

<QualitySettingsPanel
  profile={aq.profile}
  isAdaptive={aq.isAdaptive}
  onToggleAdaptive={aq.setAdaptive}
  onReset={aq.reset}
/>
```

### #26 Appearance stack panel

```tsx
import {
  useAppearanceStack, AppearanceStackPanel, renderAppearanceStack,
} from "@zomieks/design-tool";

const appearance = useAppearanceStack({
  initial: selectedObject?.appearance ?? [],
  onChange: (next) => engine.updateObject(selectedObject.id, { appearance: next }),
});

<AppearanceStackPanel
  stack={appearance.stack}
  addFill={appearance.addFill}
  addStroke={appearance.addStroke}
  remove={appearance.remove}
  move={appearance.move}
  moveByIndex={appearance.moveByIndex}   // ← drag-and-drop reorder polish
  duplicate={appearance.duplicate}
  toggleVisible={appearance.toggleVisible}
  update={appearance.update}
/>

// In your renderer, paint the stack on top of the object's path:
renderAppearanceStack(ctx, (c) => buildPathForObject(c, obj), appearance.stack);
```

### #21 Bezier weight nodes (variable-width strokes)

Two surfaces: the keyboard-friendly panel + the on-canvas drag (host wires pointer events to the hook).

```tsx
import {
  useWidthProfileEditor, WidthProfilePanel, computeWidthHandlePositions,
} from "@zomieks/design-tool";

const widthEditor = useWidthProfileEditor({
  pathPoints: selectedStroke.points,
  maxWidth: selectedStroke.maxWidth,
  onChange: (next) => engine.updateObject(selectedStroke.id, { widthProfile: next }),
});

// Canvas event handlers:
canvas.onpointerdown = (e) => {
  const hit = widthEditor.hitTest(e.offsetX, e.offsetY);
  if (hit) widthEditor.beginDrag(hit.index, hit.side);
  else widthEditor.addPointAt(e.offsetX, e.offsetY);
};
canvas.onpointermove = (e) => widthEditor.dragTo(e.offsetX, e.offsetY);
canvas.onpointerup = () => widthEditor.endDrag();

<WidthProfilePanel
  profile={widthEditor.profile}
  selectedIndex={widthEditor.selectedIndex}
  selectHandle={widthEditor.selectHandle}
  updatePoint={widthEditor.updatePoint}
  removePoint={widthEditor.removePoint}
  addPoint={(t, w) => widthEditor.addPointAt(/* convert t→canvas coords */, /* y */, w)}
  replace={widthEditor.replace}
/>
```

### #1 Worker-offload main render

```tsx
import { useOffscreenRenderer, RendererStatusBadge } from "@zomieks/design-tool";

const renderer = useOffscreenRenderer();

useEffect(() => {
  if (canvasRef.current) renderer.attach(canvasRef.current);
}, [canvasRef.current]);

// Drag-friendly fire-and-forget — coalesces during fast updates.
useEffect(() => {
  renderer.dispatch(currentScene);
}, [currentScene]);

<RendererStatusBadge
  isWorker={renderer.isWorker}
  status={renderer.status}
  lastError={renderer.lastError}
/>
```

The hook auto-detects `OffscreenCanvas` and falls back to a main-thread renderer when unavailable (Safari < 17). Same scene contract either way.

---

## Phase 3 — Large infrastructure

### #22 On-canvas mesh-gradient editing

```tsx
import { useMeshGradientEditor, MeshGradientPanel, renderGradientMesh } from "@zomieks/design-tool";

const mesh = useMeshGradientEditor({
  width: 400, height: 400,
  onChange: (next) => engine.updateObject(id, { meshFill: next }),
});

// Host wires canvas pointer events to mesh.beginDrag / dragTo / endDrag for
// on-canvas handle dragging — see source for the contract. The panel below
// covers the keyboard / a11y path:
<MeshGradientPanel
  mesh={mesh.mesh}
  selectedIndex={mesh.selectedIndex}
  setColor={mesh.setColor}
  setGridSize={mesh.setGridSize}
  applyPreset={mesh.applyPreset}
  reset={mesh.reset}
/>

// In your renderer, paint the mesh fill behind the path:
const fillCanvas = renderGradientMesh(mesh.mesh, w, h);
ctx.drawImage(fillCanvas, x, y);
```

### #19 Multi-page artboards

```tsx
import { useArtboards, ArtboardsPanel } from "@zomieks/design-tool";

const artboards = useArtboards({
  initial: design.artboards,
  initialActiveId: design.activeArtboardId,
  onChange: (next) => save({ artboards: next }),
  onActiveChange: (id) => save({ activeArtboardId: id }),
});

const renderArtboardToBlob = async (artboard) => {
  await loadArtboardScene(artboard.id);
  return canvasToPngBlob(designCanvas);
};

<ArtboardsPanel
  artboards={artboards.artboards}
  activeId={artboards.activeId}
  setActive={artboards.setActive}
  rename={artboards.rename}
  remove={artboards.remove}
  move={artboards.move}
  moveByIndex={artboards.moveByIndex}     // ← drag-and-drop reorder polish
  duplicate={artboards.duplicate}
  addFromTemplate={artboards.addFromTemplate}
  onExportPdf={async () => {
    const pdf = await artboards.exportPdf(renderArtboardToBlob);
    download(pdf, "design.pdf");
  }}
/>
```

### #3 Texture atlas + LOD pyramid

Wrap any image-heavy scene with the manager. Auto-prunes under memory pressure.

```tsx
import { useTextureManager, TextureManagerPanel, generateTextureLod } from "@zomieks/design-tool";

const tex = useTextureManager({ softBudgetBytes: 64e6, hardBudgetBytes: 16e6 });

// Cache an image's LOD pyramid on first sight:
async function ensureImage(id, htmlImage) {
  if (tex.manager.has(id)) return;
  const lod = generateTextureLod(htmlImage);
  tex.manager.storeLod(id, lod);
}

// In your render loop, ask for the right tier per zoom level:
const level = tex.manager.getLod(id, currentZoom);
if (level) ctx.drawImage(level, x, y, w, h);

<TextureManagerPanel stats={tex.stats} evictAll={tex.evictAll} />
```

### #2 WebGPU default render path

```tsx
import {
  useRendererBackend, RendererBackendPicker, type BackendRenderer,
} from "@zomieks/design-tool";

const renderer = useRendererBackend({ initialPreference: "auto" });

useEffect(() => {
  if (canvasRef.current && !renderer.detecting) {
    renderer.attach(canvasRef.current);
  }
}, [canvasRef.current, renderer.detecting]);

useEffect(() => {
  renderer.renderer?.render(currentScene);
}, [currentScene, renderer.renderer]);

<RendererBackendPicker
  preference={renderer.preference}
  setPreference={renderer.setPreference}
  capabilities={renderer.capabilities}
  selection={renderer.selection}
  detecting={renderer.detecting}
/>
```

The `BackendRenderer` interface is identical for Canvas 2D and WebGPU — swap is transparent.

---

## Working example — `DesignToolDiagnostics` HUD

`apps/web/src/components/DesignToolDiagnostics.tsx` mounts the four "infrastructure" panels (`<RendererBackendPicker />`, `<QualitySettingsPanel />`, `<TextureManagerPanel />`, `<RendererStatusBadge />`) as a collapsible bottom-right overlay. It's wired into `DesignPage.tsx` and visible when:

- `import.meta.env.DEV` (Vite dev mode), OR
- `?diag=1` is in the URL, OR
- `localStorage.zomieks_design_diagnostics === "1"`.

Read it as a reference implementation for any of the hooks you're integrating.

---

## Common conventions across all 17 features

- **Stateless presentational components.** Every panel's props are the hook's API surface — never pass an engine handle into a panel.
- **Ref-equal short-circuits.** Pure ops return the same array reference on no-ops; hooks honour that and skip both `setState` and `onChange`.
- **Auto-cleanup on unmount.** Every hook that owns a long-lived resource (worker, texture cache, RAF loop, monitor) auto-disposes when the component unmounts.
- **Test-friendly options.** Every hook + factory accepts injection points (`controller`, `device`, `workerFactory`, `memoryMonitor`, `detect`, `capabilities`) so tests can replace browser-only dependencies with mocks.
- **No CanvasEngine surgery.** None of the 17 features modify `CanvasEngine.ts`. All integrations are additive — host-mountable hooks + panels.

---

## Where to look next

- `DESIGN_TOOL_PHASE_PLAN.md` — what each feature does + roadmap status.
- `packages/design-tool/src/__tests__/` — every hook + engine helper has a test file with usage examples.
- `apps/web/src/components/DesignToolDiagnostics.tsx` — working host integration.
