import { Excalidraw } from "../index";

import { API } from "./helpers/api";
import { act, fireEvent, render, waitFor } from "./test-utils";

const { h } = window;

const linkSwitch = () =>
  document.querySelector<HTMLInputElement>(
    '.ImageExportModal input[name="exportAttributionLink"]',
  );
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

  it("is hidden while the credit is off", async () => {
    act(() => API.setAppState({ exportWithAttribution: false }));
    await openExportDialog();
    expect(linkSwitch()).toBeNull();
    expect(linkNote()).toBeNull();
  });

  it("shows a link switch and note while the credit is on", async () => {
    act(() => API.setAppState({ exportWithAttribution: true }));
    await openExportDialog();

    expect(linkSwitch()).not.toBeNull();
    expect(linkSwitch()!.checked).toBe(true);
    expect(linkNote()!.textContent).toContain("Exports link to excalidraw.com");
    expect(h.state.exportAttributionLink).toBe(true);

    // turning it off updates the app state and hides the note
    fireEvent.click(linkSwitch()!);
    await waitFor(() => expect(h.state.exportAttributionLink).toBe(false));
    expect(linkSwitch()!.checked).toBe(false);
    expect(linkNote()).toBeNull();

    // and back on
    fireEvent.click(linkSwitch()!);
    await waitFor(() => expect(h.state.exportAttributionLink).toBe(true));
    expect(linkNote()).not.toBeNull();
  });
});
