import { Excalidraw } from "@excalidraw/excalidraw";
import { getSceneWatermarkLayout } from "@excalidraw/excalidraw/scene/export";
import { EXPORT_WATERMARK_TEXT } from "@excalidraw/excalidraw/scene/exportAttribution";
import { API } from "@excalidraw/excalidraw/tests/helpers/api";
import {
  act,
  render,
  unmountComponent,
  waitFor,
} from "@excalidraw/excalidraw/tests/test-utils";

import { BoardWatermark } from "../components/BoardWatermark";

const { h } = window;

const watermark = () =>
  document.querySelector<HTMLElement>('[data-testid="board-watermark"]');

const addRectangle = () =>
  act(() => {
    API.updateScene({
      elements: [
        API.createElement({
          type: "rectangle",
          x: 0,
          y: 0,
          width: 400,
          height: 100,
        }),
        API.createElement({
          type: "rectangle",
          x: 0,
          y: 200,
          width: 100,
          height: 100,
        }),
      ],
    });
  });

describe("BoardWatermark (watermark on the board)", () => {
  beforeEach(async () => {
    unmountComponent();
    await render(<Excalidraw renderTopRightUI={() => <BoardWatermark />} />);
  });

  it("shows nothing on an empty board", () => {
    act(() => h.setState({ exportWithAttribution: true }));
    expect(watermark()).toBeNull();
  });

  it("shows a saved Center style as the bottom-right mark", async () => {
    act(() =>
      h.setState({
        exportWithAttribution: true,
        exportWatermarkStyle: "center",
        exportWatermarkIntensity: "strong",
      }),
    );
    addRectangle();
    await waitFor(() => expect(watermark()).not.toBeNull());
    expect(watermark()!.dataset.style).toBe("corner");
    expect(watermark()!.textContent).toBe(EXPORT_WATERMARK_TEXT);
    expect(watermark()!.getAttribute("aria-hidden")).toBe("true");
    // text only, no logo
    expect(watermark()!.querySelector("path")).toBeNull();
  });

  it("shows the corner badge when the Corner style is picked", async () => {
    act(() =>
      h.setState({
        exportWithAttribution: true,
        exportWatermarkStyle: "corner",
      }),
    );
    addRectangle();
    await waitFor(() => expect(watermark()).not.toBeNull());
    expect(watermark()!.dataset.style).toBe("corner");
    expect(watermark()!.textContent).toBe(EXPORT_WATERMARK_TEXT);
  });

  it("hides the watermark when the toggle is turned off", async () => {
    act(() =>
      h.setState({
        exportWithAttribution: true,
        exportWatermarkStyle: "center",
      }),
    );
    addRectangle();
    await waitFor(() => expect(watermark()).not.toBeNull());
    act(() => h.setState({ exportWithAttribution: false }));
    await waitFor(() => expect(watermark()).toBeNull());
  });

  it("follows zoom and scroll", async () => {
    act(() =>
      h.setState({
        exportWithAttribution: true,
        exportWatermarkStyle: "corner",
        scrollX: 30,
        scrollY: 40,
        zoom: { value: 2 as any },
      }),
    );
    addRectangle();
    await waitFor(() => expect(watermark()).not.toBeNull());
    const layout = getSceneWatermarkLayout(
      h.app.scene.getNonDeletedElements(),
      "corner",
    )!;
    expect(parseFloat(watermark()!.style.left)).toBeCloseTo(
      (layout.sceneX + 30) * 2,
    );
    expect(parseFloat(watermark()!.style.top)).toBeCloseTo(
      (layout.sceneY + 40) * 2,
    );
  });
});

describe("getSceneWatermarkLayout", () => {
  it("returns null with no elements", () => {
    expect(getSceneWatermarkLayout([], "center")).toBeNull();
  });

  it("puts the mark in the bottom-right corner of the drawing", () => {
    const rects = [
      API.createElement({
        type: "rectangle",
        x: 0,
        y: 0,
        width: 400,
        height: 100,
      }),
      API.createElement({
        type: "rectangle",
        x: 0,
        y: 200,
        width: 100,
        height: 100,
      }),
    ];
    const result = getSceneWatermarkLayout(rects, "corner")!;
    if (result.style !== "corner") {
      throw new Error("expected the corner mark");
    }
    expect(result.layout.placement).toBe("bottom-right");
    // right edge on the drawing's right edge, bottom edge on its bottom
    expect(result.sceneX + result.layout.badgeWidth).toBeCloseTo(400);
    expect(result.sceneY + result.layout.badgeHeight).toBeCloseTo(300);
  });
});
