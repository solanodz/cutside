// The pieces of a campaign: what the person asked for of a video, and the films made of it.
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";
import {
  askPieces,
  isFilmPiece,
  pieceName,
  pieceOf,
  piecesOf,
  type AskedPiece,
} from "../src/pieces.ts";
import { seal } from "../src/seal.ts";
import { askShape, shapeOf, shapesAsked } from "../src/shapes.ts";
import { VIDEO_NAME } from "../src/tools.ts";

process.env.CUTSIDE_SEAL_KEY = join(mkdtempSync(join(tmpdir(), "seal-")), "seal.key");

const whole = {
  frames: 300,
  beats: ["hook", "cut", "shapes", "ending"].map((id) => ({ id })),
};
const short: AskedPiece = { kind: "short", beats: ["hook", "ending"], shape: "9:16" };
const clip: AskedPiece = { kind: "clip", beats: ["cut"], shape: "1:1" };
const image: AskedPiece = { kind: "image", frame: 40 };
const gif: AskedPiece = { kind: "gif", from: 60, to: 120 };

let workDir: string;
beforeEach(() => {
  workDir = mkdtempSync(join(tmpdir(), "pieces-"));
  mkdirSync(join(workDir, "promo"));
});

const ask = (asked: AskedPiece[], name = "promo") => {
  const r = askPieces(workDir, name, whole, asked);
  if (!r.ok) throw new Error(JSON.stringify(r.errors));
  return r.pieces.map((p) => p.name);
};
const names = (name = "promo") => piecesOf(workDir, name).map((p) => p.name);
const change = (file: string, how: (r: Record<string, unknown>) => object) => {
  const r = JSON.parse(readFileSync(file, "utf8")) as Record<string, unknown>;
  writeFileSync(file, JSON.stringify(how(r)));
};

describe("what a campaign has", () => {
  it("keeps each piece as it was asked for", () => {
    expect(piecesOf(workDir, "promo")).toEqual([]);
    ask([short, clip, image, gif]);
    expect(piecesOf(workDir, "promo")).toEqual([
      { name: "promo-short", ...short },
      { name: "promo-clip", ...clip },
      { name: "promo-image", ...image },
      { name: "promo-gif", ...gif },
    ]);
    expect(piecesOf(workDir, "promo").filter(isFilmPiece)).toHaveLength(2);
  });

  it("gives a short and a clip a folder of their own, and an image and a GIF none", () => {
    ask([short, clip, image, gif]);
    expect(pieceOf(workDir, "promo-short")).toEqual({ of: "promo", ...short });
    expect(pieceOf(workDir, "promo-clip")).toEqual({ of: "promo", ...clip });
    expect(pieceOf(workDir, "promo")).toBeNull();
    for (const name of ["promo-image", "promo-gif"]) {
      expect(existsSync(join(workDir, name))).toBe(false);
      expect(pieceOf(workDir, name)).toBeNull();
    }
  });

  it("adds what is asked for later, and the same one twice is one piece", () => {
    ask([clip]);
    expect(ask([clip, image, image])).toEqual(["promo-clip", "promo-image", "promo-image"]);
    expect(ask([{ ...clip, shape: "9:16" }])).toEqual(["promo-clip-2"]);
    expect(names()).toEqual(["promo-clip", "promo-image", "promo-clip-2"]);
  });

  it("finds again the piece of a request that was cut short", () => {
    ask([clip]);
    writeFileSync(join(workDir, "promo", "campaign.json"), "{");
    expect(ask([clip])).toEqual(["promo-clip"]);
    expect(names()).toEqual(["promo-clip"]);
  });
});

describe("the moments of a piece", () => {
  const refused = (asked: AskedPiece) => {
    const r = askPieces(workDir, "promo", whole, [image, asked]);
    expect(r).toMatchObject({ ok: false, errors: [{ path: "pieces.1" }] });
    // Nothing is kept of a request with a piece that can't be.
    expect(existsSync(join(workDir, "promo", "campaign.json"))).toBe(false);
  };

  it.each([
    ["one the video doesn't have", ["hook", "other"]],
    ["another order", ["cut", "hook"]],
    ["one repeated", ["hook", "hook"]],
    ["none", []],
  ])("refuses %s", (_, beats) => {
    refused({ kind: "clip", beats, shape: "16:9" });
  });

  it("takes some that aren't together, in the video's order", () => {
    ask([{ kind: "short", beats: ["hook", "shapes", "ending"], shape: "16:9" }]);
    expect(pieceOf(workDir, "promo-short")?.beats).toEqual(["hook", "shapes", "ending"]);
  });

  it("refuses a frame or a stretch the video doesn't have", () => {
    for (const frame of [-1, 1.5, 300, NaN]) refused({ kind: "image", frame });
    for (const [from, to] of [
      [-1, 10],
      [10, 10],
      [20, 10],
      [290, 301],
    ] as const)
      refused({ kind: "gif", from, to });
    expect(
      ask([
        { kind: "image", frame: 299 },
        { kind: "gif", from: 0, to: 300 },
      ]),
    ).toHaveLength(2);
  });

  it("refuses a shape there isn't", () => {
    refused({ kind: "clip", beats: ["cut"], shape: "toString" as "1:1" });
  });
});

