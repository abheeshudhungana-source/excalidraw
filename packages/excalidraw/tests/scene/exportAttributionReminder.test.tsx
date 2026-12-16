import React from "react";
import { vi } from "vitest";

import { Excalidraw } from "../../index";
import { API } from "../helpers/api";
import {
  act,
  fireEvent,
  render,
  unmountComponent,
  waitFor,
} from "../test-utils";

const { h } = window;

const REMINDER = ".ImageExportModal__settings__keepBadgeReminder";

// Turning the badge off shows a one-line nudge to keep it on. It never
// blocks the export: the client wants the badge on by default but removable.
describe("keep-the-badge reminder in the export dialog", () => {
  let saEvent: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    unmountComponent();
    vi.stubEnv("VITE_APP_ENABLE_TRACKING", "true");
    saEvent = vi.fn();
    window.sa_event = saEvent;
    await render(<Excalidraw />);
    API.setElements([API.createElement({ type: "rectangle" })]);
    API.setAppState({ exportWithAttribution: true });
    act(() => {
      h.app.setState({ openDialog: { name: "imageExport" } });
    });
    await waitFor(() =>
      expect(
        document.querySelector('input[name="exportAttributionSwitch"]'),
      ).not.toBeNull(),
    );
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    window.sa_event = undefined as unknown as Function;
  });

  const badgeSwitch = () =>
    document.querySelector(
      'input[name="exportAttributionSwitch"]',
    ) as HTMLInputElement;

  it("is hidden while the badge is on", () => {
    expect(badgeSwitch().checked).toBe(true);
    expect(document.querySelector(REMINDER)).toBeNull();
  });

  it("appears when the badge is turned off, without turning it back on", async () => {
    fireEvent.click(badgeSwitch());

    await waitFor(() =>
      expect(document.querySelector(REMINDER)).not.toBeNull(),
    );
    expect(document.querySelector(REMINDER)!.textContent).toContain(
      "Keep it on?",
    );
    expect(badgeSwitch().checked).toBe(false);
    expect(h.state.exportWithAttribution).toBe(false);
  });

  it("turns the badge back on and hides itself when 'Keep it on' is clicked", async () => {
    fireEvent.click(badgeSwitch());
    const button = await waitFor(() => {
      const el = document.querySelector(
        `${REMINDER}__button`,
      ) as HTMLButtonElement | null;
      expect(el).not.toBeNull();
      return el!;
    });
    saEvent.mockClear();

    fireEvent.click(button);

    await waitFor(() => expect(document.querySelector(REMINDER)).toBeNull());
    expect(badgeSwitch().checked).toBe(true);
    expect(h.state.exportWithAttribution).toBe(true);
    // the click is counted like any other switch-on, so it shows in the KPI data
    expect(saEvent).toHaveBeenCalledWith(
      expect.stringContaining("toggleAttribution"),
      expect.anything(),
    );
  });

  it("hides when the user turns the badge back on with the switch", async () => {
    fireEvent.click(badgeSwitch());
    await waitFor(() =>
      expect(document.querySelector(REMINDER)).not.toBeNull(),
    );

    fireEvent.click(badgeSwitch());

    await waitFor(() => expect(document.querySelector(REMINDER)).toBeNull());
    expect(h.state.exportWithAttribution).toBe(true);
  });
});
