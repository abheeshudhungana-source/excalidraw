import { exportToCanvas, exportToSvg } from "@excalidraw/utils";

import { applyDarkModeFilter } from "@excalidraw/common";

import { actionCopy, actionCopyAsPng, actionCopyAsSvg } from "../../actions";
import { copyBlobToClipboardAsPng, parseClipboard } from "../../clipboard";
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
  EXPORT_ATTRIBUTION_LINK_TITLE,
  EXPORT_ATTRIBUTION_TEXT,
  EXPORT_WATERMARK_TEXT,
  CENTER_WATERMARK_TEXT,
  getExportAttributionFontSize,
  getExportAttributionUrl,
  layoutExportAttribution,
} from "../../scene/exportAttribution";
import { exportCanvas } from "../../data";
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

  it("reads MADE WITH EXCALIDRAW on exports", () => {
    expect(EXPORT_WATERMARK_TEXT).toBe("MADE WITH EXCALIDRAW");
    expect(CENTER_WATERMARK_TEXT).toBe("MADE WITH EXCALIDRAW");
    // the always-visible badge in the app still shows the address
    expect(EXPORT_ATTRIBUTION_TEXT).toBe("excalidraw.com");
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
      expect(badge!.getAttribute("href")).toContain("utm_medium=export");
      expect(badge!.getAttribute("target")).toBe("_blank");
      expect(badge!.getAttribute("rel")).toContain("noopener");
      expect(getBadgeText(svg)!.textContent).toBe(EXPORT_WATERMARK_TEXT);
      expect(badge!.querySelector("path")).not.toBeNull();

      // the export grows so the badge never covers the drawing
      const drawingBottom = Number(withoutBadge.getAttribute("height"));
      expect(Number(svg.getAttribute("height"))).toBeGreaterThan(drawingBottom);
      expect(Number(getBadgeText(svg)!.getAttribute("y"))).toBeGreaterThan(
        drawingBottom,
      );
    });

    it("goes in an empty corner of the drawing, without growing the export", async () => {
      // shapes top-left and bottom-right leave the other two corners empty
      const elements = [
        API.createElement({
          type: "rectangle",
          x: 0,
          y: 0,
          width: 100,
          height: 100,
        }),
        API.createElement({
          type: "rectangle",
          x: 400,
          y: 200,
          width: 100,
          height: 100,
        }),
      ];
      const withoutBadge = await exportToSvg({ elements, files: null });
      const svg = await exportToSvg({
        elements,
        files: null,
        exportWithAttribution: true,
      });

      // same size: the badge is inside the drawing area, not in a strip
      expect(svg.getAttribute("width")).toBe(
        withoutBadge.getAttribute("width"),
      );
      expect(svg.getAttribute("height")).toBe(
        withoutBadge.getAttribute("height"),
      );
      // bottom-right is taken, so it uses the bottom-left corner
      // (the logo starts at the left padding, not on the right)
      const logo = getBadge(svg)!.querySelector("path")!;
      expect(logo.getAttribute("transform")).toMatch(/^translate\(10 /);
      expect(Number(getBadgeText(svg)!.getAttribute("y"))).toBeGreaterThan(200);

      // still a working link to excalidraw.com, wrapping the logo and text
      const badge = getBadge(svg)!;
      expect(badge.getAttribute("href")).toBe(getExportAttributionUrl("svg"));
      expect(badge.getAttribute("target")).toBe("_blank");
      expect(badge.contains(logo)).toBe(true);
      expect(badge.contains(getBadgeText(svg))).toBe(true);
      // hovering it shows a tooltip
      expect(badge.querySelector("title")!.textContent).toBe(
        EXPORT_ATTRIBUTION_LINK_TITLE,
      );
      expect(EXPORT_ATTRIBUTION_LINK_TITLE).toBe("Open in Excalidraw");
    });

    it("never covers an element", () => {
      // a shape in each corner: no corner is free, so it goes below
      const layout = layoutExportAttribution({
        width: 520,
        height: 320,
        exportPadding: 10,
        obstacles: [
          [10, 10, 110, 110],
          [410, 10, 510, 110],
          [10, 210, 110, 310],
          [410, 210, 510, 310],
        ],
      });
      expect(layout.placement).toBe("below");
      expect(layout.y).toBeGreaterThan(310);

      // an empty top-right corner is used before falling back
      const withFreeCorner = layoutExportAttribution({
        width: 520,
        height: 320,
        exportPadding: 10,
        obstacles: [
          [10, 10, 110, 110],
          [10, 210, 110, 310],
          [410, 210, 510, 310],
        ],
      });
      expect(withFreeCorner.placement).toBe("top-right");
      expect(withFreeCorner.height).toBe(320);
      const badge = [
        withFreeCorner.x,
        withFreeCorner.y,
        withFreeCorner.x + withFreeCorner.badgeWidth,
        withFreeCorner.y + withFreeCorner.badgeHeight,
      ];
      // flush with the drawing's top-right edge
      expect(badge[2]).toBe(510);
      expect(badge[1]).toBe(10);
    });

    it("is faint by default, with medium and strong levels", async () => {
      expect(getDefaultAppState().exportWatermarkIntensity).toBe("faint");

      const elements = [createRectangle()];
      const opacityFor = async (
        exportWatermarkIntensity?: "faint" | "medium" | "strong",
      ) => {
        const svg = await exportToSvg({
          elements,
          files: null,
          appState: exportWatermarkIntensity
            ? { exportWatermarkIntensity }
            : {},
          exportWithAttribution: true,
        });
        return getBadge(svg)!.getAttribute("opacity");
      };

      expect(await opacityFor()).toBe("0.35");
      expect(await opacityFor("faint")).toBe("0.35");
      expect(await opacityFor("medium")).toBe("0.6");
      // strong is drawn at full strength, so no opacity is set
      expect(await opacityFor("strong")).toBeNull();
    });

    it("center style: a large faint watermark behind the drawing", async () => {
      expect(getDefaultAppState().exportWatermarkStyle).toBe("corner");

      const elements = [createRectangle(400, 200)];
      const withoutWatermark = await exportToSvg({ elements, files: null });
      const svg = await exportToSvg({
        elements,
        files: null,
        appState: { exportWatermarkStyle: "center" },
        exportWithAttribution: true,
      });

      // no corner badge (only the center mark); the export keeps its size
      expect(
        svg.querySelectorAll(
          ".excalidraw-attribution:not(.excalidraw-attribution--center)",
        ),
      ).toHaveLength(0);
      expect(svg.getAttribute("width")).toBe(
        withoutWatermark.getAttribute("width"),
      );
      expect(svg.getAttribute("height")).toBe(
        withoutWatermark.getAttribute("height"),
      );

      const link = svg.querySelector<SVGAElement>(
        "a.excalidraw-attribution--center",
      )!;
      expect(link).not.toBeNull();
      expect(link.getAttribute("href")).toBe(getExportAttributionUrl("svg"));
      expect(link.getAttribute("opacity")).toBe("0.06");
      expect(link.querySelector("title")!.textContent).toBe(
        "Open in Excalidraw",
      );

      const text = link.querySelector("text")!;
      expect(text.textContent).toBe(CENTER_WATERMARK_TEXT);
      expect(text.getAttribute("text-anchor")).toBe("middle");
      // centred horizontally
      expect(Number(text.getAttribute("x"))).toBe(
        Number(svg.getAttribute("width")) / 2,
      );

      // drawn after the background and before the elements, so it's behind
      const children = Array.from(svg.children);
      const background = children.find(
        (child) => child.tagName === "rect" && child.getAttribute("x") === "0",
      )!;
      expect(children.indexOf(link)).toBeGreaterThan(
        children.indexOf(background),
      );
      expect(children.indexOf(link)).toBeLessThan(children.length - 1);
    });

    it("keeps the mark but drops the link when the link switch is off", async () => {
      expect(getDefaultAppState().exportAttributionLink).toBe(true);
      const elements = [createRectangle(400, 200)];

      for (const style of ["corner", "center"] as const) {
        const svg = await exportToSvg({
          elements,
          files: null,
          appState: {
            exportWatermarkStyle: style,
            exportAttributionLink: false,
          },
          exportWithAttribution: true,
        });
        const mark = svg.querySelector(".excalidraw-attribution")!;
        expect(mark).not.toBeNull();
        expect(mark.tagName).toBe("g");
        expect(mark.getAttribute("href")).toBeNull();
        expect(mark.querySelector("title")).toBeNull();
        expect(svg.querySelector("a")).toBeNull();
        expect(svg.innerHTML).not.toContain("utm_source");
      }
    });

    it("Copy as SVG follows the link switch", async () => {
      // jsdom has no clipboard, so the copy falls back to execCommand with a
      // textarea holding the SVG text
      const copied: string[] = [];
      (document as any).execCommand = () => {
        const area = document.querySelector("textarea");
        copied.push(area?.value ?? "");
        return true;
      };
      try {
        for (const exportAttributionLink of [true, false]) {
          await exportCanvas(
            "clipboard-svg",
            [createRectangle(400, 200)] as any,
            {
              ...getDefaultAppState(),
              exportWithAttribution: true,
              exportWatermarkStyle: "center",
              exportAttributionLink,
            } as AppState,
            {},
            {
              exportBackground: true,
              viewBackgroundColor: "#ffffff",
              exportingFrame: null,
            },
          );
        }
      } finally {
        delete (document as any).execCommand;
      }
      expect(copied).toHaveLength(2);
      expect(copied[0]).toContain(
        getExportAttributionUrl("svg").replace(/&/g, "&amp;"),
      );
      expect(copied[1]).toContain("excalidraw-attribution--center");
      expect(copied[1]).not.toContain("utm_source");
    });

    it("plain copies carry the link while the link is on, with or without the watermark", async () => {
      const copied: string[] = [];
      (document as any).execCommand = () => {
        copied.push(document.querySelector("textarea")?.value ?? "");
        return true;
      };
      const rect = createRectangle();
      const app = {
        scene: { getSelectedElements: () => [rect] },
        files: {},
      } as any;
      try {
        for (const [exportWithAttribution, exportAttributionLink] of [
          [true, true],
          [true, false],
          [false, true],
        ]) {
          await actionCopy.perform(
            [rect] as any,
            {
              ...getDefaultAppState(),
              exportWithAttribution,
              exportAttributionLink,
            } as AppState,
            null,
            app,
          );
        }
      } finally {
        delete (document as any).execCommand;
      }

      expect(copied).toHaveLength(3);
      const [on, linkOff, watermarkOff] = copied.map((text) =>
        JSON.parse(text),
      );
      expect(on.source).toBe(getExportAttributionUrl("clipboard"));
      expect(linkOff.source).toBeUndefined();
      expect(watermarkOff.source).toBe(getExportAttributionUrl("clipboard"));

      // pasting the copy back still gives the shapes
      const pasted = await parseClipboard({
        getData: (type: string) => (type === "text/plain" ? copied[0] : null),
        findByType: () => null,
      } as any);
      expect(pasted.elements).toHaveLength(1);
      expect(pasted.elements![0].id).toBe(rect.id);
    });

    it("center style follows the watermark level", async () => {
      const opacityFor = async (
        exportWatermarkIntensity: "faint" | "medium" | "strong",
      ) => {
        const svg = await exportToSvg({
          elements: [createRectangle()],
          files: null,
          appState: {
            exportWatermarkStyle: "center",
            exportWatermarkIntensity,
          },
          exportWithAttribution: true,
        });
        return svg
          .querySelector("a.excalidraw-attribution--center")!
          .getAttribute("opacity");
      };

      expect(await opacityFor("faint")).toBe("0.06");
      expect(await opacityFor("medium")).toBe("0.11");
      expect(await opacityFor("strong")).toBe("0.16");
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
        EXPORT_WATERMARK_TEXT,
      );
      expect(getFillTextCalls(canvas)).toContain(EXPORT_WATERMARK_TEXT);
      expect(canvas.height).toBeGreaterThan(withoutBadge.height);
    });

    it("draws the center watermark without the corner badge", async () => {
      const elements = [createRectangle()];
      const canvas = await exportToCanvas({
        elements,
        files: null,
        appState: { exportWatermarkStyle: "center" },
        exportWithAttribution: true,
      });
      const withoutWatermark = await exportToCanvas({ elements, files: null });

      // the center mark is drawn once, and no corner badge
      expect(getFillTextCalls(canvas)).toEqual([CENTER_WATERMARK_TEXT]);
      expect(canvas.height).toBe(withoutWatermark.height);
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
        alt: "Diagram generated in Excalidraw",
        title: "Open in Excalidraw",
        canvas,
        scale: 2,
      };
    };

    it("copies a linked version of the image when the badge is on", async () => {
      await copyBlobToClipboardAsPng(png(), await createLink());

      expect(write).toHaveBeenCalledTimes(1);
      expect(Object.keys(written[0])).toEqual(["image/png", "text/html"]);
      const html = await readBlob(await written[0]["text/html"]);
      expect(html).toContain(
        'href="https://excalidraw.com/?utm_source=excalidraw&amp;utm_medium=export&amp;utm_content=clipboard"',
      );
      expect(html).toContain('src="data:image/png;base64,');
      expect(html).toContain('alt="Diagram generated in Excalidraw"');
      expect(html).toContain('title="Open in Excalidraw"');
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
