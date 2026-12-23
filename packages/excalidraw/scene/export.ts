import rough from "roughjs/bin/rough";

import {
  DEFAULT_EXPORT_PADDING,
  FRAME_STYLE,
  FONT_FAMILY,
  SVG_NS,
  THEME,
  MIME_TYPES,
  EXPORT_DATA_TYPES,
  arrayToMap,
  distance,
  getFontString,
  toBrandedType,
  applyDarkModeFilter,
} from "@excalidraw/common";

import { getCommonBounds, getElementAbsoluteCoords } from "@excalidraw/element";

import {
  getInitializedImageElements,
  updateImageCache,
} from "@excalidraw/element";

import { newElementWith } from "@excalidraw/element";

import { isFrameLikeElement } from "@excalidraw/element";

import {
  getElementsOverlappingFrame,
  getFrameLikeElements,
  getFrameLikeTitle,
  getRootElements,
} from "@excalidraw/element";

import { syncInvalidIndices } from "@excalidraw/element";

import { type Mutable } from "@excalidraw/common/utility-types";

import { newTextElement } from "@excalidraw/element";

import type { Bounds } from "@excalidraw/common";

import type {
  ExcalidrawFrameLikeElement,
  ExcalidrawTextElement,
  NonDeleted,
  NonDeletedExcalidrawElement,
  NonDeletedSceneElementsMap,
} from "@excalidraw/element/types";

import { getDefaultAppState } from "../appState";
import { base64ToString, decode, encode, stringToBase64 } from "../data/encode";
import { serializeAsJSON } from "../data/json";

import { Fonts } from "../fonts";

import { renderStaticScene } from "../renderer/staticScene";
import { renderSceneToSvg } from "../renderer/staticSvgScene";

import {
  getCenterWatermarkFontElement,
  getExportAttributionFontElement,
  layoutCenterWatermark,
  layoutExportAttribution,
  renderCenterWatermarkToCanvas,
  renderCenterWatermarkToSvg,
  layoutShapeWatermarks,
  renderShapeWatermarksToSvg,
  getExportAttributionNote,
  renderExportAttributionToCanvas,
  renderExportAttributionToSvg,
  resolveExportWatermarkStyle,
} from "./exportAttribution";

import type { RenderableElementsMap } from "./types";

import type { AppState, BinaryFiles } from "../types";

const truncateText = (
  element: NonDeleted<ExcalidrawTextElement>,
  maxWidth: number,
) => {
  if (element.width <= maxWidth) {
    return element;
  }
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  ctx.font = getFontString({
    fontFamily: element.fontFamily,
    fontSize: element.fontSize,
  });

  let text = element.text;

  const metrics = ctx.measureText(text);

  if (metrics.width > maxWidth) {
    // we iterate from the right, removing characters one by one instead
    // of bulding the string up. This assumes that it's more likely
    // your frame names will overflow by not that many characters
    // (if ever), so it sohuld be faster this way.
    for (let i = text.length; i > 0; i--) {
      const newText = `${text.slice(0, i)}...`;
      if (ctx.measureText(newText).width <= maxWidth) {
        text = newText;
        break;
      }
    }
  }
  return newElementWith(element, { text, width: maxWidth });
};

/**
 * When exporting frames, we need to render frame labels which are currently
 * being rendered in DOM when editing. Adding the labels as regular text
 * elements seems like a simple hack. In the future we'll want to move to
 * proper canvas rendering, even within editor (instead of DOM).
 */
