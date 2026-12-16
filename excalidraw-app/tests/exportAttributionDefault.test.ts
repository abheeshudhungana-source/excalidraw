import { STORAGE_KEYS } from "../app_constants";
import {
  APP_DEFAULT_APP_STATE,
  importFromLocalStorage,
} from "../data/localStorage";

describe("excalidraw.com attribution badge default", () => {
  afterEach(() => {
    localStorage.clear();
  });

  it("is on by default on excalidraw.com", () => {
    expect(APP_DEFAULT_APP_STATE.exportWithAttribution).toBe(true);
  });

  it("is on for returning users who never chose", () => {
    localStorage.setItem(
      STORAGE_KEYS.LOCAL_STORAGE_APP_STATE,
      JSON.stringify({ viewBackgroundColor: "#ffffff" }),
    );
    expect(importFromLocalStorage().appState?.exportWithAttribution).toBe(true);
  });

  it("keeps the user's choice to turn it off", () => {
    localStorage.setItem(
      STORAGE_KEYS.LOCAL_STORAGE_APP_STATE,
      JSON.stringify({ exportWithAttribution: false }),
    );
    expect(importFromLocalStorage().appState?.exportWithAttribution).toBe(
      false,
    );
  });
});
