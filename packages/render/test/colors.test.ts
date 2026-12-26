import { Script } from "node:vm";
import { describe, expect, it } from "vitest";
import { captionColors, transcriptPage } from "../src/index.js";

describe("the colors of the captions", () => {
  it("are white on dark until the person picks", () => {
    expect(captionColors({}, "#ffd84d")).toEqual({
      text: "#ffffff",
      word: "#ffd84d",
      behind: "#0a0c14",
      clear: true,
    });
  });
  it("follow what they picked, so it still reads", () => {
    const dark = captionColors({ text: "#101010" }, "#ffd84d");
    expect(dark).toMatchObject({ behind: "#ffffff", clear: true });
    // The word being said would be yellow on white.
    expect(dark.word).not.toBe("#ffd84d");
    // What they picked is never changed, only said.
    expect(
      captionColors({ text: "#ffffff", word: "#eeeeee", behind: "#ffff00" }, "#000000"),
    ).toEqual({ text: "#ffffff", word: "#eeeeee", behind: "#ffff00", clear: false });
  });
  it("are worked out the same in the page, on its own", () => {
    const own = new Script(`(${captionColors.toString()})({ text: "#101010" }, "#ffd84d")`);
    expect(own.runInNewContext()).toEqual(captionColors({ text: "#101010" }, "#ffd84d"));
  });
  it("open on the page as they were left, in a script a browser can read", () => {
    const html = transcriptPage({
      name: "acme",
      src: "a.mp4",
      clip: "a.mp4",
      width: 1080,
      height: 1920,
      timed: "word",
      version: "1",
      seconds: 1,
      lines: [[{ text: "a", from: 0, to: 1 }]],
      accent: "#ffd84d",
      style: "plate",
      colors: { text: "#ff5500" },
      palette: ["#ffffff", "#123456"],
      faces: false,
    });
    expect(html).toContain('let colors = {"text":"#ff5500"}');
    expect(html).toContain('palette: ["#ffffff","#123456"]');
    const script = /<main[\s\S]*<script>([\s\S]*)<\/script>/.exec(html)?.[1] ?? "";
    expect(() => new Script(script)).not.toThrow();
  });
});