describe("a record that doesn't count", () => {
  const campaign = () => join(workDir, "promo", "campaign.json");
  const piece = (film = "promo-clip") => join(workDir, film, "piece.json");
  beforeEach(() => {
    ask([clip, short, image]);
  });

  it("is one written by hand", () => {
    mkdirSync(join(workDir, "mine"));
    const said = { of: "promo", ...clip, at: new Date().toISOString() };
    for (const mark of [undefined, "", "0".repeat(64), seal("piece:mine")]) {
      writeFileSync(piece("mine"), JSON.stringify({ ...said, seal: mark }));
      expect(pieceOf(workDir, "mine")).toBeNull();
    }
    writeFileSync(
      join(workDir, "mine", "campaign.json"),
      JSON.stringify({ pieces: [{ name: "mine-image", ...image }], at: said.at }),
    );
    expect(piecesOf(workDir, "mine")).toEqual([]);
  });

  it.each([
    ["video", { of: "other" }],
    ["moments", { beats: ["cut", "shapes"] }],
    ["shape", { shape: "9:16" }],
    ["kind", { kind: "short" }],
    ["date", { at: "2020-01-01T00:00:00.000Z" }],
    ["fields", { more: true }],
  ])("is a piece with its %s changed, and the others stay", (_, changed) => {
    change(piece(), (r) => ({ ...r, ...changed }));
    expect(pieceOf(workDir, "promo-clip")).toBeNull();
    expect(names()).toEqual(["promo-short", "promo-image"]);
  });

  it("is a campaign that was changed", () => {
    change(campaign(), (r) => ({ ...r, pieces: [{ name: "promo-image", ...image, frame: 41 }] }));
    expect(names()).toEqual([]);
  });

  it("is one moved to another folder", () => {
    mkdirSync(join(workDir, "other"));
    copyFileSync(piece(), piece("other"));
    copyFileSync(campaign(), join(workDir, "other", "campaign.json"));
    expect(pieceOf(workDir, "other")).toBeNull();
    expect(piecesOf(workDir, "other")).toEqual([]);
  });

  it.each(["", "{", "null", "[]", "7", '"x"', "{}"])("is a damaged one: %j", (text) => {
    writeFileSync(piece(), text);
    expect(pieceOf(workDir, "promo-clip")).toBeNull();
    expect(names()).toEqual(["promo-short", "promo-image"]);
    // Its folder is left alone: the same clip asked for again is another film.
    expect(ask([clip])).toEqual(["promo-clip-2"]);
    expect(readFileSync(piece(), "utf8")).toBe(text);
    writeFileSync(campaign(), text);
    expect(names()).toEqual([]);
  });
});

describe("the name of a piece", () => {
  it("fits the name of a video, and says what it is", () => {
    expect(pieceName("promo", "clip")).toBe("promo-clip");
    expect(pieceName("promo", "clip", 2)).toBe("promo-clip-2");
    for (const name of ["ab", "a".repeat(41), `${"a".repeat(33)}-${"b".repeat(7)}`])
      for (const kind of ["short", "clip", "image", "gif"] as const)
        for (const n of [1, 2, 12]) {
          const film = pieceName(name, kind, n);
          expect(film).toMatch(VIDEO_NAME);
          expect(film.endsWith(n > 1 ? `-${kind}-${String(n)}` : `-${kind}`)).toBe(true);
          expect(film).not.toContain("--");
        }
  });

  it("is never that of a video that already exists", () => {
    mkdirSync(join(workDir, "promo-clip"));
    mkdirSync(join(workDir, "promo-image"));
    expect(ask([clip, image])).toEqual(["promo-clip-2", "promo-image-2"]);
    expect(existsSync(join(workDir, "promo-clip", "piece.json"))).toBe(false);
  });

  it("is never that of another piece, also of another video", () => {
    const [one, two] = ["a".repeat(40), "a".repeat(41)] as const;
    const asked = [clip, { ...clip, beats: ["hook"] }, image, { ...image, frame: 41 }, gif];
    const all = [...ask(asked, one), ...ask(asked, two)];
    expect(new Set(all).size).toBe(10);
    for (const name of all) expect(name).toMatch(VIDEO_NAME);
    expect(names(one)).toEqual(all.slice(0, 5));
    expect(names(two)).toEqual(all.slice(5));
  });
});

describe("the same film in another shape", () => {
  it("still opens as it was sealed before, and isn't a piece", () => {
    // Written as shapes.ts has always done it.
    const at = "2026-12-01T10:00:00.000Z";
    const mark = seal(`shape:promo-square:promo:1:1:${at}`);
    mkdirSync(join(workDir, "promo-square"));
    writeFileSync(
      join(workDir, "promo-square", "shape.json"),
      JSON.stringify({ of: "promo", shape: "1:1", at, seal: mark }),
    );
    ask([clip]);
    askShape(workDir, "promo", "9:16");
    expect(shapeOf(workDir, "promo-square")).toEqual({ of: "promo", shape: "1:1" });
    expect(shapesAsked(workDir, "promo").map((s) => s.film)).toEqual([
      "promo-vertical",
      "promo-square",
    ]);
    expect(pieceOf(workDir, "promo-square")).toBeNull();
    expect(names()).toEqual(["promo-clip"]);
    // Nor is a piece another shape, nor one's record good as the other's.
    expect(shapeOf(workDir, "promo-clip")).toBeNull();
    const shape = join(workDir, "promo-square", "shape.json");
    copyFileSync(shape, join(workDir, "promo-square", "piece.json"));
    expect(pieceOf(workDir, "promo-square")).toBeNull();
  });
});
