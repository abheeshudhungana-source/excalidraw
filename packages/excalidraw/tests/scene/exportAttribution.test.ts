import { exportToCanvas, exportToSvg } from "@excalidraw/utils";

import { applyDarkModeFilter } from "@excalidraw/common";

import { actionCopyAsPng, actionCopyAsSvg } from "../../actions";
import { copyBlobToClipboardAsPng } from "../../clipboard";
import {
  actionChangeExportWithAttribution,
  getExportAttributionLabel,
} from "../../actions/actionExport";
import { getDefaultAppState } from "../../appState";
import {
  defaultLang,
  getLanguage,
  hasOwnTranslation,
  languages,
  setLanguage,
} from "../../i18n";
import {
  EXPORT_ATTRIBUTION_TEXT,
  getExportAttributionFontSize,
  getExportAttributionUrl,
  layoutExportAttribution,
} from "../../scene/exportAttribution";
import { API } from "../helpers/api";

import type { AppState } from "../../types";

const createRectangle = (width = 200, height = 100) =>
  API.createElement({ type: "rectangle", x: 0, y: 0, width, height });

const getBadge = (svg: SVGSVGElement) =>
  svg.querySelector<SVGAElement>("a.excalidraw-attribution");

const getBadgeText = (svg: SVGSVGElement) =>
  getBadge(svg)?.querySelector("text") ?? null;

const getFillTextCalls = (canvas: HTMLCanvasElement) =>
  (canvas.getContext("2d") as any)
    .__getEvents()
    .filter((event: any) => event.type === "fillText")
    .map((event: any) => event.props.text);

