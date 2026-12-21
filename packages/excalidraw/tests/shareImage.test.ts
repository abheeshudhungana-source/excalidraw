import {
  canShareImageFiles,
  getShareImageText,
  shareImageFile,
} from "../data/shareImage";
import { getExportAttributionUrl } from "../scene/exportAttribution";

const png = () =>
  new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" });

describe("share image", () => {
  const originalShare = Object.getOwnPropertyDescriptor(navigator, "share");
  const originalCanShare = Object.getOwnPropertyDescriptor(
    navigator,
    "canShare",
  );
  let share: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", {
      value: share,
      configurable: true,
    });
    Object.defineProperty(navigator, "canShare", {
      value: vi.fn().mockReturnValue(true),
      configurable: true,
    });
  });

  afterEach(() => {
    for (const [key, original] of [
      ["share", originalShare],
      ["canShare", originalCanShare],
    ] as const) {
      if (original) {
        Object.defineProperty(navigator, key, original);
      } else {
        delete (navigator as any)[key];
      }
    }
  });

  it("is offered only where the browser can share files", () => {
    expect(canShareImageFiles()).toBe(true);

    (navigator.canShare as any).mockReturnValue(false);
    expect(canShareImageFiles()).toBe(false);

    delete (navigator as any).share;
    expect(canShareImageFiles()).toBe(false);
  });

  it("shares the PNG with a caption linking to excalidraw.com", async () => {
    await shareImageFile(png(), { name: "My diagram", withAttribution: true });

    expect(share).toHaveBeenCalledTimes(1);
    const data = share.mock.calls[0][0];
    expect(data.files).toHaveLength(1);
    expect(data.files[0].name).toBe("My diagram.png");
    expect(data.files[0].type).toBe("image/png");
    expect(data.text).toBe(
      `Made with Excalidraw: ${getExportAttributionUrl("share")}`,
    );
    expect(data.text).toContain("utm_content=share");
  });

  it("adds no caption when the watermark is turned off", async () => {
    await shareImageFile(png(), { name: "x", withAttribution: false });

    expect(share.mock.calls[0][0].text).toBeUndefined();
    expect(getShareImageText(false)).toBeUndefined();
  });

  it("ignores closing the share sheet, but reports real failures", async () => {
    share.mockRejectedValueOnce(
      Object.assign(new Error("cancelled"), { name: "AbortError" }),
    );
    await expect(
      shareImageFile(png(), { name: "x", withAttribution: true }),
    ).resolves.toBeUndefined();

    share.mockRejectedValueOnce(
      Object.assign(new Error("denied"), { name: "NotAllowedError" }),
    );
    await expect(
      shareImageFile(png(), { name: "x", withAttribution: true }),
    ).rejects.toThrow("denied");
  });
});
