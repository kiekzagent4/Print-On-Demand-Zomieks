export { DesignTool, DesignToolSafe } from "./DesignToolV2";
export type { DesignToolProps } from "./DesignToolV2";

export type {
  DesignElement,
  DesignState,
  DesignExportPayload,
  TextElement,
  ImageElement,
  DesignObject,
  TextObject,
  ImageObject,
  ShapeObject,
  ShapeType,
  GradientFill,
  GradientStop,
  PatternFill,
  Fill,
  WarpType,
  ImageFilters,
} from "./engine/types";

export type { CanvasHandle, FabricCanvasHandle } from "./canvas/DesignCanvasV2";

export {
  TSHIRT_COLORS,
  CHEST_SAFEZONE,
  FRONT_SAFEZONE,
  BACK_SAFEZONE,
  TSHIRT_SAFEZONES,
  CANVAS_W,
  CANVAS_H,
  MOCKUP_EXPORT_SCALE,
  MOCKUP_EXPORT_W,
  MOCKUP_EXPORT_H,
  getSafezoneForSide,
} from "./templates/tshirt";
export type { TshirtColor, Rect, TshirtSide } from "./templates/tshirt";

export { MockupPreview } from "./preview/MockupPreview";

export { ColorWheel } from "./controls/ColorWheel";
export { FilterPanel } from "./controls/FilterPanel";
export { FONT_PAIRINGS } from "./fonts/fontPairings";
export type { FontPairing } from "./fonts/fontPairings";

export { ShortcutsOverlay } from "./controls/ShortcutsOverlay";
export { ClipartBrowser } from "./controls/ClipartBrowser";
export { HistoryPanel } from "./controls/HistoryPanel";
export type { HistorySnapshot } from "./controls/HistoryPanel";
export { DESIGN_TEMPLATES, TEMPLATE_CATEGORIES } from "./templates/designTemplates";
export type { DesignTemplate, TemplateCategory } from "./templates/designTemplates";
export { CLIPART_LIBRARY, CLIPART_CATEGORIES } from "./clipart/clipartLibrary";
export type { ClipartItem, ClipartCategory } from "./clipart/clipartLibrary";

export { QuadTree } from "./engine/SpatialIndex";
export { validateDesign } from "./engine/printValidation";
export type { ValidationResult, ValidationSeverity } from "./engine/printValidation";
export { ImageEditor } from "./controls/ImageEditor";
export { RulerOverlay } from "./controls/RulerOverlay";
export {
  exportAsPDF,
  getPdfXVariantSpec,
  getIccProfileSpec,
  ICC_PROFILE_CHOICES,
} from "./export/exportPDF";
export type {
  PdfXVariant, PdfXVariantSpec,
  IccProfileChoice, IccProfileSpec,
} from "./export/exportPDF";
export { createZipFromBlobs, downloadBlob } from "./export/exportZip";
export {
  downloadProPackage, downloadPrintVendorPackage, generateIllustratorSvg,
} from "./export/proPackage";
export type { ProPackageOptions } from "./export/proPackage";

export { PRODUCT_TEMPLATES } from "./templates/products";
export type { ProductTemplate } from "./templates/products";
export { BulkCreatePanel } from "./controls/BulkCreatePanel";
export type { BulkCreateOptions } from "./controls/BulkCreatePanel";
export {
  createVersionHistory,
  addVersion,
  renameVersion,
  restoreVersion,
  deleteVersion,
  serializeVersionHistory,
  deserializeVersionHistory,
  statesEqual,
} from "./engine/versionHistory";
export type { DesignVersion, VersionHistory } from "./engine/versionHistory";

export { exportDesignAsPng, exportPrintArea } from "./export/exportDesignV2";
export { rgbToCmyk, cmykToRgb, getSrgbProfile } from "./engine/colorProfile";
export { findClosestSpotColor, SPOT_COLORS } from "./engine/printValidation";
export { PreflightChecklist } from "./controls/PreflightChecklist";
export { verifyExportResolution, getPrintFormatInfo, buildPrintDeliveryMetadata } from "./engine/ExportManager";
export type { PrintFormat, PrintDeliveryMetadata } from "./engine/ExportManager";

// Batch 1: Image filters
export { applyPixelate, applyPosterize, applyInvert, applyNoise, applyEmboss, applyPixelFilters } from "./engine/imageFilters";

