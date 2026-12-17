import { Excalidraw } from "@excalidraw/excalidraw";
import { getSceneAttributionLayout } from "@excalidraw/excalidraw/scene/export";
import { EXPORT_ATTRIBUTION_TEXT } from "@excalidraw/excalidraw/scene/exportAttribution";
import { API } from "@excalidraw/excalidraw/tests/helpers/api";
import {
  act,
  render,
  unmountComponent,
  waitFor,
} from "@excalidraw/excalidraw/tests/test-utils";

import { BoardWatermark } from "../components/BoardWatermark";

const { h } = window;

const badge = () =>
  document.querySelector<SVGSVGElement>('[data-testid="board-watermark"]');

const addRectangle = () =>
  act(() => {
    API.updateScene({
      elements: [
        API.createElement({
          type: "rectangle",
          x: 0,
          y: 0,
          width: 200,
          height: 100,
        }),
      ],
    });
  });

describe("BoardWatermark (badge on the board)", () => {
  beforeEach(async () => {
    unmountComponent();
    await render(<Excalidraw renderTopRightUI={() => <BoardWatermark />} />);
  });

  it("shows nothing on an empty board", () => {
    act(() => h.setState({ exportWithAttribution: true }));
    expect(badge()).toBeNull();
  });

  it("shows the badge on the board while the watermark is on", async () => {
    act(() => h.setState({ exportWithAttribution: true }));
    addRectangle();
    await waitFor(() => expect(badge()).not.toBeNull());
    expect(badge()!.textContent).toBe(EXPORT_ATTRIBUTION_TEXT);
    expect(badge()!.getAttribute("aria-hidden")).toBe("true");
  });

  it("hides the badge when the watermark is turned off", async () => {
    act(() => h.setState({ exportWithAttribution: true }));
    addRectangle();
    await waitFor(() => expect(badge()).not.toBeNull());
    act(() => h.setState({ exportWithAttribution: false }));
    await waitFor(() => expect(badge()).toBeNull());
  });

  it("sits where the export puts it and follows zoom and scroll", async () => {
    act(() =>
      h.setState({
        exportWithAttribution: true,
        scrollX: 30,
        scrollY: 40,
        zoom: { value: 2 as any },
      }),
    );
    addRectangle();
    await waitFor(() => expect(badge()).not.toBeNull());

    const layout = getSceneAttributionLayout(h.elements)!;
    const style = badge()!.style;
    expect(parseFloat(style.left)).toBeCloseTo((layout.sceneX + 30) * 2);
    expect(parseFloat(style.top)).toBeCloseTo((layout.sceneY + 40) * 2);
    expect(parseFloat(style.width)).toBeCloseTo(layout.badgeWidth * 2);
  });
});

describe("getSceneAttributionLayout", () => {
  it("returns null with no elements", () => {
    expect(getSceneAttributionLayout([])).toBeNull();
  });

  it("uses the free bottom-right corner, like the export", () => {
    const top = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 400,
      height: 100,
    });
    const bottomLeft = API.createElement({
      type: "rectangle",
      x: 0,
      y: 200,
      width: 100,
      height: 100,
    });
    const layout = getSceneAttributionLayout([top, bottomLeft])!;
    expect(layout.placement).toBe("corner");
    expect(layout.sceneX).toBeGreaterThan(100);
    expect(layout.sceneY).toBeGreaterThan(100);
    expect(layout.sceneX + layout.badgeWidth).toBeLessThanOrEqual(410);
    expect(layout.sceneY + layout.badgeHeight).toBeLessThanOrEqual(310);
  });

  it("falls back to the strip below when one shape fills every corner", () => {
    const rect = API.createElement({
      type: "rectangle",
      x: 0,
      y: 0,
      width: 400,
      height: 300,
    });
    const layout = getSceneAttributionLayout([rect])!;
    expect(layout.placement).toBe("strip");
    expect(layout.sceneY).toBeGreaterThan(300);
  });
});
