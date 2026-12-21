import { MIME_TYPES } from "@excalidraw/common";

import {
  EXPORT_ATTRIBUTION_PHRASE,
  getExportAttributionUrl,
} from "../scene/exportAttribution";

/**
 * Sharing an exported image through the system share sheet (Web Share API),
 * e.g. to X, LinkedIn or a messaging app. Images on social media can't be
 * clicked, so when the watermark is on, the caption carries the link.
 */

/** whether this browser can share image files (not just links) */
export const canShareImageFiles = (): boolean => {
  try {
    if (
      typeof navigator === "undefined" ||
      typeof navigator.share !== "function" ||
      typeof navigator.canShare !== "function" ||
      typeof File === "undefined"
    ) {
      return false;
    }
    return navigator.canShare({
      files: [new File([""], "drawing.png", { type: MIME_TYPES.png })],
    });
  } catch {
    return false;
  }
};

/** caption shared with the image; none when the watermark is turned off */
export const getShareImageText = (withAttribution: boolean) =>
  withAttribution
    ? `${EXPORT_ATTRIBUTION_PHRASE}: ${getExportAttributionUrl("share")}`
    : undefined;

export const shareImageFile = async (
  blob: Blob,
  { name, withAttribution }: { name: string; withAttribution: boolean },
) => {
  const file = new File([blob], `${name}.png`, { type: MIME_TYPES.png });
  const data: ShareData = { files: [file], title: name };
  const text = getShareImageText(withAttribution);
  if (text) {
    data.text = text;
  }
  try {
    await navigator.share(data);
  } catch (error: any) {
    // closing the share sheet without picking an app isn't an error
    if (error?.name === "AbortError") {
      return;
    }
    throw error;
  }
};