// Batch 4-6: Advanced tools
export {
  buildCurveLUT, applyCurves, applyLevels, extractPalette,
  applyColorBlindSim, detectEdges,
  saveStylePreset, loadStylePresets, deleteStylePreset,
  generateRepeatPattern, renderDimensionLine,
} from "./engine/advancedTools";
export type { CurvePoint, CVDType, StylePreset, DimensionAnnotation } from "./engine/advancedTools";

// Print quality utilities (items 16-30)
export {
  mergeDirtyRects, rectsOverlap,
  hexToOklab, oklabToHex, interpolateOklab,
  generateGamutWarning, generateInkHeatmap,
  simulateWhiteUnderbase, applyTrapping,
  cacheBitmapToIDB, getCachedBitmapFromIDB,
  designToSVG,
} from "./engine/printQualityUtils";
export type { DirtyRect } from "./engine/printQualityUtils";
export { applyGeometricDisplacement } from "./engine/displacementMap";

// CorelDRAW parity utilities
export {
  wrapText, checkTextFrameOverflow,
  splitIntoRuns, renderRichTextLine,
  sampleCanvasColor,
  applyPivotRotation, renderPivotIndicator,
} from "./engine/corelDrawParity";
export type { TextRun } from "./engine/corelDrawParity";
export { TransformPanel } from "./controls/TransformPanel";
export { ObjectInspector } from "./controls/ObjectInspector";

// Items 1-4, 20: Node editing and snap utilities
export {
  convertShapeToPath, tracePathFromNodes, renderNodeHandles,
  insertNodeOnSegment, deleteNode, setNodeType, moveHandle,
  computeSnapTargets,
} from "./engine/nodeEditor";
export type { PathNode, NodeType, SnapTarget } from "./engine/nodeEditor";

// Phase 2: Advanced path operations (pathfinder, offset, simplify, split)
export {
  pathfinderRaster, offsetPath, outlineStroke, simplifyPath,
  joinPaths, splitPathAtNode, scissorsSplitSegment, knifeCut,
} from "./engine/pathOperations";
export type { PathfinderOp } from "./engine/pathOperations";

// Phases 3-6: Pro-grade features
export {
  loadGraphicStyles, saveGraphicStyle, deleteGraphicStyle, createGraphicStyle,
  loadGlobalColors, saveGlobalColor, createGlobalColor, deleteGlobalColor,
  traceRectWithCorners, markGroupAsCompound,
  applyLiveEffects, reshapePath, envelopeDistort, perspectiveDistort,
  findSmartGuides, distributeEqualSpacing,
  getRulerOrigin, setRulerOrigin, toRulerCoords, lockGroup,
  detectWebGLSupport, createWorkerPool,
  cacheImageTile, getCachedTile,
  computeVisibleRange, TileCache,
} from "./engine/proGrade";
export { SwatchesPanel } from "./controls/SwatchesPanel";

// Global swatch link + propagation runtime (#27 follow-up)
export {
  normalizeSwatchHex,
  linkObjectToSwatchPure, unlinkObjectFromSwatchPure,
  linkObjectToSwatch, unlinkObjectFromSwatch, unlinkObjectFromAllSwatches,
  findSwatchesLinkingObject, getLinkedObjectIds,
  propagateSwatchChange,
} from "./engine/swatchLinks";
export type { PropagateSwatchChangeResult } from "./engine/swatchLinks";
export { useSwatchPropagation } from "./hooks/useSwatchPropagation";
export type {
  UseSwatchPropagationOptions, UseSwatchPropagationApi,
} from "./hooks/useSwatchPropagation";

// Plate separations export (#17) — orchestrator + panel
export {
  DEFAULT_SPOT_HALFTONE_ANGLE,
  slugifyPlateName, plateFilename, resolveHalftoneAngle,
  validatePlateSeparationsOptions, buildPlateManifest,
  canvasToPngBlob, generatePlateCanvases, exportPlateSeparationsAsZip,
} from "./engine/plateSeparations";
export type {
  SpotColorSpec, HalftoneOptions, PlateSeparationsOptions,
  PlateKind, PlateManifestEntry, PlateManifest,
} from "./engine/plateSeparations";
export { PlateSeparationsPanel } from "./controls/PlateSeparationsPanel";

// Adaptive quality scaler (#4) — interaction-aware render-quality profile
export {
  qualityProfileFor, profileFromController,
  DEFAULT_INTERACTION_GATES,
} from "./engine/qualityScaler";
export type {
  InteractionMode, QualityProfile, QualityScalerOptions, InteractionGates,
} from "./engine/qualityScaler";
export { useAdaptiveQuality } from "./hooks/useAdaptiveQuality";
export type {
  UseAdaptiveQualityOptions, UseAdaptiveQualityApi,
} from "./hooks/useAdaptiveQuality";
export { QualitySettingsPanel } from "./controls/QualitySettingsPanel";

