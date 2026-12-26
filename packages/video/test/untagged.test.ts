import { describe, expect, it } from "vitest";
import { asksForCutout, keepCutoutColors, untagged } from "../src/index.js";

const chunk = (name: string, data: number[]) => [
  0,
  0,
  0,
  data.length,
  ...Array.from(name, (c) => c.charCodeAt(0)),
  ...data,
  9,
  9,
  9,
  9,
];
const START = [137, 80, 78, 71, 13, 10, 26, 10];
const IMAGE = [...chunk("IHDR", [1, 2, 3]), ...chunk("IDAT", [4, 5]), ...chunk("IEND", [])];
const plain = new Uint8Array([...START, ...IMAGE]);
const tagged = new Uint8Array([
  ...START,
  ...chunk("IHDR", [1, 2, 3]),
  ...chunk("gAMA", [0, 0, 177, 142]),
  ...chunk("cHRM", [7, 7]),
  ...chunk("IDAT", [4, 5]),
  ...chunk("IEND", []),
]);
const CUTOUT = "http://localhost:3000/proxy?src=a.webm&time=1&transparent=true";

describe("a frame cut out of a video", () => {
  it("loses only what it says of its colors", () => {
    expect(untagged(tagged)).toEqual(plain);
    expect(untagged(plain)).toEqual(plain);
  });
  it("is left as it was when it is another kind of file, or cut short", () => {
    const other = new Uint8Array([1, 2, 3]);
    expect(untagged(other)).toBe(other);
    const short = tagged.slice(0, 30);
    expect(untagged(short)).toBe(short);
  });
  it("is told apart from the rest of what a page asks for", () => {
    expect(asksForCutout(CUTOUT)).toBe(true);
    expect(asksForCutout(CUTOUT.replace("=true", "=false"))).toBe(false);
    expect(asksForCutout("/films/a.png?transparent=true")).toBe(false);
  });
  it("reaches the page in its own colors, and nothing else is touched", async () => {
    const page = {
      fetch: (() =>
        Promise.resolve(
          new Response(tagged, { headers: { "Content-Type": "image/png" } }),
        )) as typeof fetch,
    };
    keepCutoutColors(page);
    const got = async (url: string) => new Uint8Array(await (await page.fetch(url)).arrayBuffer());
    expect(await got(CUTOUT)).toEqual(plain);
    expect(await got("http://localhost:3000/a.png")).toEqual(tagged);
  });
});
