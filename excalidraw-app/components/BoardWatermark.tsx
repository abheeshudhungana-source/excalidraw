import { createPortal } from "react-dom";

import { useExcalidrawStateValue } from "@excalidraw/excalidraw";
import {
  useExcalidrawContainer,
  useExcalidrawElements,
} from "@excalidraw/excalidraw/components/App.context";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";
import { getSceneAttributionLayout } from "@excalidraw/excalidraw/scene/export";
import {
  EXCALIDRAW_LOGO_ICON_PATH,
  EXCALIDRAW_LOGO_ICON_VIEWBOX,
  EXPORT_WATERMARK_TEXT,
} from "@excalidraw/excalidraw/scene/exportAttribution";

import "./BoardWatermark.scss";

const COLORS = {
  light: { text: "#46464f", logo: "#6965db" },
  dark: { text: "#b8b8c0", logo: "#a8a5ff" },
};

/**
 * Shows the "Generated in Excalidraw" badge on the board while the
 * watermark is on, in the same spot it will have in the exported image.
 */
export const BoardWatermark = () => {
  const elements = useExcalidrawElements();
  const { container } = useExcalidrawContainer();
  const { exportWithAttribution, theme } = useUIAppState();
  const viewport = useExcalidrawStateValue(["scrollX", "scrollY", "zoom"]);

  if (!exportWithAttribution || !container || !viewport) {
    return null;
  }
  const layout = getSceneAttributionLayout(elements);
  if (!layout) {
    return null;
  }

  const zoom = viewport.zoom.value;
  const colors = theme === "dark" ? COLORS.dark : COLORS.light;
  const logoScale = layout.logoSize / EXCALIDRAW_LOGO_ICON_VIEWBOX;

  return createPortal(
    <svg
      className="board-watermark"
      data-testid="board-watermark"
      aria-hidden="true"
      viewBox={`0 0 ${layout.badgeWidth} ${layout.badgeHeight}`}
      style={{
        left: (layout.sceneX + viewport.scrollX) * zoom,
        top: (layout.sceneY + viewport.scrollY) * zoom,
        width: layout.badgeWidth * zoom,
        height: layout.badgeHeight * zoom,
      }}
    >
      <path
        d={EXCALIDRAW_LOGO_ICON_PATH}
        fill={colors.logo}
        transform={`scale(${logoScale})`}
      />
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
