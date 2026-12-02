import { describe, it, expect, vi, afterEach } from "vitest";
import { whiteBalanceGains } from "@vamy/palette";
import { whiteBalancedBlob } from "./pixels";

afterEach(() => vi.unstubAllGlobals());

// A 1×1 warm cast photo, decoded and re-encoded through a fake canvas.
function stubCanvas(pixel: number[]) {
  const written: Uint8ClampedArray[] = [];
  const encoded: string[] = [];
  const ctx = {
    drawImage: vi.fn(),
    getImageData: () => ({ data: new Uint8ClampedArray(pixel) }),
    putImageData: (img: { data: Uint8ClampedArray }) => written.push(img.data),
  };
  vi.stubGlobal("createImageBitmap", vi.fn(async () => ({ width: 1, height: 1, close: vi.fn() })));
  vi.stubGlobal("document", {
    createElement: () => ({
      getContext: () => ctx,
      toBlob: (done: (b: Blob) => void, type: string) => {
        encoded.push(type);
        done(new Blob(["x"], { type }));
      },
    }),
  });
  return { written, encoded };
}

describe("whiteBalancedBlob", () => {
  it("uploads the photo with the tapped cast removed", async () => {
    const { written, encoded } = stubCanvas([200, 160, 120, 255]);
    const out = await whiteBalancedBlob(new Blob(["raw"], { type: "image/jpeg" }), whiteBalanceGains([200, 160, 120]));
    const [r, g, b] = written[0];
    expect(Math.abs(r - g)).toBeLessThanOrEqual(1);
    expect(Math.abs(b - g)).toBeLessThanOrEqual(1);
    expect(encoded).toEqual(["image/jpeg"]);
    expect(out.type).toBe("image/jpeg");
  });
});