const addFrameLabelsAsTextElements = (
  elements: readonly NonDeletedExcalidrawElement[],
  opts: Pick<AppState, "exportWithDarkMode">,
) => {
  const nextElements: NonDeletedExcalidrawElement[] = [];
  for (const element of elements) {
    if (isFrameLikeElement(element)) {
      let textElement: Mutable<NonDeleted<ExcalidrawTextElement>> =
        newTextElement({
          x: element.x,
          y: element.y - FRAME_STYLE.nameOffsetY,
          fontFamily: FONT_FAMILY.Helvetica,
          fontSize: FRAME_STYLE.nameFontSize,
          lineHeight:
            FRAME_STYLE.nameLineHeight as ExcalidrawTextElement["lineHeight"],
          strokeColor: opts.exportWithDarkMode
            ? FRAME_STYLE.nameColorDarkTheme
            : FRAME_STYLE.nameColorLightTheme,
          text: getFrameLikeTitle(element),
        });
      textElement.y -= textElement.height;

      textElement = truncateText(textElement, element.width);

      nextElements.push(textElement);
    }
    nextElements.push(element);
  }

  return nextElements;
};

const getFrameRenderingConfig = (
  exportingFrame: ExcalidrawFrameLikeElement | null,
  frameRendering: AppState["frameRendering"] | null,
): AppState["frameRendering"] => {
  frameRendering = frameRendering || getDefaultAppState().frameRendering;
  return {
    enabled: exportingFrame ? true : frameRendering.enabled,
    outline: exportingFrame ? false : frameRendering.outline,
    name: exportingFrame ? false : frameRendering.name,
    clip: exportingFrame ? true : frameRendering.clip,
  };
};

const prepareElementsForRender = ({
  elements,
  exportingFrame,
  frameRendering,
  exportWithDarkMode,
}: {
  elements: readonly NonDeletedExcalidrawElement[];
  exportingFrame: ExcalidrawFrameLikeElement | null | undefined;
  frameRendering: AppState["frameRendering"];
  exportWithDarkMode: AppState["exportWithDarkMode"];
}) => {
  let nextElements: readonly NonDeletedExcalidrawElement[];

  if (exportingFrame) {
    nextElements = getElementsOverlappingFrame(
      elements,
      exportingFrame,
      arrayToMap(elements),
    );
  } else if (frameRendering.enabled && frameRendering.name) {
    nextElements = addFrameLabelsAsTextElements(elements, {
      exportWithDarkMode,
    });
  } else {
    nextElements = elements;
  }

  return nextElements;
};

/**
 * where each exported element sits in the exported image, so the badge can
 * find an empty corner. Frame names are drawn above the frame, so that strip
 * counts too. The frame being exported is the image border, not an obstacle.
 */
const getAttributionObstacles = (
  elements: readonly NonDeletedExcalidrawElement[],
  minX: number,
  minY: number,
  exportPadding: number,
  exportingFrame?: NonDeleted<ExcalidrawFrameLikeElement> | null,
): Bounds[] =>
  elements
    .filter((element) => element.id !== exportingFrame?.id)
    .map((element) => {
      const [x1, y1, x2, y2] = getCommonBounds([element]);
      const nameStrip = isFrameLikeElement(element)
        ? FRAME_STYLE.nameFontSize * 1.5 + FRAME_STYLE.nameOffsetY
        : 0;
      return [
        x1 - minX + exportPadding,
        y1 - nameStrip - minY + exportPadding,
        x2 - minX + exportPadding,
        y2 - minY + exportPadding,
      ] as const;
    });

/** the badge is drawn outside the scene, so its font is loaded separately */
const loadExportAttributionFont = async () => {
  try {
    await Fonts.loadElementsFonts([getExportAttributionFontElement(14)]);
  } catch (error: any) {
    console.error(error);
  }
};

