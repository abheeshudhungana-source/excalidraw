import React from "react";
import { vi } from "vitest";

import { Excalidraw } from "../../index";
import { actionCopyAsPng, actionCopyAsSvg } from "../../actions";
import { actionChangeExportWithAttribution } from "../../actions/actionExport";
import { API } from "../helpers/api";
import { render, unmountComponent } from "../test-utils";

import type { ExportedElements } from "../../data";

const { h } = window;

// Avni's KPI: share of exports that carry the badge. These tests check
// that a real export sends one analytics event saying whether the badge
// was on, so the rate can be counted from the analytics dashboard.
describe("attribution KPI tracking", () => {
  let saEvent: ReturnType<typeof vi.fn>;
  let exported: ExportedElements;

  beforeEach(async () => {
    unmountComponent();
    vi.stubEnv("VITE_APP_ENABLE_TRACKING", "true");
    saEvent = vi.fn();
    window.sa_event = saEvent;
    await render(<Excalidraw />);
    const rectangle = API.createElement({ type: "rectangle" });
    API.setElements([rectangle]);
    API.setSelectedElements([rectangle]);
    exported = [rectangle] as unknown as ExportedElements;
    saEvent.mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    window.sa_event = undefined as unknown as Function;
  });

  const lastEvent = () => {
    const call = saEvent.mock.calls.at(-1);
    if (!call) {
      throw new Error("no analytics event was sent");
    }
    const [action, data] = call as [
      string,
      { category: string; label: string },
    ];
    return { action, ...data };
  };

  it("sends a badge-on export event for an image export", async () => {
    API.setAppState({ exportWithAttribution: true });
    await h.app
      .onExportImage("png", exported, { exportingFrame: null })
      .catch(() => {});
    expect(lastEvent()).toMatchObject({
      category: "export",
      action: "png",
      label: "ui | attribution:on",
    });
  });

  it("sends a badge-off export event when the user turned the badge off", async () => {
    API.setAppState({ exportWithAttribution: false });
    await h.app
      .onExportImage("svg", exported, { exportingFrame: null })
      .catch(() => {});
    expect(lastEvent()).toMatchObject({
      category: "export",
      action: "svg",
      label: "ui | attribution:off",
    });
  });

  it("counts copy as PNG and copy as SVG as exports, with the badge state", () => {
    API.setAppState({ exportWithAttribution: true });
    for (const action of [actionCopyAsPng, actionCopyAsSvg]) {
      h.app.actionManager.executeAction(action, "ui");
      expect(lastEvent()).toMatchObject({
        category: "export",
        action: action.name,
      });
      expect(lastEvent().label).toMatch(/\| attribution:on$/);
    }
  });

  it("records when a user turns the badge off", () => {
    h.app.actionManager.executeAction(
      actionChangeExportWithAttribution,
      "ui",
      false,
    );
    expect(lastEvent()).toMatchObject({
      category: "export",
      action: "toggleAttribution",
    });
    expect(lastEvent().label).toMatch(/\| attribution:off$/);
  });

  it("sends nothing when tracking is turned off for the build", async () => {
    vi.stubEnv("VITE_APP_ENABLE_TRACKING", "false");
    await h.app
      .onExportImage("png", exported, { exportingFrame: null })
      .catch(() => {});
    expect(saEvent).not.toHaveBeenCalled();
  });
});
