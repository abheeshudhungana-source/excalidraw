import { Excalidraw } from "@excalidraw/excalidraw";
import { API } from "@excalidraw/excalidraw/tests/helpers/api";
import {
  fireEvent,
  render,
  unmountComponent,
  waitFor,
} from "@excalidraw/excalidraw/tests/test-utils";
import { vi } from "vitest";

import {
  WATERMARK_TOGGLE_HOVER_TEXT,
  WATERMARK_TOGGLE_LINK_URL,
  WatermarkLedToggle,
} from "../components/WatermarkLedToggle";

const { h } = window;

const toggle = () =>
  document.querySelector<HTMLButtonElement>(
    '[data-testid="watermark-led-toggle"]',
  )!;

describe("WatermarkLedToggle (top-right of the board)", () => {
  let saEvent: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    unmountComponent();
    vi.stubEnv("VITE_APP_ENABLE_TRACKING", "true");
    saEvent = vi.fn();
    window.sa_event = saEvent;
    await render(
      <Excalidraw renderTopRightUI={() => <WatermarkLedToggle />} />,
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    window.sa_event = undefined as unknown as Function;
  });

  it("is a switch with the 'Help us stay free' hover text", () => {
    expect(WATERMARK_TOGGLE_HOVER_TEXT).toBe("Help us stay free");
    expect(toggle()).not.toBeNull();
    expect(toggle().getAttribute("role")).toBe("switch");
    expect(toggle().getAttribute("aria-label")).toContain("Help us stay free");
  });

  it("shows the current watermark setting", async () => {
    API.setAppState({ exportWithAttribution: true });
    await waitFor(() =>
      expect(toggle().getAttribute("aria-checked")).toBe("true"),
    );
    expect(toggle().textContent).toContain("ON");

    API.setAppState({ exportWithAttribution: false });
    await waitFor(() =>
      expect(toggle().getAttribute("aria-checked")).toBe("false"),
    );
    expect(toggle().textContent).toContain("OFF");
  });

  it("turns the watermark off and on, and counts each change", async () => {
    API.setAppState({ exportWithAttribution: true });
    await waitFor(() =>
      expect(toggle().getAttribute("aria-checked")).toBe("true"),
    );
    saEvent.mockClear();

    fireEvent.click(toggle());
    await waitFor(() => expect(h.state.exportWithAttribution).toBe(false));
    expect(saEvent).toHaveBeenLastCalledWith(
      "toggleAttribution",
      expect.objectContaining({
        label: expect.stringContaining("attribution:off"),
      }),
    );

    fireEvent.click(toggle());
    await waitFor(() => expect(h.state.exportWithAttribution).toBe(true));
    expect(saEvent).toHaveBeenLastCalledWith(
      "toggleAttribution",
      expect.objectContaining({
        label: expect.stringContaining("attribution:on"),
      }),
    );
  });
});

describe("WatermarkLedToggle link to excalidraw.com", () => {
  const link = () =>
    document.querySelector<HTMLAnchorElement>(
      '[data-testid="watermark-led-link"]',
    );

  beforeEach(async () => {
    unmountComponent();
    await render(
      <Excalidraw renderTopRightUI={() => <WatermarkLedToggle />} />,
    );
  });

  it("shows the link only while the watermark is on", async () => {
    API.setAppState({ exportWithAttribution: true });
    await waitFor(() => expect(link()).not.toBeNull());
    expect(link()!.getAttribute("href")).toBe(WATERMARK_TOGGLE_LINK_URL);
    expect(link()!.getAttribute("target")).toBe("_blank");
    expect(link()!.getAttribute("rel")).toContain("noopener");

    fireEvent.click(toggle());
    await waitFor(() => expect(link()).toBeNull());

    fireEvent.click(toggle());
    await waitFor(() => expect(link()).not.toBeNull());
  });
});