export const exportToCanvas = async (
  elements: readonly NonDeletedExcalidrawElement[],
  appState: AppState,
  files: BinaryFiles,
  {
    exportBackground,
    exportPadding = DEFAULT_EXPORT_PADDING,
    viewBackgroundColor,
    exportingFrame,
    exportWithAttribution = false,
  }: {
    exportBackground: boolean;
    exportPadding?: number;
    viewBackgroundColor: string;
    exportingFrame?: NonDeleted<ExcalidrawFrameLikeElement> | null;
    /** adds the "excalidraw.com" badge below the content */
    exportWithAttribution?: boolean;
  },
  createCanvas: (
    width: number,
    height: number,
  ) => { canvas: HTMLCanvasElement; scale: number } = (width, height) => {
    const canvas = document.createElement("canvas");
    canvas.width = width * appState.exportScale;
    canvas.height = height * appState.exportScale;
    return { canvas, scale: appState.exportScale };
  },
  loadFonts: () => Promise<void> = async () => {
    await Fonts.loadElementsFonts(elements);
  },
) => {
  // load font faces before continuing, by default leverages browsers' [FontFace API](https://developer.mozilla.org/en-US/docs/Web/API/FontFace)
  await loadFonts();
  if (exportWithAttribution) {
    await loadExportAttributionFont();
  }

  const frameRendering = getFrameRenderingConfig(
    exportingFrame ?? null,
    appState.frameRendering ?? null,
  );
  // for canvas export, don't clip if exporting a specific frame as it would
  // clip the corners of the content
  if (exportingFrame) {
    frameRendering.clip = false;
  }

  const elementsForRender = prepareElementsForRender({
    elements,
    exportingFrame,
    exportWithDarkMode: appState.exportWithDarkMode,
    frameRendering,
  });

  if (exportingFrame) {
    exportPadding = 0;
  }

  const [minX, minY, contentWidth, contentHeight] = getCanvasSize(
    exportingFrame ? [exportingFrame] : getRootElements(elementsForRender),
    exportPadding,
  );

  const watermarkStyle = resolveExportWatermarkStyle(
    appState.exportWatermarkStyle,
  );
  const centerWatermark =
    exportWithAttribution && watermarkStyle === "center"
      ? layoutCenterWatermark({
          width: contentWidth,
          height: contentHeight,
          exportPadding,
        })
      : null;
  const attribution =
    exportWithAttribution && watermarkStyle === "corner"
      ? layoutExportAttribution({
          width: contentWidth,
          height: contentHeight,
          exportPadding,
          obstacles: getAttributionObstacles(
            elementsForRender,
            minX,
            minY,
            exportPadding,
            exportingFrame,
          ),
        })
      : null;
  const width = attribution?.width ?? contentWidth;
  const height = attribution?.height ?? contentHeight;

  const { canvas, scale = 1 } = createCanvas(width, height);

  const defaultAppState = getDefaultAppState();

  const { imageCache } = await updateImageCache({
    imageCache: new Map(),
    fileIds: getInitializedImageElements(elementsForRender).map(
      (element) => element.fileId,
    ),
    files,
  });

  renderStaticScene({
    canvas,
    rc: rough.canvas(canvas),
    elementsMap: toBrandedType<RenderableElementsMap>(
      arrayToMap(elementsForRender),
    ),
    allElementsMap: toBrandedType<NonDeletedSceneElementsMap>(
      arrayToMap(syncInvalidIndices(elements)),
    ),
    visibleElements: elementsForRender,
    scale,
    appState: {
      ...appState,
      // per-shape marks follow this export's credit setting
      exportWithAttribution,
      frameRendering,
      // with the center watermark, the drawing is rendered on a transparent
      // canvas first, so the watermark and background can go behind it
      viewBackgroundColor:
        exportBackground && !centerWatermark ? viewBackgroundColor : null,
      scrollX: -minX + exportPadding,
      scrollY: -minY + exportPadding,
      zoom: defaultAppState.zoom,
      shouldCacheIgnoreZoom: false,
      theme: appState.exportWithDarkMode ? THEME.DARK : THEME.LIGHT,
    },
    renderConfig: {
      canvasBackgroundColor: viewBackgroundColor,
      imageCache,
      renderGrid: false,
      isExporting: true,
      // empty disables embeddable rendering
      embedsValidationStatus: new Map(),
      elementsPendingErasure: new Set(),
      pendingFlowchartNodes: null,
      theme: appState.exportWithDarkMode ? THEME.DARK : THEME.LIGHT,
    },
  });

  if (centerWatermark) {
    renderCenterWatermarkToCanvas(canvas, centerWatermark, {
      scale,
      intensity: appState.exportWatermarkIntensity,
      exportWithDarkMode: appState.exportWithDarkMode,
      exportBackground,
      viewBackgroundColor,
    });
    if (exportBackground && viewBackgroundColor !== "transparent") {
      // background goes behind both the drawing and the watermark
      const context = canvas.getContext("2d");
      if (context) {
        context.save();
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.globalCompositeOperation = "destination-over";
        context.fillStyle = applyDarkModeFilter(
          viewBackgroundColor,
          appState.exportWithDarkMode,
        );
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.restore();
      }
    }
  }

  if (attribution) {
    renderExportAttributionToCanvas(canvas, attribution, {
      scale,
      intensity: appState.exportWatermarkIntensity,
      exportWithDarkMode: appState.exportWithDarkMode,
      exportBackground,
      viewBackgroundColor,
    });
  }

  return canvas;
};