// Appearance stack — multi-fill / multi-stroke per object (#26)
export {
  APPEARANCE_BLEND_MODES,
  createFillLayer, createStrokeLayer,
  addLayerToStack, removeLayerFromStack, moveLayerInStack, moveLayerByIndex,
  updateLayerInStack, duplicateLayerInStack, toggleLayerVisibility,
  findLayer, renderAppearanceStack,
} from "./engine/appearanceStack";
export type {
  AppearanceStackLayer, AppearanceBlendMode,
  AppearanceRenderContext, MoveDirection,
  CreateFillLayerOptions, CreateStrokeLayerOptions,
} from "./engine/appearanceStack";
export { useAppearanceStack } from "./hooks/useAppearanceStack";
export type {
  UseAppearanceStackOptions, UseAppearanceStackApi,
} from "./hooks/useAppearanceStack";
export { AppearanceStackPanel } from "./controls/AppearanceStackPanel";

// Variable-width stroke editor (#21) — Bezier weight nodes
export {
  defaultStrokeWidthProfile, uniformStrokeWidthProfile,
  pointAlongPath, cumulativeLengths, totalPathLength,
  computeWidthHandlePositions, hitTestWidthHandle,
  updateWidthControlPoint, tNearestPoint,
  sampleProfileToArray,
} from "./engine/widthProfileEditor";
export type {
  HandleSide, WidthHandlePosition, PathPoint as WidthPathPoint,
  PointAlongPath, HandleHit,
} from "./engine/widthProfileEditor";
export { useWidthProfileEditor } from "./hooks/useWidthProfileEditor";
export type {
  UseWidthProfileEditorOptions, UseWidthProfileEditorApi,
} from "./hooks/useWidthProfileEditor";
export { WidthProfilePanel } from "./controls/WidthProfilePanel";

// Worker-offload main render (#1) — typed scene + worker client + main-thread fallback
export {
  renderScene, getRenderSceneSource,
} from "./engine/sceneRenderer";
export type {
  Scene, SceneObject, SceneTransform, SceneRenderContext,
  RectSceneObject, CircleSceneObject, LineSceneObject,
  PolygonSceneObject, ImageSceneObject,
} from "./engine/sceneRenderer";
export {
  createOffscreenRenderer, isOffscreenSupported, buildWorkerSource,
} from "./engine/offscreenRenderClient";
export type {
  OffscreenRendererClient, RendererStatus, CreateOffscreenRendererOptions,
} from "./engine/offscreenRenderClient";
export { useOffscreenRenderer } from "./hooks/useOffscreenRenderer";
export type {
  UseOffscreenRendererOptions, UseOffscreenRendererApi,
} from "./hooks/useOffscreenRenderer";
export { RendererStatusBadge } from "./controls/RendererStatusBadge";

// On-canvas mesh-gradient editing (#22) — Phase 3
export {
  MESH_GRADIENT_PRESETS,
  getMeshIndex, getMeshGridCoord, isValidGridCoord,
  listMeshHandlePositions, hitTestMeshHandle,
  updateMeshPoint, resizeMeshGrid, applyMeshPreset, getMeshCornerColors,
} from "./engine/meshGradientEditor";
export type {
  MeshHandlePosition, MeshHandleHit, MeshGradientPreset,
} from "./engine/meshGradientEditor";
export { useMeshGradientEditor } from "./hooks/useMeshGradientEditor";
export type {
  UseMeshGradientEditorOptions, UseMeshGradientEditorApi,
} from "./hooks/useMeshGradientEditor";
export { MeshGradientPanel } from "./controls/MeshGradientPanel";

// Multi-page artboards (#19)
export {
  ARTBOARD_TEMPLATES,
  createArtboard, createArtboardFromTemplate,
  addArtboard, removeArtboard, renameArtboard, resizeArtboard,
  setArtboardThumbnail, moveArtboard, moveArtboardByIndex, duplicateArtboard,
  findArtboard, findArtboardIndex,
  exportArtboardsToPdf,
} from "./engine/artboards";
export type {
  Artboard, ArtboardTemplate, ExportArtboardsOptions,
  MoveDirection as ArtboardMoveDirection,
} from "./engine/artboards";
export { useArtboards } from "./hooks/useArtboards";
export type {
  UseArtboardsOptions, UseArtboardsApi,
} from "./hooks/useArtboards";
export { ArtboardsPanel } from "./controls/ArtboardsPanel";

