// @vitest-environment jsdom

import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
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

describe("DesignTool viewport controls", () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it("renders the safe-zone zoom control in the sidebar and toggles back to full mockup", () => {
    render(React.createElement(DesignTool, { basePrice: 180 }));

    const viewportRegion = screen.getByRole("region", { name: /viewport controls/i });
    const focusButton = within(viewportRegion).getByRole("button", { name: /focus safe zone/i });

    expect(focusButton).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /focus safe zone/i })).toHaveLength(1);
    expect(within(viewportRegion).getByText(/front/i)).toBeTruthy();
    expect(screen.getByTestId("design-canvas").textContent).toContain("Canvas mockup");

    fireEvent.click(focusButton);

    expect(within(viewportRegion).getByRole("button", { name: /show full mockup/i })).toBeTruthy();
    expect(screen.getByTestId("design-canvas").textContent).toContain("Canvas focus");
  });
});