const createHTMLComment = (text: string) => {
  // surrounding with spaces to maintain prettified consistency with previous
  // iterations
  // <!-- comment -->
  return document.createComment(` ${text} `);
};

export const exportToSvg = async (
  elements: readonly NonDeletedExcalidrawElement[],
  appState: {
    exportBackground: boolean;
    exportPadding?: number;
    exportScale?: number;
    viewBackgroundColor: string;
    exportWithDarkMode?: boolean;
    exportEmbedScene?: boolean;
    frameRendering?: AppState["frameRendering"];
    /** watermark strength, when the badge is added (faint by default) */
    exportWatermarkIntensity?: AppState["exportWatermarkIntensity"];
    /** corner badge (default) or a large faint watermark behind the drawing */
    exportWatermarkStyle?: AppState["exportWatermarkStyle"];
    /** false keeps the mark but drops the excalidraw.com link */
    exportAttributionLink?: AppState["exportAttributionLink"];
  },
  files: BinaryFiles | null,
  opts?: {
    /**
     * if true, all embeddables passed in will be rendered when possible.
     */
    renderEmbeddables?: boolean;
    exportingFrame?: NonDeleted<ExcalidrawFrameLikeElement> | null;
    skipInliningFonts?: true;
    reuseImages?: boolean;
    /** adds the clickable "excalidraw.com" badge below the content */
    exportWithAttribution?: boolean;
    /** stores a hidden "Made with Excalidraw: excalidraw.com" note (<desc>) */
    attributionNote?: boolean;
  },
): Promise<SVGSVGElement> => {
  const frameRendering = getFrameRenderingConfig(
    opts?.exportingFrame ?? null,
    appState.frameRendering ?? null,
  );

  let {
    exportPadding = DEFAULT_EXPORT_PADDING,
    exportWithDarkMode = false,
    viewBackgroundColor,
    exportScale = 1,
    exportEmbedScene,
  } = appState;

  const { exportingFrame = null } = opts || {};

  const elementsForRender = prepareElementsForRender({
    elements,
    exportingFrame,
    exportWithDarkMode,
    frameRendering,
  });

  if (exportingFrame) {
    exportPadding = 0;
  }

  const [minX, minY, contentWidth, contentHeight] = getCanvasSize(
    exportingFrame ? [exportingFrame] : getRootElements(elementsForRender),
    exportPadding,
  );

  const exportWithAttribution = opts?.exportWithAttribution ?? false;
  if (exportWithAttribution) {
    // loaded so the badge text is measured with the right font
    await loadExportAttributionFont();
  }
  const watermarkStyle = resolveExportWatermarkStyle(
    appState.exportWatermarkStyle,
  );
  const centerWatermark =
    exportWithAttribution && watermarkStyle === "center"
      ? layoutCenterWatermark({
          width: contentWidth,
          height: contentHeight,
          exportPadding,
        })
      : null;
  const attribution =
    exportWithAttribution && watermarkStyle === "corner"
      ? layoutExportAttribution({
          width: contentWidth,
          height: contentHeight,
          exportPadding,
          obstacles: getAttributionObstacles(
            elementsForRender,
            minX,
            minY,
            exportPadding,
            exportingFrame,
          ),
        })
      : null;
  const shapeWatermarks =
    exportWithAttribution && watermarkStyle === "shapes"
      ? layoutShapeWatermarks(elementsForRender)
      : [];
  const width = attribution?.width ?? contentWidth;
  const height = attribution?.height ?? contentHeight;

  const offsetX = -minX + exportPadding;
  const offsetY = -minY + exportPadding;

  // ---------------------------------------------------------------------------
  // initialize SVG root element
  // ---------------------------------------------------------------------------

  const svgRoot = document.createElementNS(SVG_NS, "svg");

  svgRoot.setAttribute("version", "1.1");
  svgRoot.setAttribute("xmlns", SVG_NS);
  svgRoot.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svgRoot.setAttribute("width", `${width * exportScale}`);
  svgRoot.setAttribute("height", `${height * exportScale}`);

  const defsElement = svgRoot.ownerDocument.createElementNS(SVG_NS, "defs");

  const metadataElement = svgRoot.ownerDocument.createElementNS(
    SVG_NS,
    "metadata",
  );

  svgRoot.appendChild(createHTMLComment("svg-source:excalidraw"));
  if (opts?.attributionNote) {
    // the link travels with the file even when no watermark is drawn
    const desc = svgRoot.ownerDocument.createElementNS(SVG_NS, "desc");
    desc.setAttribute("class", "excalidraw-attribution-note");
    desc.textContent = getExportAttributionNote("svg");
    svgRoot.appendChild(desc);
  }
  svgRoot.appendChild(metadataElement);
  svgRoot.appendChild(defsElement);

  // ---------------------------------------------------------------------------
  // scene embed
  // ---------------------------------------------------------------------------

  // we need to serialize the "original" elements before we put them through
  // the tempScene hack which duplicates and regenerates ids
  if (exportEmbedScene) {
    try {
      encodeSvgBase64Payload({
        metadataElement,
        // when embedding scene, we want to embed the origionally supplied
        // elements which don't contain the temp frame labels.
        // But it also requires that the exportToSvg is being supplied with
        // only the elements that we're exporting, and no extra.
        payload: serializeAsJSON(elements, appState, files || {}, "local"),
      });
    } catch (error: any) {
      console.error(error);
    }
  }

  // ---------------------------------------------------------------------------
  // frame clip paths
  // ---------------------------------------------------------------------------

  const frameElements = getFrameLikeElements(elements);

  if (frameElements.length) {
    const elementsMap = arrayToMap(elements);

    for (const frame of frameElements) {
      const clipPath = svgRoot.ownerDocument.createElementNS(
        SVG_NS,
        "clipPath",
      );

      clipPath.setAttribute("id", frame.id);

      const [x1, y1, x2, y2] = getElementAbsoluteCoords(frame, elementsMap);
      const cx = (x2 - x1) / 2 - (frame.x - x1);
      const cy = (y2 - y1) / 2 - (frame.y - y1);

      const rect = svgRoot.ownerDocument.createElementNS(SVG_NS, "rect");
      rect.setAttribute(
        "transform",
        `translate(${frame.x + offsetX} ${frame.y + offsetY}) rotate(${
          frame.angle
        } ${cx} ${cy})`,
      );
      rect.setAttribute("width", `${frame.width}`);
      rect.setAttribute("height", `${frame.height}`);

      if (!exportingFrame) {
        rect.setAttribute("rx", `${FRAME_STYLE.radius}`);
        rect.setAttribute("ry", `${FRAME_STYLE.radius}`);
      }

      clipPath.appendChild(rect);

      defsElement.appendChild(clipPath);
    }
  }

  // ---------------------------------------------------------------------------
  // inline font faces
  // ---------------------------------------------------------------------------

  const fontFaces = !opts?.skipInliningFonts
    ? await Fonts.generateFontFaceDeclarations([
        ...elements,
        ...(attribution
          ? [getExportAttributionFontElement(attribution.fontSize)]
          : []),
        ...(centerWatermark
          ? [getCenterWatermarkFontElement(centerWatermark.fontSize)]
          : []),
        ...shapeWatermarks
          .slice(0, 1)
          .map((layout) => getCenterWatermarkFontElement(layout.fontSize)),
      ])
    : [];

  const delimiter = "\n      "; // 6 spaces

  const style = svgRoot.ownerDocument.createElementNS(SVG_NS, "style");
  style.classList.add("style-fonts");
  style.appendChild(
    document.createTextNode(`${delimiter}${fontFaces.join(delimiter)}`),
  );

  defsElement.appendChild(style);

  // ---------------------------------------------------------------------------
  // background
  // ---------------------------------------------------------------------------

  // render background rect
  if (appState.exportBackground && viewBackgroundColor) {
    const rect = svgRoot.ownerDocument.createElementNS(SVG_NS, "rect");
    rect.setAttribute("x", "0");
    rect.setAttribute("y", "0");
    rect.setAttribute("width", `${width}`);
    rect.setAttribute("height", `${height}`);
    rect.setAttribute(
      "fill",
      applyDarkModeFilter(viewBackgroundColor, exportWithDarkMode),
    );
    svgRoot.appendChild(rect);
  }

  // center watermark: after the background, before the elements, so it sits
  // behind the drawing
  if (centerWatermark) {
    renderCenterWatermarkToSvg(svgRoot, centerWatermark, {
      exportWithDarkMode,
      intensity: appState.exportWatermarkIntensity,
      exportBackground: appState.exportBackground,
      viewBackgroundColor,
      format: "svg",
      link: appState.exportAttributionLink !== false,
    });
  }

  // ---------------------------------------------------------------------------
  // render elements
  // ---------------------------------------------------------------------------

  const rsvg = rough.svg(svgRoot);

  const renderEmbeddables = opts?.renderEmbeddables ?? false;

  renderSceneToSvg(
    elementsForRender,
    toBrandedType<RenderableElementsMap>(arrayToMap(elementsForRender)),
    rsvg,
    svgRoot,
    files || {},
    {
      offsetX,
      offsetY,
      isExporting: true,
      exportWithDarkMode,
      renderEmbeddables,
      frameRendering,
      canvasBackgroundColor: viewBackgroundColor,
      embedsValidationStatus: renderEmbeddables
        ? new Map(
            elementsForRender
              .filter((element) => isFrameLikeElement(element))
              .map((element) => [element.id, true]),
          )
        : new Map(),
      reuseImages: opts?.reuseImages ?? true,
      theme: exportWithDarkMode ? THEME.DARK : THEME.LIGHT,
    },
  );

  if (shapeWatermarks.length) {
    renderShapeWatermarksToSvg(svgRoot, shapeWatermarks, {
      offsetX,
      offsetY,
      exportWithDarkMode,
      intensity: appState.exportWatermarkIntensity,
      exportBackground: appState.exportBackground,
      viewBackgroundColor,
      format: "svg",
      link: appState.exportAttributionLink !== false,
    });
  }

  // ---------------------------------------------------------------------------
  // attribution badge
  // ---------------------------------------------------------------------------

  if (attribution) {
    renderExportAttributionToSvg(svgRoot, attribution, {
      exportWithDarkMode,
      intensity: appState.exportWatermarkIntensity,
      exportBackground: appState.exportBackground,
      viewBackgroundColor,
      format: "svg",
      link: appState.exportAttributionLink !== false,
    });
  }

  // ---------------------------------------------------------------------------

  return svgRoot;
};