// Texture atlas + LOD upload manager (#3) — Phase 3
export {
  TextureManager, recommendedBudgetForPressure,
} from "./engine/textureManager";
export type {
  TextureKind, TextureCacheEntry, TextureManagerOptions, TextureManagerStats,
} from "./engine/textureManager";
export { useTextureManager } from "./hooks/useTextureManager";
export type {
  UseTextureManagerOptions, UseTextureManagerApi,
} from "./hooks/useTextureManager";
export { TextureManagerPanel } from "./controls/TextureManagerPanel";

// WebGPU default render path (#2) — Phase 3 final
export {
  selectRendererBackend, compareBackends, formatRendererLabel,
  describeBackend, highestSupportedBackend, backendAtLeast,
  BACKEND_PRIORITY,
} from "./engine/rendererBackendSelector";
export type {
  RendererPreference, SelectionResult,
} from "./engine/rendererBackendSelector";
export {
  Canvas2dBackendRenderer, WebGpuBackendRenderer,
  createBackendRenderer, isWebGpuRealmAvailable,
} from "./engine/backendRenderer";
export type {
  BackendRenderer, CreateBackendRendererOptions,
} from "./engine/backendRenderer";
export { useRendererBackend } from "./hooks/useRendererBackend";
export type {
  UseRendererBackendOptions, UseRendererBackendApi,
} from "./hooks/useRendererBackend";
export { RendererBackendPicker } from "./controls/RendererBackendPicker";

// Drag-and-drop reorder hook (polish — used by AppearanceStackPanel + ArtboardsPanel)
export { useDragReorder } from "./hooks/useDragReorder";
export type {
  UseDragReorderOptions, DragReorderApi,
} from "./hooks/useDragReorder";

// Live per-image DPI badges (#11)
export { effectiveDpi, dpiSeverity, summarizeDpi } from "./engine/imageDpi";
export type {
  DpiSeverity, DpiSeverityThresholds, DpiBadgeInfo,
} from "./engine/imageDpi";
export { DpiBadgeOverlay } from "./controls/DpiBadgeOverlay";
export type { DpiBadge } from "./controls/DpiBadgeOverlay";

// Color-blind proof modes (#7)
export {
  cvdSvgMatrix, cvdFilterId, CVD_LABELS, CVD_TYPES,
} from "./engine/colorBlindFilter";
export type { CVDType as ColorBlindType } from "./engine/colorBlindFilter";
export {
  ColorBlindProofShield, ColorBlindProofPicker,
} from "./controls/ColorBlindProof";

// Ink-limit / TAC overlay (#8)
export {
  tacFromRgb, buildInkHeatmap, summarizeInkUsage,
} from "./engine/inkLimitOverlay";
export type {
  InkLimitThresholds, InkUsageSummary,
} from "./engine/inkLimitOverlay";
export {
  InkLimitOverlay, InkLimitPicker, useInkUsageSummary,
} from "./controls/InkLimitOverlay";

// CMYK soft-proof (#6) — pure CSS shield + optional engine-flag hook
export {
  CMYK_SOFT_PROOF_MATRIX,
  cmykSoftProofSvgMatrix,
  cmykSoftProofFilterId,
} from "./engine/cmykSoftProof";
export {
  CmykSoftProofShield, CmykSoftProofToggle,
} from "./controls/CmykSoftProof";
export { useCmykSoftProofToggle } from "./hooks/useCmykSoftProofToggle";
export type {
  CmykSoftProofEngine, CmykSoftProofState,
} from "./hooks/useCmykSoftProofToggle";
export type {
  GraphicStyle, AppearanceLayer, GlobalColor, CornerRadii,
  LiveEffect, LiveEffectsChain, SmartGuide,
  RulerOrigin, WorkerPool, VirtualScrollState,
} from "./engine/proGrade";

// Specialty print techniques (items 21-23, 25)
export {
  convertToAopSafezone, tileAopPattern,
  applyEmbroideryPreview,
  generateRhinestonePattern, renderRhinestonePreview, exportRhinestoneSvg,
  loadDesignForks, saveDesignForks, createFork, buildForkTree,
  diffDesignForks, deleteFork,
} from "./engine/specialtyPrint";
export type {
  AopSafezone, RhinestoneDot, DesignFork, ForkTreeNode,
} from "./engine/specialtyPrint";

