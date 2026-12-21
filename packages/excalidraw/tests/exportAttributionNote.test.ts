import { exportToSvg } from "../scene/export";
import {
  EXPORT_ATTRIBUTION_NOTE_KEYWORD,
  getExportAttributionNote,
} from "../scene/exportAttribution";
import {
  encodePngMetadata,
  encodePngTextNote,
  getTEXtChunk,
} from "../data/image";

import { API } from "./helpers/api";

// smallest valid PNG (1×1, transparent)
const tinyPng = () =>
  new Blob(
    [
      Uint8Array.from(
        atob(
          "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
        ),
        (c) => c.charCodeAt(0),
      ),
    ],
    { type: "image/png" },
  );

describe("hidden link note (link on, watermark optional)", () => {
  const appState = {
    exportBackground: true,
    viewBackgroundColor: "#ffffff",
  } as any;

  it("SVG carries a hidden note with the link while no watermark is drawn", async () => {
    const svg = await exportToSvg(
      [API.createElement({ type: "rectangle", width: 100, height: 50 })],
      appState,
      {},
      {
        exportWithAttribution: false,
        attributionNote: true,
        skipInliningFonts: true,
      },
    );
    const desc = svg.querySelector("desc.excalidraw-attribution-note");
    expect(desc?.textContent).toBe(getExportAttributionNote("svg"));
    expect(desc?.textContent).toContain("https://excalidraw.com/");
    // nothing visible is added
    expect(svg.querySelectorAll(".excalidraw-attribution")).toHaveLength(0);
  });

  it("SVG has no note when the link is off", async () => {
    const svg = await exportToSvg(
      [API.createElement({ type: "rectangle", width: 100, height: 50 })],
      appState,
      {},
      {
        exportWithAttribution: false,
        attributionNote: false,
        skipInliningFonts: true,
      },
    );
    expect(svg.querySelector("desc.excalidraw-attribution-note")).toBeNull();
  });

  it("PNG carries the note as a text chunk", async () => {
    const blob = await encodePngTextNote({
      blob: tinyPng(),
      keyword: EXPORT_ATTRIBUTION_NOTE_KEYWORD,
      text: getExportAttributionNote("png"),
    });
    const chunk = await getTEXtChunk(blob);
    expect(chunk?.keyword).toBe("Source");
    expect(chunk?.text).toBe(getExportAttributionNote("png"));
  });

  it("PNG with embedded scene data still reads the scene first", async () => {
    const withScene = await encodePngMetadata({
      blob: tinyPng(),
      metadata: '{"type":"excalidraw"}',
    });
    const withNote = await encodePngTextNote({
      blob: withScene,
      keyword: EXPORT_ATTRIBUTION_NOTE_KEYWORD,
      text: getExportAttributionNote("png"),
    });
    const chunk = await getTEXtChunk(withNote);
    expect(chunk?.keyword).toBe("application/vnd.excalidraw+json");
  });
});