export const encodeSvgBase64Payload = ({
  payload,
  metadataElement,
}: {
  payload: string;
  metadataElement: SVGMetadataElement;
}) => {
  const base64 = stringToBase64(
    JSON.stringify(encode({ text: payload })),
    true /* is already byte string */,
  );

  metadataElement.appendChild(
    createHTMLComment(`payload-type:${MIME_TYPES.excalidraw}`),
  );
  metadataElement.appendChild(createHTMLComment("payload-version:2"));
  metadataElement.appendChild(createHTMLComment("payload-start"));
  metadataElement.appendChild(document.createTextNode(base64));
  metadataElement.appendChild(createHTMLComment("payload-end"));
};

export const decodeSvgBase64Payload = ({ svg }: { svg: string }) => {
  if (svg.includes(`payload-type:${MIME_TYPES.excalidraw}`)) {
    const match = svg.match(
      /<!-- payload-start -->\s*(.+?)\s*<!-- payload-end -->/,
    );
    if (!match) {
      throw new Error("INVALID");
    }
    const versionMatch = svg.match(/<!-- payload-version:(\d+) -->/);
    const version = versionMatch?.[1] || "1";
    const isByteString = version !== "1";

    try {
      const json = base64ToString(match[1], isByteString);
      const encodedData = JSON.parse(json);
      if (!("encoded" in encodedData)) {
        // legacy, un-encoded scene JSON
        if (
          "type" in encodedData &&
          encodedData.type === EXPORT_DATA_TYPES.excalidraw
        ) {
          return json;
        }
        throw new Error("FAILED");
      }
      return decode(encodedData);
    } catch (error: any) {
      console.error(error);
      throw new Error("FAILED");
    }
  }
  throw new Error("INVALID");
};

