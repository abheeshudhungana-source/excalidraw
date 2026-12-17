import { actionChangeExportWithAttribution } from "@excalidraw/excalidraw/actions/actionExport";
import { useExcalidrawActionManager } from "@excalidraw/excalidraw/components/App";
import { Tooltip } from "@excalidraw/excalidraw/components/Tooltip";
import { useUIAppState } from "@excalidraw/excalidraw/context/ui-appState";

import "./WatermarkLedToggle.scss";

export const WATERMARK_TOGGLE_HOVER_TEXT = "Help us stay free";
export const WATERMARK_TOGGLE_LINK_URL = "https://excalidraw.com/";
export const WATERMARK_TOGGLE_LINK_TEXT = "excalidraw.com";

/**
 * Retro LED switch in the top-right of the whiteboard. It turns the
 * "Generated in Excalidraw" watermark on exported and copied images on or
 * off: the same setting as "Give Excalidraw a nod" in the export dialog, so
 * the two always agree and every change is counted in the export analytics.
 * While it is on, a small link to excalidraw.com shows next to it.
 */
export const WatermarkLedToggle = () => {
  const { exportWithAttribution } = useUIAppState();
  const actionManager = useExcalidrawActionManager();
  const isOn = exportWithAttribution;

  return (
    <div className="watermark-led-panel">
      <Tooltip label={WATERMARK_TOGGLE_HOVER_TEXT}>
        <button
          type="button"
          role="switch"
          aria-checked={isOn}
          aria-label={`Excalidraw watermark ${
            isOn ? "on" : "off"
          }. ${WATERMARK_TOGGLE_HOVER_TEXT}`}
          className={`watermark-led-toggle ${
            isOn ? "watermark-led-toggle--on" : "watermark-led-toggle--off"
          }`}
          data-testid="watermark-led-toggle"
          onClick={() =>
            actionManager.executeAction(
              actionChangeExportWithAttribution,
              "ui",
              !isOn,
            )
          }
        >
          <span className="watermark-led-toggle__led" aria-hidden="true" />
          <span className="watermark-led-toggle__label">WATERMARK</span>
          <span className="watermark-led-toggle__state" aria-hidden="true">
            {isOn ? "ON" : "OFF"}
          </span>
        </button>
      </Tooltip>
      {isOn && (
        <a
          className="watermark-led-link"
          data-testid="watermark-led-link"
          href={WATERMARK_TOGGLE_LINK_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open ${WATERMARK_TOGGLE_LINK_TEXT} in a new tab`}
        >
          <span aria-hidden="true">↗</span> {WATERMARK_TOGGLE_LINK_TEXT}
        </a>
      )}
    </div>
  );
};