describe("export attribution badge", () => {
  it("is off by default in the npm package", () => {
    expect(getDefaultAppState().exportWithAttribution).toBe(false);
  });

  it('reads "Generated in Excalidraw"', () => {
    expect(EXPORT_ATTRIBUTION_TEXT).toBe("Generated in Excalidraw");
  });

  it("grows with large diagrams and stays within limits", () => {
    expect(getExportAttributionFontSize(200, 100)).toBe(12);
    expect(getExportAttributionFontSize(1000, 200)).toBe(15);
    expect(getExportAttributionFontSize(5000, 3000)).toBe(32);
  });

  describe("exportToSvg", () => {
    it("is not added unless explicitly requested", async () => {
      // app state alone must not turn it on, so thumbnails and previews that
      // spread the editor's app state never get a badge
      const svg = await exportToSvg({
        elements: [createRectangle()],
        files: null,
        appState: { exportWithAttribution: true },
      });

      expect(getBadge(svg)).toBeNull();
    });

    it("adds a clickable badge below the drawing", async () => {
      const elements = [createRectangle()];
      const withoutBadge = await exportToSvg({ elements, files: null });
      const svg = await exportToSvg({
        elements,
        files: null,
        exportWithAttribution: true,
      });

      const badge = getBadge(svg);
      expect(badge).not.toBeNull();
      expect(badge!.getAttribute("href")).toBe(getExportAttributionUrl("svg"));
      expect(badge!.getAttribute("href")).toBe("https://excalidraw.com/");
      expect(badge!.querySelector("title")?.textContent).toBe(
        "Open in Excalidraw",
      );
      expect(badge!.getAttribute("target")).toBe("_blank");
      expect(badge!.getAttribute("rel")).toContain("noopener");
      expect(getBadgeText(svg)!.textContent).toBe(EXPORT_ATTRIBUTION_TEXT);
      expect(badge!.querySelector("path")).not.toBeNull();

      // the export grows so the badge never covers the drawing
      const drawingBottom = Number(withoutBadge.getAttribute("height"));
      expect(Number(svg.getAttribute("height"))).toBeGreaterThan(drawingBottom);
      expect(Number(getBadgeText(svg)!.getAttribute("y"))).toBeGreaterThan(
        drawingBottom,
      );
    });

    it("widens tiny exports so the badge fits", async () => {
      const svg = await exportToSvg({
        elements: [createRectangle(10, 10)],
        files: null,
        exportWithAttribution: true,
      });

      const width = Number(svg.getAttribute("width"));
      const textRight = Number(getBadgeText(svg)!.getAttribute("x"));
      expect(textRight).toBeLessThanOrEqual(width);
      expect(width).toBeGreaterThan(30);
    });

    it("follows dark mode", async () => {
      const elements = [createRectangle()];
      const light = await exportToSvg({
        elements,
        files: null,
        exportWithAttribution: true,
      });
      const dark = await exportToSvg({
        elements,
        files: null,
        appState: { exportWithDarkMode: true },
        exportWithAttribution: true,
      });

      expect(getBadgeText(light)!.getAttribute("fill")).toBe("#46464f");
      expect(getBadgeText(dark)!.getAttribute("fill")).toBe(
        applyDarkModeFilter("#46464f"),
      );
    });

    it("stays readable on custom background colours", async () => {
      const elements = [createRectangle()];
      const darkBackground = await exportToSvg({
        elements,
        files: null,
        appState: { exportBackground: true, viewBackgroundColor: "#1e1e1e" },
        exportWithAttribution: true,
      });
      // in dark mode a dark background is painted light, so the text is dark
      const darkBackgroundInDarkMode = await exportToSvg({
        elements,
        files: null,
        appState: {
          exportBackground: true,
          exportWithDarkMode: true,
          viewBackgroundColor: "#1e1e1e",
        },
        exportWithAttribution: true,
      });

      expect(getBadgeText(darkBackground)!.getAttribute("fill")).toBe(
        applyDarkModeFilter("#46464f"),
      );
      expect(getBadgeText(darkBackgroundInDarkMode)!.getAttribute("fill")).toBe(
        "#46464f",
      );
    });

    it("adds an outline only on transparent exports", async () => {
      const elements = [createRectangle()];
      const transparent = await exportToSvg({
        elements,
        files: null,
        appState: { exportBackground: false },
        exportWithAttribution: true,
      });
      const withBackground = await exportToSvg({
        elements,
        files: null,
        appState: { exportBackground: true, viewBackgroundColor: "#ffffff" },
        exportWithAttribution: true,
      });

      expect(getBadgeText(transparent)!.getAttribute("stroke")).toBeTruthy();
      expect(getBadgeText(withBackground)!.getAttribute("stroke")).toBeNull();
    });
  });

  describe("exportToCanvas", () => {
    it("draws the badge only when requested", async () => {
      const elements = [createRectangle()];
      const withoutBadge = await exportToCanvas({ elements, files: null });
      const canvas = await exportToCanvas({
        elements,
        files: null,
        exportWithAttribution: true,
      });

      expect(getFillTextCalls(withoutBadge)).not.toContain(
        EXPORT_ATTRIBUTION_TEXT,
      );
      expect(getFillTextCalls(canvas)).toContain(EXPORT_ATTRIBUTION_TEXT);
      expect(canvas.height).toBeGreaterThan(withoutBadge.height);
    });
  });

  describe("switch label", () => {
    const initialLanguage = getLanguage();
    afterEach(async () => {
      await setLanguage(initialLanguage);
    });

    it("invites people to keep the badge on", async () => {
      await setLanguage(defaultLang);
      const { label, tooltip } = getExportAttributionLabel();
      expect(label).toBe("Give Excalidraw a nod");
      expect(tooltip).toContain("free and open source");
    });

    it("treats empty (untranslated) text as missing", async () => {
      // Crowdin writes untranslated keys as "", e.g. addWatermark in kk-KZ
      await setLanguage({ code: "kk-KZ", label: "Қазақ тілі" });
      expect(hasOwnTranslation("labels.addWatermark")).toBe(false);
      expect(hasOwnTranslation("labels.language")).toBe(true);
    });

    it("keeps the translated label in languages without the new text", async () => {
      await setLanguage(languages.find((lang) => lang.code === "es-ES")!);
      expect(getExportAttributionLabel()).toEqual({
        label: 'Agregar "Hecho con Excalidraw"',
        tooltip: undefined,
      });
    });
  });

  describe("tracking", () => {
    const appState = (exportWithAttribution: boolean) =>
      ({ ...getDefaultAppState(), exportWithAttribution } as AppState);

    it("counts copies to the clipboard as exports", () => {
      for (const action of [actionCopyAsPng, actionCopyAsSvg]) {
        expect(action.trackEvent && action.trackEvent.category).toBe("export");
      }
    });

    it("records whether the badge was on", () => {
      const trackEvent = actionCopyAsPng.trackEvent;
      if (!trackEvent) {
        throw new Error("copyAsPng should be tracked");
      }
      expect(trackEvent.getLabelSuffix?.(appState(true))).toBe(
        "attribution:on",
      );
      expect(trackEvent.getLabelSuffix?.(appState(false))).toBe(
        "attribution:off",
      );

      const toggle = actionChangeExportWithAttribution.trackEvent;
      if (!toggle) {
        throw new Error("the badge toggle should be tracked");
      }
      expect(toggle.getLabelSuffix?.(appState(true), false)).toBe(
        "attribution:off",
      );
    });
  });

  describe("copy to clipboard", () => {
    const readBlob = (blob: Blob) =>
      new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.readAsText(blob);
      });

    let written: Record<string, Blob | Promise<Blob>>[] = [];
    let write: ReturnType<typeof vi.fn>;
    const originalClipboard = Object.getOwnPropertyDescriptor(
      navigator,
      "clipboard",
    );

    beforeEach(() => {
      written = [];
      write = vi.fn(async (items: { data: Record<string, any> }[]) => {
        written.push(items[0].data);
      });
      vi.stubGlobal(
        "ClipboardItem",
        class {
          constructor(public data: Record<string, any>) {}
        },
      );
      Object.defineProperty(navigator, "clipboard", {
        value: { write },
        configurable: true,
      });
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      if (originalClipboard) {
        Object.defineProperty(navigator, "clipboard", originalClipboard);
      } else {
        delete (navigator as any).clipboard;
      }
    });

    const png = () =>
      new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" });
    const createLink = async () => {
      const canvas = await exportToCanvas({
        elements: [createRectangle()],
        files: null,
      });
      canvas.width = 1640;
      canvas.height = 274;
      return {
        href: getExportAttributionUrl("clipboard"),
        alt: "Diagram made with excalidraw.com",
        canvas,
        scale: 2,
      };
    };

    it("copies a linked version of the image when the badge is on", async () => {
      await copyBlobToClipboardAsPng(png(), await createLink());

      expect(write).toHaveBeenCalledTimes(1);
      expect(Object.keys(written[0])).toEqual(["image/png", "text/html"]);
      const html = await readBlob(await written[0]["text/html"]);
      expect(html).toContain('href="https://excalidraw.com/"');
      expect(html).toContain('src="data:image/png;base64,');
      // sized at 1x even when exported at 2x
      expect(html).toContain('width="820" height="137"');
    });

    it("copies the image alone without a link", async () => {
      await copyBlobToClipboardAsPng(png());

      expect(write).toHaveBeenCalledTimes(1);
      expect(Object.keys(written[0])).toEqual(["image/png"]);
    });

    it("falls back to the image alone if the linked version is rejected", async () => {
      write.mockRejectedValueOnce(new Error("text/html not supported"));
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

      await copyBlobToClipboardAsPng(png(), await createLink());

      expect(write).toHaveBeenCalledTimes(2);
      expect(Object.keys(written[0])).toEqual(["image/png"]);
      warn.mockRestore();
    });
  });
});

