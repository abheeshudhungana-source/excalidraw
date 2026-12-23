import { Excalidraw } from "../index";
import { exportToSvg } from "../scene/export";
import {
  hasShapeWatermark,
  layoutShapeWatermark,
  layoutShapeWatermarks,
} from "../scene/exportAttribution";

import { API } from "./helpers/api";
import { act, render, waitFor } from "./test-utils";

const shapeLed = () =>
  document.querySelector<HTMLButtonElement>(
    '[data-testid="shapeWatermark-led"]',
  );

const SHAPES_ON = {
  exportWithAttribution: true,
  exportWatermarkStyle: "shapes" as const,
};

describe("per-shape watermark: layout", () => {
  it("is on by default for shapes with an inside, off for lines and text", () => {
    const rect = API.createElement({
      type: "rectangle",
      width: 200,
      height: 100,
    });
    const text = API.createElement({ type: "text" });
    const arrow = API.createElement({ type: "arrow" });
    expect(hasShapeWatermark(rect)).toBe(true);
    expect(hasShapeWatermark(text)).toBe(false);
    expect(hasShapeWatermark(arrow)).toBe(false);
    expect(
      hasShapeWatermark({ ...rect, customData: { watermark: false } }),
    ).toBe(false);
  });

  it("centres the mark in the shape and skips tiny shapes", () => {
    const rect = API.createElement({
      type: "rectangle",
      x: 10,
      y: 20,
      width: 200,
      height: 100,
    });
    const layout = layoutShapeWatermark(rect)!;
    expect(layout.cx).toBe(110);
    expect(layout.cy).toBe(70);
    expect(layout.fontSize).toBeGreaterThan(6);
    expect(
      layoutShapeWatermark(
        API.createElement({ type: "rectangle", width: 8, height: 8 }),
      ),
    ).toBeNull();
  });

  it("lays out one mark per shape that has it on", () => {
    const a = API.createElement({ type: "rectangle", width: 200, height: 100 });
    const b = API.createElement({ type: "ellipse", width: 200, height: 100 });
    const c = {
      ...API.createElement({ type: "diamond", width: 200, height: 100 }),
      customData: { watermark: false },
    };
    expect(layoutShapeWatermarks([a, b, c])).toHaveLength(2);
  });
});

describe("per-shape watermark: SVG export", () => {
  const shapes = () => [
    API.createElement({ type: "rectangle", width: 200, height: 100 }),
    API.createElement({ type: "ellipse", x: 300, width: 200, height: 100 }),
    {
      ...API.createElement({
        type: "rectangle",
        x: 600,
        width: 200,
        height: 100,
      }),
      customData: { watermark: false },
    },
  ];
  const appState = (extra = {}) => ({
    exportBackground: true,
    viewBackgroundColor: "#ffffff",
    exportWatermarkStyle: "shapes" as const,
    ...extra,
  });

  it("is no longer offered: a saved per-shape style gets the bottom-right mark instead", async () => {
    const svg = await exportToSvg(
      shapes(),
      appState() as any,
      {},
      { exportWithAttribution: true, skipInliningFonts: true },
    );
    expect(svg.querySelectorAll(".excalidraw-attribution--shape")).toHaveLength(
      0,
    );
    expect(svg.querySelectorAll("a.excalidraw-attribution")).toHaveLength(1);
  });

  it("adds no marks while the credit is off", async () => {
    const svg = await exportToSvg(
      shapes(),
      appState() as any,
      {},
      { exportWithAttribution: false, skipInliningFonts: true },
    );
    expect(svg.querySelectorAll(".excalidraw-attribution")).toHaveLength(0);
  });
});

describe("per-shape watermark: style panel", () => {
  beforeEach(async () => {
    await render(<Excalidraw />);
  });

  it("shows no WATERMARK LED even when a per-shape style was saved", async () => {
    const rect = API.createElement({
      type: "rectangle",
      width: 200,
      height: 100,
    });
    act(() => {
      API.updateScene({ elements: [rect] });
      API.setAppState(SHAPES_ON);
      API.setSelectedElements([rect]);
    });
    // give the panel a moment to render before checking
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(shapeLed()).toBeNull();
  });

  it("is hidden unless the per-shape style is on", async () => {
    const rect = API.createElement({
      type: "rectangle",
      width: 200,
      height: 100,
    });
    act(() => {
      API.updateScene({ elements: [rect] });
      API.setAppState({
        exportWithAttribution: true,
        exportWatermarkStyle: "center",
      });
      API.setSelectedElements([rect]);
    });
    await waitFor(() =>
      expect(document.querySelector(".selected-shape-actions")).not.toBeNull(),
    );
    expect(shapeLed()).toBeNull();
  });

  it("is hidden for text", async () => {
    const text = API.createElement({ type: "text" });
    act(() => {
      API.updateScene({ elements: [text] });
      API.setAppState(SHAPES_ON);
      API.setSelectedElements([text]);
    });
    await waitFor(() =>
      expect(document.querySelector(".selected-shape-actions")).not.toBeNull(),
    );
    expect(shapeLed()).toBeNull();
  });
});
