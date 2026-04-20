// @vitest-environment jsdom

import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DesignTool } from "../DesignToolV2";

vi.mock("../canvas/DesignCanvasV2", async () => {
  const ReactModule = await import("react");

  return {
    DesignCanvas: ReactModule.forwardRef(function MockDesignCanvas(props: any, ref) {
      ReactModule.useImperativeHandle(ref, () => ({
        toJSON: () => '{"objects":[]}',
        loadFromJSON: async () => {},
        addText: () => {},
        addImage: async () => {},
        deleteSelected: () => {},
        bringForward: () => {},
        sendBackward: () => {},
        alignObject: () => {},
        duplicateSelected: () => {},
        exportPrintArea: async () => new Blob(),
        exportRealisticMockup: async () => new Blob(),
        exportSVG: () => "<svg />",
        getEngine: () => ({
          getObjects: () => [],
          updateTextProps: () => {},
          getObject: () => null,
          selectObject: () => {},
          toggleVisibility: () => {},
          deleteById: () => {},
          bringForward: () => {},
          sendBackward: () => {},
          bringToFront: () => {},
          sendToBack: () => {},
          updateObject: () => {},
          clearSelection: () => {},
          isMultiSelected: () => false,
          getSelectedIds: () => new Set(),
          getSelectedObjects: () => [],
          selectAll: () => {},
          groupSelected: () => {},
          ungroupSelected: () => {},
          selectGroup: () => {},
          moveSelectedObjects: () => {},
          distributeObjects: () => {},
          setZoom: () => {},
          getZoom: () => 1,
          getPan: () => ({ x: 0, y: 0 }),
          setSideView: () => {},
          getSafezone: () => ({ x: 50, y: 50, width: 400, height: 500 }),
          setRulerGuides: () => {},
          setComments: () => {},
          addObjectDirect: () => {},
          getMultiSelectionBounds: () => null,
          setToolMode: () => {},
          canvasCoord: () => [0, 0],
          getAvailableClipShapes: () => [],
        }),
        setShowGrid: () => {},
        resetView: () => {},
      }));

      return ReactModule.createElement(
        "div",
        { "data-testid": "design-canvas" },
        `Canvas ${props.presentationMode}`,
      );
    }),
  };
});

vi.mock("../controls/ColorPicker", () => ({
  ColorPicker: () => React.createElement("div", null, "Color picker"),
}));

vi.mock("../controls/TextControlsV2", () => ({
  TextControls: () => React.createElement("div", null, "Text controls"),
}));

vi.mock("../controls/ImageUpload", () => ({
  ImageUpload: () => React.createElement("div", null, "Image upload"),
}));

vi.mock("../controls/ToolBar", () => ({
  ToolBar: () => React.createElement("div", null, "Toolbar"),
}));

vi.mock("../controls/LayersPanel", () => ({
  LayersPanel: () => React.createElement("div", null, "Layers"),
}));

describe("DesignTool new layout", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders the icon sidebar, canvas, and front/back toggle in top toolbar", () => {
    render(React.createElement(DesignTool, { basePrice: 180 }));

    // Canvas renders in mockup mode by default
    expect(screen.getByTestId("design-canvas").textContent).toContain("Canvas mockup");

    // Front/Back toggle buttons exist in top toolbar
    expect(screen.getByText("front")).toBeTruthy();
    expect(screen.getByText("back")).toBeTruthy();

    // Toolbar renders
    expect(screen.getByText("Toolbar")).toBeTruthy();
  });

  it("defaults to the Templates tab on first mount", () => {
    render(React.createElement(DesignTool, { basePrice: 180 }));

    // The Templates icon is now the primary entry point and should be the
    // active tab on first mount (replaces the old behaviour where the
    // sidebar opened with no tab selected).
    expect(screen.getByTitle("Templates")).toBeTruthy();

    // The templates panel subhead is rendered, proving the tab is open.
    // (The literal "Templates" string appears in BOTH the icon-strip label
    // and the panel header — assert the unique subhead instead.)
    expect(screen.getByText(/start with a design that already sells/i)).toBeTruthy();
  });

  it("renders a Publish button in the icon strip instead of a checkmark-only export", () => {
    render(React.createElement(DesignTool, { basePrice: 180 }));

    // The Publish CTA replaces the old single-glyph export button so the
    // outcome of the tool is named in the UI itself.
    expect(screen.getByText("Publish")).toBeTruthy();
  });

  it("shows the inline pricing readout in the bottom bar", () => {
    render(React.createElement(DesignTool, { basePrice: 180 }));

    /* Bottom-bar pricing evolved: flat pipe row → 4-row ProfitDisplay
       card → compact single-row inline readout (2026-04-20). Labels
       shortened to "Base / Sell / Fee / Your profit" to fit the row.
       Pin the new labels so a future regression that drops a field
       or reverts to the stacked card fails loudly. */
    expect(screen.getByText(/^Base$/)).toBeTruthy();
    expect(screen.getByText(/^Sell$/)).toBeTruthy();
    expect(screen.getByText(/^Your profit$/)).toBeTruthy();
    // "Fee 15%" is one span — match the fee-percent pattern generically.
    expect(screen.getByText(/Fee\s+\d+%/)).toBeTruthy();
  });

  it("renders 'Publish product' as the primary CTA", () => {
    render(React.createElement(DesignTool, { basePrice: 180 }));

    /* The green CTA's label changed from "Finish Design" → "Publish
       product" to name the outcome. Non-editMode should show the
       new label. */
    expect(screen.getByText(/publish product/i)).toBeTruthy();
  });
});