describe("badge placement (free corner inside the drawing)", () => {
  // these use the layout directly, so no font loading is involved
  const layout = (obstacles: [number, number, number, number][]) =>
    layoutExportAttribution({
      width: 600,
      height: 400,
      exportPadding: 10,
      obstacles,
    });

  it("goes in the bottom-right corner when it is free, without growing the export", () => {
    const result = layout([[10, 10, 200, 150]]);
    expect(result.placement).toBe("corner");
    expect(result.width).toBe(600);
    expect(result.height).toBe(400);
    expect(result.x + result.badgeWidth).toBeCloseTo(590);
    expect(result.y + result.badgeHeight).toBeCloseTo(390);
  });

  it("moves to the bottom-left corner when bottom-right is taken", () => {
    const result = layout([[300, 250, 590, 390]]);
    expect(result.placement).toBe("corner");
    expect(result.x).toBeCloseTo(10);
    expect(result.y + result.badgeHeight).toBeCloseTo(390);
  });

  it("falls back to a strip below the drawing when every corner is taken", () => {
    const result = layout([[10, 10, 590, 390]]);
    expect(result.placement).toBe("strip");
    expect(result.height).toBeGreaterThan(400);
  });

  it("moves to the top-right corner when both bottom corners are taken", () => {
    const result = layout([[10, 200, 590, 390]]);
    expect(result.placement).toBe("corner");
    expect(result.x + result.badgeWidth).toBeCloseTo(590);
    expect(result.y).toBeCloseTo(10);
    expect(result.height).toBe(400);
  });

  it("moves to the top-left corner when only that corner is free", () => {
    const result = layout([
      [10, 200, 590, 390],
      [300, 10, 590, 200],
    ]);
    expect(result.placement).toBe("corner");
    expect(result.x).toBeCloseTo(10);
    expect(result.y).toBeCloseTo(10);
    expect(result.height).toBe(400);
  });

  it("uses the strip when no shapes are passed (previous behaviour)", () => {
    expect(layout([]).placement).toBe("strip");
  });

  it("links to the plain excalidraw.com address with no tracking", () => {
    expect(getExportAttributionUrl("svg")).toBe("https://excalidraw.com/");
  });

  // a shape in the top-left and one in the bottom-right, leaving the
  // bottom-left corner free
  const createCornerScene = () => [
    API.createElement({ type: "rectangle", x: 0, y: 0, width: 80, height: 80 }),
    API.createElement({
      type: "rectangle",
      x: 520,
      y: 320,
      width: 80,
      height: 80,
    }),
  ];

  it("keeps the SVG badge a working link when it moves into a corner", async () => {
    const elements = createCornerScene();
    const withoutBadge = await exportToSvg({ elements, files: null });
    const svg = await exportToSvg({
      elements,
      files: null,
      exportWithAttribution: true,
    });

    const badge = getBadge(svg);
    expect(badge).not.toBeNull();
    expect(badge!.getAttribute("href")).toBe("https://excalidraw.com/");
    expect(badge!.getAttribute("target")).toBe("_blank");
    expect(badge!.querySelector("title")?.textContent).toBe(
      "Open in Excalidraw",
    );
    expect(getBadgeText(svg)!.textContent).toBe(EXPORT_ATTRIBUTION_TEXT);

    // inside the drawing: the export does not grow and the badge sits within it,
    // on the left (bottom-right is taken)
    const width = Number(withoutBadge.getAttribute("width"));
    const height = Number(withoutBadge.getAttribute("height"));
    expect(Number(svg.getAttribute("width"))).toBe(width);
    expect(Number(svg.getAttribute("height"))).toBe(height);
    const textY = Number(getBadgeText(svg)!.getAttribute("y"));
    const textX = Number(getBadgeText(svg)!.getAttribute("x"));
    expect(textY).toBeLessThanOrEqual(height);
    expect(textY).toBeGreaterThan(height / 2);
    expect(textX).toBeLessThan(width / 2);
  });

  it("draws the PNG badge in the corner without growing the image", async () => {
    const elements = createCornerScene();
    const withoutBadge = await exportToCanvas({ elements, files: null });
    const canvas = await exportToCanvas({
      elements,
      files: null,
      exportWithAttribution: true,
    });

    expect(getFillTextCalls(canvas)).toContain(EXPORT_ATTRIBUTION_TEXT);
    expect(canvas.width).toBe(withoutBadge.width);
    expect(canvas.height).toBe(withoutBadge.height);
  });
});
