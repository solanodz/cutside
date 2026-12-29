import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkFrame, gifPlan, GIF_PIXELS, GIF_SECONDS, writeMade } from "../src/extras.js";
import { PlainError, renderGif, renderImage } from "../src/index.js";

const wide = { width: 1920, height: 1080, fps: 30, durationInFrames: 750 };

describe("a frame as an image", () => {
  it("takes any frame of the film, the first and the last too", () => {
    for (const frame of [0, 120, 749])
      expect(() => {
        checkFrame(frame, wide);
      }).not.toThrow();
  });

  it("refuses one the film doesn't have, and says which it has", () => {
    // The renderer would count -1 from the end.
    for (const frame of [-1, 750, 12.5, NaN])
      expect(() => {
        checkFrame(frame, wide);
      }).toThrow(PlainError);
    expect(() => {
      checkFrame(750, wide);
    }).toThrow("from 0 to 749");
  });
});

describe("a stretch as a GIF", () => {
  it("keeps the film's shape, and the same area whatever it is", () => {
    const size = (width: number, height: number) => {
      const { made } = gifPlan([0, 60], { ...wide, width, height });
      return [made.width, made.height];
    };
    expect(size(1920, 1080)).toEqual([800, 450]);
    expect(size(1080, 1920)).toEqual([450, 800]);
    expect(size(1080, 1080)).toEqual([600, 600]);
    const [w = 0, h = 0] = size(1080, 1350);
    expect(w / h).toBeCloseTo(1080 / 1350, 2);
    expect(Math.abs(w * h - GIF_PIXELS)).toBeLessThan(w + h);
  });

  it("never makes a small film larger", () => {
    const { scale, made } = gifPlan([0, 60], { ...wide, width: 320, height: 180 });
    expect(scale).toBe(1);
    expect(made).toMatchObject({ width: 320, height: 180 });
  });

  it("plays at the film's speed, with 15 frames a second at most", () => {
    const at = (fps: number) => {
      const { everyNthFrame, made } = gifPlan([0, fps * 2], { ...wide, fps });
      return [everyNthFrame, made.fps, made.frames, made.seconds];
    };
    expect(at(30)).toEqual([2, 15, 30, 2]);
    expect(at(60)).toEqual([4, 15, 30, 2]);
    expect(at(24)).toEqual([2, 12, 24, 2]);
    expect(at(10)).toEqual([1, 10, 20, 2]);
  });

  it("takes a stretch as long as the limit, up to the film's end, or of one frame", () => {
    const most = GIF_SECONDS * wide.fps;
    expect(gifPlan([750 - most, 750], wide).made.seconds).toBe(GIF_SECONDS);
    expect(gifPlan([749, 750], wide).made.frames).toBe(1);
  });

  it("refuses one that is too long, outside the film or empty", () => {
    const why = (from: number, to: number) => {
      try {
        gifPlan([from, to], wide);
      } catch (e) {
        expect(e).toBeInstanceOf(PlainError);
        return (e as Error).message;
      }
      return "";
    };
    expect(why(0, GIF_SECONDS * wide.fps + 1)).toContain("8 seconds at most");
    for (const [from, to] of [
      [-1, 30],
      [700, 751],
      [0.5, 30],
      [NaN, 30],
    ] as const)
      expect(why(from, to)).toContain("isn't in the film");
    expect(why(60, 60)).toContain("is empty");
    expect(why(60, 30)).toContain("is empty");
  });
});

describe("the file", () => {
  let dir = "";
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "extras-"));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("is written whole, in place of the one before, in a folder that may not be there", () => {
    const out = join(dir, "pieces", "film.gif");
    writeMade(out, Buffer.from("one"));
    writeMade(out, Buffer.from("two"));
    expect(readFileSync(out, "utf8")).toBe("two");
    expect(readdirSync(join(dir, "pieces"))).toEqual(["film.gif"]);
  });

  it("stays as it was when what was rendered never came, or it was stopped", () => {
    const out = join(dir, "film.gif");
    writeFileSync(out, "before");
    expect(() => {
      writeMade(out, null);
    }).toThrow("Nothing was rendered");
    expect(() => {
      writeMade(out, Buffer.from("after"), AbortSignal.abort());
    }).toThrow(PlainError);
    expect(readFileSync(out, "utf8")).toBe("before");
    expect(readdirSync(dir)).toEqual(["film.gif"]);
  });

  it("isn't started when it was already stopped", async () => {
    const film = { serveUrl: dir, input: {}, signal: AbortSignal.abort() };
    const image = renderImage({ ...film, frame: 0, out: join(dir, "a.png") });
    await expect(image).rejects.toThrow("Stopped before it was done.");
    const gif = renderGif({ ...film, stretch: [0, 30], out: join(dir, "a.gif") });
    await expect(gif).rejects.toThrow("Stopped before it was done.");
    expect(readdirSync(dir)).toEqual([]);
  });
});
