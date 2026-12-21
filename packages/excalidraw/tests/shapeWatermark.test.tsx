import { Excalidraw } from "../index";
import { exportToSvg } from "../scene/export";
import {
  hasShapeWatermark,
  layoutShapeWatermark,
  layoutShapeWatermarks,
} from "../scene/exportAttribution";

import { API } from "./helpers/api";
import { act, fireEvent, render, waitFor } from "./test-utils";

const { h } = window;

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

  it("adds a linked mark to each shape that has it on, and no badge", async () => {
    const svg = await exportToSvg(
      shapes(),
      appState() as any,
      {},
      { exportWithAttribution: true, skipInliningFonts: true },
    );
    const marks = svg.querySelectorAll(".excalidraw-attribution--shape");
    expect(marks).toHaveLength(2);
    marks.forEach((m) => {
      expect(m.tagName.toLowerCase()).toBe("a");
      expect(m.getAttribute("href")).toContain("https://excalidraw.com/");
      expect(m.textContent).toContain("Excalidraw");
    });
    expect(svg.querySelector(".excalidraw-attribution--center")).toBeNull();
    expect(
      svg.querySelectorAll(
        ".excalidraw-attribution:not(.excalidraw-attribution--shape)",
      ),
    ).toHaveLength(0);
  });

  it("drops the link when the link switch is off", async () => {
    const svg = await exportToSvg(
      shapes(),
      appState({ exportAttributionLink: false }) as any,
      {},
      { exportWithAttribution: true, skipInliningFonts: true },
    );
    const marks = svg.querySelectorAll(".excalidraw-attribution--shape");
    expect(marks).toHaveLength(2);
    expect(svg.innerHTML).not.toContain("utm_source");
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

  it("shows a WATERMARK LED for a selected shape and turns its mark off and on", async () => {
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
    await waitFor(() => expect(shapeLed()).not.toBeNull());
    expect(shapeLed()!.getAttribute("aria-checked")).toBe("true");

    fireEvent.click(shapeLed()!);
    await waitFor(() =>
      expect(h.elements[0].customData?.watermark).toBe(false),
    );
    expect(shapeLed()!.getAttribute("aria-checked")).toBe("false");

    fireEvent.click(shapeLed()!);
    await waitFor(() => expect(h.elements[0].customData?.watermark).toBe(true));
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