// Performance tools (items 1-10)
export {
  createOffscreenRenderWorker,
  imageDataToFloat32, float32ToImageData, chainFloat32Filters,
  float32Brightness, float32Contrast,
  AdaptiveQualityController, SizeClassCanvasPool, IdleCacheScheduler,
  extractUsedGlyphs, generateUnicodeRange, loadFontSubset,
  PredictiveImagePrefetcher, buildClipartAtlas, drawFromAtlas,
  PathDependencyTracker, getMemoryState, MemoryPressureMonitor,
} from "./engine/performanceTools";
export type {
  OffscreenRenderRequest, OffscreenRenderResponse,
  AtlasEntry, TextureAtlas, MemoryPressureLevel, MemoryState,
} from "./engine/performanceTools";

// Fine detail (items 11-20)
export {
  renderGradientMesh, createDefaultGradientMesh,
  renderVariableWidthStroke, renderCalligraphicStroke,
  renderPressureStroke, pressureFromVelocity,
  smoothPathChaikin, preserveHairline, applyMiterLimit,
  generateSdfFromText, applyHalftone,
  generateStippleFromImage, renderStipple,
} from "./engine/fineDetail";
export type {
  GradientMeshPoint, GradientMesh, PressurePoint, Stipple,
} from "./engine/fineDetail";

// Professional export (items 21-26, 28)
export {
  srgbToAdobeRgb, adobeRgbToCmykPerceptual, chainSrgbToCmyk,
  imageDataToChainedCmyk,
  generateCmykPlates, generateSpotColorPlate,
  halftoneScreenPlate, CMYK_HALFTONE_ANGLES,
  autoBleed,
  renderIsoCropMarks, renderIso12647ColorBar,
} from "./engine/professionalExport";
export type {
  ColorPlate, IsoCropMarksOptions,
} from "./engine/professionalExport";

// Professional export part 2 (items 27, 29, 30)
export {
  lzwEncode, buildLayeredTiff, buildMultiPagePdf,
} from "./engine/professionalExport2";
export type {
  TiffLayer, PdfPage, EmbeddedFontInfo, SpotColorMetadata,
} from "./engine/professionalExport2";

// GPU rendering & LOD (Phase 1 items 1-5)
export {
  detectBestRenderer, createWebGpuDevice,
  WEBGPU_QUAD_VERTEX_SHADER, WEBGPU_QUAD_FRAGMENT_SHADER,
  RenderToTextureCache,
  buildCssFilterString, applyCssFilterToCanvas, supportsCssFilter,
  generateTextureLod, selectLodLevel, estimateLodSavings,
  buildImagePyramid, selectPyramidTier, estimatePyramidSize,
} from "./engine/gpuRenderer";
export type {
  RendererBackend, RendererCapabilities,
  EffectCacheEntry, CssFilterSpec,
  TextureLod, ImagePyramid,
} from "./engine/gpuRenderer";

// Color science (Phase 2 items 6-10)
export {
  srgbToXyz, xyzToSrgb, xyzToLab, labToXyz, hexToLab, labToHex,
  deltaE2000, deltaE2000Hex, findClosestColor,
  srgbToProPhoto, proPhotoToSrgb,
  adjustColorInLab, applyLabAdjustments, labToLch, lchToLab,
  bradfordD65ToD50, bradfordD50ToD65, chromaticAdaptation, ILLUMINANTS,
  supportsRec2020, supportsP3, srgbToRec2020,
  createWideGamutCanvas, toWideGamutCss,
} from "./engine/colorScience";
export type { LabAdjustments } from "./engine/colorScience";

// Advanced vector (Phase 3 items 11-15)
export {
  renderPathfinderPreview, drawPathfinderGhostPreview,
  fitBezierCurve,
  renderCompoundPath, createDonutPath,
  generateSvgFilterDef, convertEffectsToSvgFilter,
  sampleStrokeWidth, addWidthControlPoint, removeWidthControlPoint,
  renderWidthProfileHandles,
} from "./engine/advancedVector";
export type {
  PathfinderPreviewOp, PathfinderPreview,
  CompoundPath, SvgFilterChain, StrokeWidthProfile,
} from "./engine/advancedVector";

