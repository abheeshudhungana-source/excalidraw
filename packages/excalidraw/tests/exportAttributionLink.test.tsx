import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { act, fireEvent, render, waitFor } from "./test-utils";

const { h } = window;

const linkSwitch = () =>
  document.querySelector<HTMLButtonElement>(
    '.ImageExportModal [data-testid="exportAttributionLink-led"]',
  );
const isOn = () => linkSwitch()!.getAttribute("aria-checked") === "true";
const linkNote = () =>
  document.querySelector('[data-testid="export-attribution-link-note"]');

const openExportDialog = async () => {
  act(() => {
    API.updateScene({
      elements: [API.createElement({ type: "rectangle", width: 200 })],
    });
    API.setAppState({ openDialog: { name: "imageExport" } });
  });
  await waitFor(() =>
    expect(document.querySelector(".ImageExportModal")).not.toBeNull(),
  );
};

describe("export dialog: link to excalidraw.com", () => {
  beforeEach(async () => {
    await render(<Excalidraw />);
  });

  it("stays available while the watermark is off", async () => {
    act(() => API.setAppState({ exportWithAttribution: false }));
    await openExportDialog();
    expect(linkSwitch()).not.toBeNull();
    expect(isOn()).toBe(true);
    expect(linkNote()).not.toBeNull();
    fireEvent.click(linkSwitch()!);
    await waitFor(() => expect(h.state.exportAttributionLink).toBe(false));
    expect(linkNote()).toBeNull();
  });

  it("shows a LED link switch and note while the credit is on", async () => {
    act(() => API.setAppState({ exportWithAttribution: true }));
    await openExportDialog();

    // a retro LED switch labelled LINK, on by default
    expect(linkSwitch()).not.toBeNull();
    expect(linkSwitch()!.getAttribute("role")).toBe("switch");
    expect(isOn()).toBe(true);
    expect(linkSwitch()!.textContent).toBe("LINKON");
    expect(linkNote()!.textContent).toContain("Exports link to excalidraw.com");
    expect(h.state.exportAttributionLink).toBe(true);

    // turning it off updates the app state and hides the note
    fireEvent.click(linkSwitch()!);
    await waitFor(() => expect(h.state.exportAttributionLink).toBe(false));
    expect(isOn()).toBe(false);
    expect(linkSwitch()!.textContent).toBe("LINKOFF");
    expect(linkNote()).toBeNull();

    // and back on
    fireEvent.click(linkSwitch()!);
    await waitFor(() => expect(h.state.exportAttributionLink).toBe(true));
    expect(linkNote()).not.toBeNull();
  });
});