// calculate smallest area to fit the contents in
const getCanvasSize = (
  elements: readonly NonDeletedExcalidrawElement[],
  exportPadding: number,
): Bounds => {
  const [minX, minY, maxX, maxY] = getCommonBounds(elements);
  const width = distance(minX, maxX) + exportPadding * 2;
  const height = distance(minY, maxY) + exportPadding * 2;

  return [minX, minY, width, height];
};

/**
 * Where the export watermark would sit for these elements, in scene
 * coordinates, so the app can show the same watermark on the board.
 */
export const getSceneWatermarkLayout = (
  elements: readonly NonDeletedExcalidrawElement[],
  style: "corner" | "center",
  exportPadding: number = DEFAULT_EXPORT_PADDING,
) => {
  if (!elements.length) {
    return null;
  }
  const [minX, minY, width, height] = getCanvasSize(
    getRootElements(elements),
    exportPadding,
  );
  const originX = minX - exportPadding;
  const originY = minY - exportPadding;
  if (style === "center") {
    const layout = layoutCenterWatermark({ width, height, exportPadding });
    return {
      style: "center" as const,
      layout,
      sceneX: originX + layout.x,
      sceneY: originY + layout.y,
    };
  }
  const layout = layoutExportAttribution({
    width,
    height,
    exportPadding,
    obstacles: getAttributionObstacles(elements, minX, minY, exportPadding),
  });
  return {
    style: "corner" as const,
    layout,
    sceneX: originX + layout.x,
    sceneY: originY + layout.y,
  };
};

export const getExportSize = (
  elements: readonly NonDeletedExcalidrawElement[],
  exportPadding: number,
  scale: number,
): [number, number] => {
  const [, , width, height] = getCanvasSize(elements, exportPadding).map(
    (dimension) => Math.trunc(dimension * scale),
  );

  return [width, height];
};