// Typography pro (Phase 4 items 16-20)
export {
  samplePath, renderTextOnPath,
  buildFontFeatureSettings, applyOpenTypeFeatures, OPENTYPE_FEATURE_CATALOG,
  buildFontVariantNumeric, buildNumericFeatures,
  sampleVariableFontAtTime, buildFontVariationSettings,
  renderVariableFontAnimationFrames,
  shouldRotateInVertical, renderVerticalText, measureVerticalText, isCjkText,
} from "./engine/typographyPro";
export type {
  TextOnPathOptions, OpenTypeFeatures, FigureStyle, NumericFigureOptions,
  FontAxisKeyframe, VariableFontAnimation, WritingMode, CjkTextOptions,
} from "./engine/typographyPro";

// Export & delivery polish (Phase 6 items 26-30)
export {
  buildApng,
  buildPdfOutlines, renderTocPage,
  buildStructTree, generateAltTextCandidate,
  supportsJpegXl, exportBestFormat, buildPictureElement,
  PRINTER_PROFILES, selectPrinterProfile, validateAgainstProfile, buildProfileFilename,
} from "./engine/exportDeliveryPolish";
export type {
  ApngFrame, PdfBookmark, PdfStructureElement,
  PrintTechnique, PrinterOutputProfile,
} from "./engine/exportDeliveryPolish";

// Image pro & 3D (Phase 5 items 21-25)
export {
  createSmartObject, renderSmartObject, updateSmartObjectTransform,
  imageDataTo16Bit, from16BitToImageData, apply16BitGain, chain16BitOps,
  premultiplyAlpha, unpremultiplyAlpha, scaleWithCorrectAlpha,
  buildUsdzPackage, generateTshirtMesh,
  buildGltfPackage, downloadGltfFile, generateModelViewerEmbed,
} from "./engine/imageProAnd3D";
export type {
  SmartObject, Pixel16, UsdzMeshData, GltfScene,
} from "./engine/imageProAnd3D";

// Pro tools utilities (Phases 3-4)
export {
  getBaselineShiftAt, splitTextByTabs,
  loadUserPalettes, saveUserPalette, deleteUserPalette,
  createPalette, exportPaletteJson, importPaletteJson,
  generateHarmony, getAlignReference, generateStepRepeat,
  snapToHalfPixel, checkCanvasBufferLimit, calculateFitZoom,
  renderGrid, snapToGridPoint, renderLockIndicator, applyPixelPerfect,
  DEFAULT_GRID,
} from "./engine/proTools";
export type {
  BaselineShift, TabStop, ColorPalette, HarmonyMode,
  AlignMode, StepRepeatOptions, GridConfig,
} from "./engine/proTools";
export { ColorPalettePanel } from "./controls/ColorPalettePanel";

export { StorefrontPreview } from "./preview/StorefrontPreview";
export { SplitViewPreview } from "./preview/SplitViewPreview";
export { PrintQueuePanel, printFileName } from "./controls/PrintQueuePanel";
export type { PrintJob } from "./controls/PrintQueuePanel";
export { ContextMenu } from "./controls/ContextMenu";
export type { ContextMenuAction } from "./controls/ContextMenu";
export { CommentsPanel, createComment } from "./controls/CommentsPanel";
export { AssetLibrary } from "./controls/AssetLibrary";
export { ProfitDisplay, computeProfitBreakdown } from "./components/ProfitDisplay";
export type { ProfitDisplayProps } from "./components/ProfitDisplay";
export type { DesignComment, RulerGuide } from "./engine/types";

export { EyedropperTool } from "./controls/EyedropperTool";
export { MeasureTool } from "./controls/MeasureTool";
export { HslColorPicker } from "./controls/HslColorPicker";
export { OnboardingTour, TourHelpButton } from "./controls/OnboardingTour";
export { useColorHistory } from "./hooks/useColorHistory";
export { recoverFromIDB } from "./hooks/useAutoSave";

// Website quality utilities
export {
  generateOgImage, preloadColorVariants, preloadCheckoutImages,
  createLazyLoadObserver, animateZoom, triggerSnapFeedback,
  preloadDesignFonts, isFontReady, isTextOverflowing,
  safeParseDesignJson, createShallowSnapshot,
  getPublishProgress, generateVersionThumbnail,
} from "./engine/websiteQuality";
export type { PublishStep, PublishProgress } from "./engine/websiteQuality";

// Preview preset generation (plan #3/#4/#29) — consumed by the seller save
// path to produce right-sized storefront-card + PDP-hero variants alongside
// the full mockup, so buyers don't download a 3000×3600 PNG for a 280px tile.
export { PREVIEW_PRESETS, renderPreset, renderAllPresets } from "./engine/previewPresets";
export type { PresetConfig } from "./engine/previewPresets";

