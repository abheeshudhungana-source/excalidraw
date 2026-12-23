import { createPortal } from "react-dom";

import { useExcalidrawStateValue } from "@excalidraw/excalidraw";
import {
  useExcalidrawContainer,
  useExcalidrawElements,
} from "@excalidraw/excalidraw/components/App";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { getSceneWatermarkLayout } from "@excalidraw/excalidraw/scene/export";
import {
  EXCALIDRAW_LOGO_ICON_PATH,
  EXCALIDRAW_LOGO_ICON_VIEWBOX,
  EXPORT_WATERMARK_TEXT,
  getWatermarkOpacity,
  resolveExportWatermarkStyle,
} from "@excalidraw/excalidraw/scene/exportAttribution";

import "./BoardWatermark.scss";

const COLORS = {
  light: { text: "#46464f", logo: "#6965db" },
  dark: { text: "#b8b8c0", logo: "#a8a5ff" },
};

/**
 * Shows the export watermark on the board while it is on, with the same
 * strength and spot (the bottom-right corner) it will have in the export.
 */
export const BoardWatermark = () => {
  const elements = useExcalidrawElements();
  const { container } = useExcalidrawContainer();
  const { exportWithAttribution, theme } = useUIAppState();
  const state = useExcalidrawStateValue([
    "scrollX",
    "scrollY",
    "zoom",
    "exportWatermarkStyle",
    "exportWatermarkIntensity",
  ]);

  if (!exportWithAttribution || !container || !state) {
    return null;
  }
  const style = resolveExportWatermarkStyle(state.exportWatermarkStyle);
  // per-shape marks are drawn on the canvas itself
  if (style === "shapes") {
    return null;
  }

  const watermark = getSceneWatermarkLayout(elements);
  if (!watermark) {
    return null;
  }

  const zoom = state.zoom.value;
  const colors = theme === "dark" ? COLORS.dark : COLORS.light;
  const toViewport = (x: number, y: number) => ({
    left: (x + state.scrollX) * zoom,
    top: (y + state.scrollY) * zoom,
  });

  const { layout } = watermark;
  const logoScale = layout.logoSize / EXCALIDRAW_LOGO_ICON_VIEWBOX;
  return createPortal(
    <svg
      className="board-watermark"
      data-testid="board-watermark"
      data-style="corner"
      aria-hidden="true"
      viewBox={`0 0 ${layout.badgeWidth} ${layout.badgeHeight}`}
      style={{
        ...toViewport(watermark.sceneX, watermark.sceneY),
        width: layout.badgeWidth * zoom,
        height: layout.badgeHeight * zoom,
        opacity: getWatermarkOpacity(state.exportWatermarkIntensity),
      }}
    >
      {layout.logoSize > 0 && (
        <path
          d={EXCALIDRAW_LOGO_ICON_PATH}
          fill={colors.logo}
          transform={`scale(${logoScale})`}
        />
      )}
      <text
        x={layout.badgeWidth}
        y={layout.badgeHeight / 2 + layout.fontSize * 0.35}
        textAnchor="end"
        fill={colors.text}
        style={{ font: layout.font }}
      >
        {EXPORT_WATERMARK_TEXT}
      </text>
    </svg>,
    container,
  );
};
