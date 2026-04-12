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

  it("opens settings panel and toggles focus mode", () => {
    render(React.createElement(DesignTool, { basePrice: 180 }));

    // Click settings icon in sidebar to open settings panel
    const settingsBtn = screen.getByTitle("Settings");
    fireEvent.click(settingsBtn);

    // Settings panel shows focus zone button
    const focusButton = screen.getByRole("button", { name: /focus safe zone/i });
    expect(focusButton).toBeTruthy();

    // Click to enter focus mode
    fireEvent.click(focusButton);
    expect(screen.getByTestId("design-canvas").textContent).toContain("Canvas focus");

    // Button now shows "Show Full Mockup"
    expect(screen.getByRole("button", { name: /show full mockup/i })).toBeTruthy();
  });

  it("opens color panel when color icon is clicked", () => {
    render(React.createElement(DesignTool, { basePrice: 180 }));

    const colorsBtn = screen.getByTitle("Colors");
    fireEvent.click(colorsBtn);

    // Color picker renders inside the floating panel
    expect(screen.getByText("Color picker")).toBeTruthy();
  });

  it("shows pricing in bottom bar", () => {
    render(React.createElement(DesignTool, { basePrice: 180 }));

    // Bottom bar shows pricing
    expect(screen.getByText(/Sale:/)).toBeTruthy();
    expect(screen.getByText(/Profit:/)).toBeTruthy();
  });
});
